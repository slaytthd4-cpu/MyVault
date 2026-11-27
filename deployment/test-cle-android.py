"""Test de deployment/cle-android.py, en local, sur un faux serveur (aucune
connexion) : la clé est créée une seule fois, rangée en privé (700/600),
jamais remplacée, récupérée intacte ; le mot de passe n'est jamais affiché et
l'empreinte a le format attendu par server/android.cjs."""

import contextlib
import importlib.util
import io
import os
import pathlib
import re
import stat
import tempfile

here = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("cle", here / "cle-android.py")
cle = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cle)


class FakeSftp:
    """Les quelques appels SFTP utilisés, sur un dossier local."""

    def __init__(self, root):
        self.root = pathlib.Path(root)

    def local(self, path):
        return self.root / path.lstrip("/")

    def stat(self, path):
        return os.stat(self.local(path))

    def mkdir(self, path, mode):
        os.mkdir(self.local(path), mode)

    def chmod(self, path, mode):
        os.chmod(self.local(path), mode)

    def open(self, path, mode):
        return open(self.local(path), mode)

    def remove(self, path):
        os.remove(self.local(path))

    def rename(self, old, new):
        if self.local(new).exists():
            raise IOError("existe déjà")
        os.rename(self.local(old), self.local(new))


def mode(path):
    return stat.S_IMODE(os.stat(path).st_mode)


checks = 0
with tempfile.TemporaryDirectory() as folder:
    server = FakeSftp(folder)
    os.makedirs(server.local("/home/myvault"))
    key_dir = server.local(cle.KEY_DIR)
    keystore = key_dir / cle.KEYSTORE
    secret = key_dir / cle.PASSWORD

    output = io.StringIO()
    with contextlib.redirect_stdout(output):
        state, value = cle.create(server)
    assert state == "CREE" and keystore.exists() and secret.exists(), state
    assert re.fullmatch(r"(?:[0-9A-F]{2}:){31}[0-9A-F]{2}", value), value
    checks += 2
    password = secret.read_text()
    assert len(password) == 48 and password not in output.getvalue(), "mot de passe jamais affiché"
    assert mode(key_dir) == 0o700 and mode(keystore) == 0o600 and mode(secret) == 0o600, "dossier et fichiers privés"
    assert not list(key_dir.glob("*.provisoire")), "aucun fichier provisoire"
    assert cle.fingerprint(keystore, password) == value, "clé lisible avec son mot de passe"
    checks += 4

    before = keystore.read_bytes()
    assert cle.create(server) == ("DEJA", None) and keystore.read_bytes() == before, "jamais remplacée"
    checks += 1

    destination = pathlib.Path(folder) / "fabrication" / "cle"
    assert cle.fetch(server, destination) == value, "même empreinte après récupération"
    assert (destination / cle.KEYSTORE).read_bytes() == before, "clé intacte"
    assert (destination / cle.PASSWORD).read_text() == password, "mot de passe intact"
    assert mode(destination) == 0o700 and mode(destination / cle.KEYSTORE) == 0o600 and mode(destination / cle.PASSWORD) == 0o600
    checks += 4

    # Mauvais mot de passe : refus clair, sans afficher de secret.
    try:
        cle.fingerprint(keystore, "mauvais")
        raise AssertionError("mauvais mot de passe accepté")
    except RuntimeError as error:
        assert "mauvais" not in str(error)
    checks += 1

with tempfile.TemporaryDirectory() as folder:
    server = FakeSftp(folder)
    os.makedirs(server.local("/home/myvault"))
    # Essai précédent interrompu (mot de passe sans clé) : on recommence proprement.
    os.makedirs(server.local(cle.KEY_DIR), 0o755)
    server.local(cle.KEY_DIR + "/" + cle.PASSWORD).write_text("ancien")
    assert cle.create(server)[0] == "CREE", "reprise après un essai interrompu"
    assert server.local(cle.KEY_DIR + "/" + cle.PASSWORD).read_text() != "ancien"
    assert mode(server.local(cle.KEY_DIR)) == 0o700
    checks += 3
    try:
        cle.fetch(FakeSftp(pathlib.Path(folder) / "vide"), pathlib.Path(folder) / "x")
        raise AssertionError("récupération sans clé acceptée")
    except RuntimeError as error:
        assert "Créer la clé" in str(error)
    checks += 1

print(f"PASS: clé de l'appli Android — {checks} contrôles (création unique, dossier 700 et fichiers 600, jamais remplacée, récupération intacte, mot de passe jamais affiché, empreinte au bon format, reprise après interruption).")
