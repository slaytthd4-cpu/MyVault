"""Publie DexVault sur alwaysdata par SFTP, avec sauvegarde et retour arrière.

Lancer depuis la racine d'un clone Git complet (GitHub Actions le fait).

Fonctionnement, en bref :
- Le serveur garde dans `.myvault-version` le commit Git actuellement en ligne.
  S'il n'existe pas encore, on suppose que la production correspond à l'une des
  versions connues de `ANCIENNES_VERSIONS`.
- Seuls les fichiers suivis par Git dans `dist/` et `server/` sont concernés.
  Un fichier qui a changé entre la version en ligne et la nouvelle est envoyé ;
  un fichier retiré de Git est supprimé du serveur. Le reste n'est pas touché
  (dont `myvault.env`, `node_modules/` et tout fichier ajouté à la main).
- Si un fichier en ligne ne correspond à aucune version connue (modification
  faite à la main), rien n'est publié : il faut d'abord comparer.
- Avant tout changement, chaque fichier concerné est sauvegardé avec ses droits.
  `restore` remet exactement l'état sauvegardé.

Commandes : prepare (contrôle + sauvegarde), check, publish, restore.
"""
import base64
import hashlib
import hmac
import json
import os
import socket
import stat
import subprocess
import sys
from contextlib import contextmanager
from pathlib import Path, PurePosixPath

HOST = "ssh-myvault.alwaysdata.net"
FINGERPRINT = "5i/vJYokzNsnXAeHkwzEm+3kxPQWwsRzwXFPQ7oOvNI"
ROOT = "/home/myvault/MyVault-comptes/myvault-app"
MARKER = ".myvault-version"
SCOPE = ("dist/", "server/")
# Versions qui ont pu être installées avant l'apparition de `.myvault-version` :
# l'import initial, la V36 et le relevé exact du site du 19/11/2026
# (version envoyée à la main, plus récente que la V36).
ANCIENNES_VERSIONS = (
    "0412d30b8445a4422c842502136627b174bcff94",
    "4b5c3b43ce259456a4edda56c915df8a281f785c",
    "c1958b117b14893910b876bb66d1d88efff463b1",
)
# Fichiers sans lesquels le site ne démarre pas : jamais supprimés.
ESSENTIELS = {
    "dist/index.html",
    "dist/data/catalog.json",
    "server/start.cjs",
    "server/app.cjs",
    "server/collection.html",
}


# --- Git -------------------------------------------------------------------


def git(*args):
    return subprocess.check_output(["git", *args])


def tracked(commit):
    out = git("ls-tree", "-r", "-z", "--name-only", commit, "--", *SCOPE)
    # Les fichiers cachés (dont server/.env.example) ne sont jamais publiés.
    return {
        p for p in out.decode().split("\0")
        if p and not any(part.startswith(".") for part in PurePosixPath(p).parts)
    }


def content(commit, path, files):
    return git("show", f"{commit}:{path}") if path in files else None


def dependencies(commit):
    try:
        return json.loads(git("show", f"{commit}:package.json")).get("dependencies")
    except subprocess.CalledProcessError:
        return None


def sha(data):
    return None if data is None else hashlib.sha256(data).hexdigest()


def safe_path(path):
    p = PurePosixPath(path)
    if p.is_absolute() or ".." in p.parts or not path.startswith(SCOPE):
        raise ValueError(f"Chemin refusé : {path}")
    if any(part.startswith(".") for part in p.parts) or path.endswith(".env"):
        raise ValueError(f"Fichier caché ou privé refusé : {path}")
    return path


# --- Serveur ---------------------------------------------------------------


@contextmanager
def connect():
    import paramiko

    configured = os.environ["SFTP_APP_DIR"].rstrip("/")
    if configured not in (ROOT, ROOT.removeprefix("/home/myvault")):
        raise ValueError("Le dossier configuré ne correspond pas à la cible DexVault.")
    with socket.create_connection((HOST, 22), timeout=20) as sock:
        with paramiko.Transport(sock) as transport:
            transport.get_security_options().key_types = ("ssh-ed25519",)
            transport.start_client(timeout=20)
            key = transport.get_remote_server_key()
            fingerprint = base64.b64encode(hashlib.sha256(key.asbytes()).digest()).decode().rstrip("=")
            if key.get_name() != "ssh-ed25519" or not hmac.compare_digest(fingerprint, FINGERPRINT):
                raise RuntimeError("Empreinte ED25519 différente de celle publiée par alwaysdata.")
            print("Identité ED25519 du serveur vérifiée.", flush=True)
            transport.auth_password(os.environ["SFTP_USER"], os.environ["SFTP_PASSWORD"], fallback=False)
            with transport.open_sftp_client() as sftp:
                sftp.get_channel().settimeout(60)
                if sftp.normalize(ROOT) != ROOT:
                    raise RuntimeError("La cible SFTP se résout vers un autre chemin.")
                sftp.chdir(ROOT)
                check_target(sftp)
                yield sftp


