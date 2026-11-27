"""Clé de signature de l'appli Android (docs/APPLI-ANDROID.md).

Deux usages, chacun lancé par un workflow manuel de GitHub Actions :

- `creer` (une seule fois, .github/workflows/android-cle.yml) : fabrique la
  clé d'envoi de l'appli avec `keytool`, puis la range sur le serveur
  alwaysdata dans `~/android-dexvault/` (dossier 700, fichiers 600), hors du
  site. Si la clé existe déjà, rien n'est modifié : une clé remplacée
  empêcherait de mettre l'appli à jour sur Google Play.
- `recuperer DOSSIER` (.github/workflows/android-appli.yml) : copie la clé et
  son mot de passe dans DOSSIER le temps de fabriquer l'appli.

Le mot de passe n'est jamais affiché ni gardé sur GitHub. Seule l'empreinte
SHA-256 du certificat est affichée : elle est publique (elle va dans
`server/android.cjs`).

Même connexion SSH vérifiée que la sauvegarde (sauvegarder-base.py).
"""
import hashlib
import importlib.util
import os
import pathlib
import re
import secrets
import subprocess
import sys
import tempfile

KEY_DIR = "/home/myvault/android-dexvault"
KEYSTORE = "dexvault-envoi.jks"
PASSWORD = "mot-de-passe"
ALIAS = "dexvault"
# Identité inscrite dans le certificat : le nom de l'appli, rien de personnel.
DNAME = "CN=DexVault, O=DexVault, C=FR"
FINGERPRINT = re.compile(r"^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$")


def keytool_env(password):
    env = dict(os.environ)
    env["DEXVAULT_CLE"] = password
    return env


def fingerprint(keystore, password):
    """Empreinte SHA-256 du certificat (format « AB:CD:… »)."""
    out = subprocess.run(
        ["keytool", "-list", "-v", "-keystore", str(keystore), "-alias", ALIAS, "-storepass:env", "DEXVAULT_CLE"],
        env=keytool_env(password),
        capture_output=True,
        text=True,
    )
    if out.returncode != 0:
        raise RuntimeError("La clé ne s'ouvre pas avec son mot de passe.")
    found = re.search(r"SHA256:\s*([0-9A-F:]{95})", out.stdout)
    if not found or not FINGERPRINT.match(found.group(1)):
        raise RuntimeError("Empreinte SHA-256 introuvable.")
    return found.group(1)


def generate(folder):
    """Nouvelle clé dans `folder` ; renvoie (fichier, mot de passe)."""
    password = secrets.token_hex(24)
    keystore = pathlib.Path(folder) / KEYSTORE
    subprocess.run(
        [
            "keytool", "-genkeypair", "-keystore", str(keystore), "-storetype", "PKCS12",
            "-alias", ALIAS, "-keyalg", "RSA", "-keysize", "4096", "-validity", "10000",
            "-dname", DNAME, "-storepass:env", "DEXVAULT_CLE", "-keypass:env", "DEXVAULT_CLE",
        ],
        env=keytool_env(password),
        check=True,
        capture_output=True,
    )
    return keystore, password


def exists(sftp, path):
    try:
        sftp.stat(path)
        return True
    except FileNotFoundError:
        return False
    except IOError as error:
        if getattr(error, "errno", None) == 2:
            return False
        raise


def upload(sftp, data, path):
    """Écrit `data` sous un nom provisoire, en 600, puis le met en place."""
    temporary = path + ".provisoire"
    if exists(sftp, temporary):
        sftp.remove(temporary)
    with sftp.open(temporary, "wb") as handle:
        handle.write(data)
    sftp.chmod(temporary, 0o600)
    if exists(sftp, path):
        sftp.remove(path)
    sftp.rename(temporary, path)


def read(sftp, path):
    with sftp.open(path, "rb") as handle:
        return handle.read()


def create(sftp):
    """Crée la clé sur le serveur ; renvoie ("CREE"|"DEJA", empreinte ou None)."""
    remote_keystore = KEY_DIR + "/" + KEYSTORE
    remote_password = KEY_DIR + "/" + PASSWORD
    if exists(sftp, remote_keystore):
        return "DEJA", None
    if not exists(sftp, KEY_DIR):
        sftp.mkdir(KEY_DIR, 0o700)
    sftp.chmod(KEY_DIR, 0o700)
    with tempfile.TemporaryDirectory() as folder:
        keystore, password = generate(folder)
        data = keystore.read_bytes()
        value = fingerprint(keystore, password)
    # Le mot de passe d'abord : la clé n'apparaît qu'une fois tout en place.
    upload(sftp, password.encode(), remote_password)
    upload(sftp, data, remote_keystore)
    if hashlib.sha256(read(sftp, remote_keystore)).digest() != hashlib.sha256(data).digest():
        raise RuntimeError("La copie de la clé sur le serveur est différente.")
    if read(sftp, remote_password).decode() != password:
        raise RuntimeError("La copie du mot de passe sur le serveur est différente.")
    return "CREE", value


def fetch(sftp, destination):
    """Copie la clé dans `destination` (700, fichiers 600) ; renvoie l'empreinte."""
    remote_keystore = KEY_DIR + "/" + KEYSTORE
    if not exists(sftp, remote_keystore):
        raise RuntimeError(
            "Aucune clé sur le serveur : lancer d'abord « Créer la clé de l'appli Android »."
        )
    folder = pathlib.Path(destination)
    folder.mkdir(parents=True, exist_ok=True)
    os.chmod(folder, 0o700)
    password = read(sftp, KEY_DIR + "/" + PASSWORD).decode().strip()
    for name, data in ((KEYSTORE, read(sftp, remote_keystore)), (PASSWORD, password.encode())):
        path = folder / name
        path.touch(mode=0o600)
        os.chmod(path, 0o600)
        path.write_bytes(data)
    return fingerprint(folder / KEYSTORE, password)


def summary(lines):
    target = os.environ.get("GITHUB_STEP_SUMMARY")
    if target:
        with open(target, "a", encoding="utf-8") as handle:
            handle.write("\n".join(lines) + "\n")


def main(argv):
    if len(argv) < 2 or argv[1] not in ("creer", "recuperer") or (argv[1] == "recuperer" and len(argv) != 3):
        print("Usage : cle-android.py creer | recuperer DOSSIER")
        return 2
    here = pathlib.Path(__file__).resolve().parent
    spec = importlib.util.spec_from_file_location("sauvegarde", here / "sauvegarder-base.py")
    base = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(base)
    import paramiko

    with base.open_server() as transport:
        with paramiko.SFTPClient.from_transport(transport) as sftp:
            if argv[1] == "creer":
                state, value = create(sftp)
                if state == "DEJA":
                    print("La clé de l'appli Android existe déjà sur le serveur : rien n'a été modifié.")
                    return 0
                print("Clé de l'appli Android créée et rangée sur le serveur (" + KEY_DIR + ").")
            else:
                value = fetch(sftp, argv[2])
                print("Clé de l'appli Android récupérée pour la fabrication.")
    print("Empreinte SHA-256 du certificat (publique) : " + value)
    summary(["### Clé de l'appli Android", "", "Empreinte SHA-256 (publique) :", "", "`" + value + "`"])
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