def check_target(sftp):
    for name in ("dist", "server"):
        if not stat.S_ISDIR(sftp.lstat(name).st_mode):
            raise RuntimeError(f"Dossier attendu : {name}")
    for name in ("myvault.env", *sorted(ESSENTIELS)):
        if not stat.S_ISREG(sftp.lstat(name).st_mode):
            raise RuntimeError(f"Fichier ordinaire attendu : {name}")


def remote_file(sftp, path):
    """Contenu et droits d'un fichier distant, ou (None, None) s'il n'existe pas."""
    for parent in reversed(PurePosixPath(path).parents):
        if str(parent) == ".":
            continue
        try:
            info = sftp.lstat(str(parent))
        except FileNotFoundError:
            return None, None
        if not stat.S_ISDIR(info.st_mode):  # jamais de lien vers des données privées
            raise RuntimeError(f"Dossier inattendu : {parent}")
    try:
        info = sftp.lstat(path)
    except FileNotFoundError:
        return None, None
    if not stat.S_ISREG(info.st_mode):
        raise RuntimeError(f"Fichier distant inattendu : {path}")
    with sftp.open(path, "rb") as source:
        data = source.read()
    if len(data) != info.st_size:
        raise RuntimeError(f"Lecture incomplète : {path}")
    return data, stat.S_IMODE(info.st_mode)


def make_dirs(sftp, path):
    current = PurePosixPath(".")
    for part in PurePosixPath(path).parent.parts:
        current /= part
        try:
            if not stat.S_ISDIR(sftp.lstat(str(current)).st_mode):
                raise RuntimeError(f"Dossier inattendu : {current}")
        except FileNotFoundError:
            sftp.mkdir(str(current))


def write_file(sftp, path, data, mode, tag):
    make_dirs(sftp, path)
    tmp = str(PurePosixPath(path).with_name(f".{PurePosixPath(path).name}.{tag}.tmp"))
    try:
        with sftp.open(tmp, "wx") as dest:
            dest.write(data)
        with sftp.open(tmp, "rb") as staged:
            if sha(staged.read()) != sha(data):
                raise RuntimeError(f"Transfert incomplet : {path}")
        sftp.chmod(tmp, mode if mode is not None else 0o644)
        sftp.posix_rename(tmp, path)
    finally:
        try:
            sftp.remove(tmp)
        except FileNotFoundError:
            pass


def remove_empty_dirs(sftp, path):
    for parent in PurePosixPath(path).parents:
        if str(parent) in (".", "dist", "server"):
            return
        try:
            if sftp.listdir(str(parent)):
                return
            sftp.rmdir(str(parent))
        except (FileNotFoundError, OSError):
            return


# --- Étapes ----------------------------------------------------------------


def online_version(sftp):
    data, _ = remote_file(sftp, MARKER)
    if data is None:
        return None
    commit = data.decode().strip()
    git("cat-file", "-e", f"{commit}^{{commit}}")
    return commit


def prepare(sftp, backup, head="HEAD"):
    head = git("rev-parse", head).decode().strip()
    previous_marker = online_version(sftp)
    bases = (previous_marker,) if previous_marker else ANCIENNES_VERSIONS
    print("Version en ligne :", previous_marker or "inconnue, une des versions connues")
    for base in bases:
        if dependencies(base) != dependencies(head):
            raise RuntimeError(
                "Les dépendances (package.json) ont changé : installer node_modules à la main d'abord."
            )
    files_head = tracked(head)
    files_bases = {base: tracked(base) for base in bases}
    missing = ESSENTIELS - files_head
    if missing:
        raise RuntimeError("Fichiers essentiels absents de la nouvelle version : " + ", ".join(sorted(missing)))

    plan, conflicts = {}, []
    for path in sorted(files_head.union(*files_bases.values())):
        safe_path(path)
        target_data = content(head, path, files_head)
        target = sha(target_data)
        known = {sha(content(base, path, files_bases[base])) for base in bases}
        if known == {target}:
            continue  # identique partout : rien à faire, pas besoin de le lire
        data, mode = remote_file(sftp, path)
        current = sha(data)
        if current == target:
            continue
        if current not in known:
            conflicts.append(path)
        if data is not None:
            saved = backup / path
            saved.parent.mkdir(parents=True, exist_ok=True)
            saved.write_bytes(data)
            if sha(saved.read_bytes()) != current:
                raise RuntimeError(f"Sauvegarde illisible : {path}")
        plan[path] = dict(previous=current, target=target, mode=mode)

    manifest = dict(commit=head, previous_marker=previous_marker, files=plan, conflicts=conflicts)
    (backup / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    sends = sum(1 for e in plan.values() if e["target"])
    print(f"{sends} fichier(s) à envoyer, {len(plan) - sends} à supprimer ; sauvegarde vérifiée.")
    if conflicts:
        print("Modifiés à la main sur le serveur :", ", ".join(conflicts))
    return manifest


def require_compatible(manifest):
    if manifest["conflicts"]:
        raise RuntimeError(
            "Ces fichiers ont été modifiés à la main sur le serveur ; comparer avec la sauvegarde avant de publier : "
            + ", ".join(manifest["conflicts"])
        )


def install(sftp, manifest, backup, tag, rollback=False):
    require_compatible(manifest)
    problems = []
    for path, entry in manifest["files"].items():
        safe_path(path)
        wanted, expected = (
            (entry["previous"], entry["target"]) if rollback else (entry["target"], entry["previous"])
        )
        current, _ = remote_file(sftp, path)
        current = sha(current)
        if current == wanted:
            continue
        if current != expected:
            if rollback:  # préserver une modification faite entre-temps
                problems.append(path)
                continue
            raise RuntimeError(f"Le fichier distant a changé depuis la sauvegarde : {path}")
        if wanted is None:
            if path in ESSENTIELS:
                raise RuntimeError(f"Suppression refusée d'un fichier essentiel : {path}")
            sftp.remove(path)
            remove_empty_dirs(sftp, path)
            continue
        data = ((backup if rollback else Path(".")) / path).read_bytes()
        if sha(data) != wanted:
            raise RuntimeError(f"Contenu local inattendu : {path}")
        write_file(sftp, path, data, entry["mode"], tag)

    marker = manifest["previous_marker"] if rollback else manifest["commit"]
    if marker:
        write_file(sftp, MARKER, (marker + "\n").encode(), 0o644, tag)
    elif rollback:
        try:
            sftp.remove(MARKER)
        except FileNotFoundError:
            pass
    check_target(sftp)
    if problems:
        raise RuntimeError("Restauré sauf ces fichiers modifiés entre-temps : " + ", ".join(problems))
    print("Restauration terminée." if rollback else f"Version {manifest['commit'][:7]} installée.")


def archive_retired_match(sftp, backup_dir="/home/myvault/sauvegardes-myvault"):
    """Déplace l’ancienne partie hors du site, sans la lire ni la transférer."""
    source = "server/.duel-match.json"
    try:
        mode = sftp.lstat(source).st_mode
    except FileNotFoundError:
        print("Aucune ancienne partie dans le site.")
        return
    if not stat.S_ISREG(mode) or mode & 0o077:
        raise RuntimeError("Type ou droits inattendus pour le fichier de partie.")
    directory_mode = sftp.lstat(backup_dir).st_mode
    if not stat.S_ISDIR(directory_mode) or directory_mode & 0o077:
        raise RuntimeError("Le dossier de sauvegarde doit être privé.")
    # Le renommage SFTP standard refuse d'écraser une archive existante.
    sftp.rename(source, f"{backup_dir}/derniere-partie-{os.environ['GITHUB_RUN_ID']}.json")
    print("Ancienne partie déplacée dans la sauvegarde privée, hors du site.")


if __name__ == "__main__":
    command = sys.argv[1]
    backup = Path(os.environ["RUNNER_TEMP"]) / "myvault-backup"
    if command == "prepare":
        backup.mkdir(mode=0o700)
        with connect() as client:
            prepare(client, backup)
    elif command == "archive-retired-match":
        manifest = json.loads((backup / "manifest.json").read_text())
        entry = manifest["files"].get("server/duel/match.cjs")
        if entry and entry["target"] is None:
            with connect() as client:
                archive_retired_match(client)
    elif command in ("check", "publish", "restore"):
        manifest = json.loads((backup / "manifest.json").read_text())
        require_compatible(manifest)
        if command != "check":
            tag = f"{int(os.environ['GITHUB_RUN_ID'])}-{int(os.environ['GITHUB_RUN_ATTEMPT'])}"
            with connect() as client:
                install(client, manifest, backup, tag, rollback=command == "restore")
    else:
        raise SystemExit("Commande inconnue")
