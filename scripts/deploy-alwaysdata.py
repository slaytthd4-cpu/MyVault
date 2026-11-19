"""Préparer et publier le code de MyVault sur alwaysdata par SFTP."""

import base64
from contextlib import contextmanager, suppress
import filecmp
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import socket
import stat
import subprocess
import sys
import uuid

import paramiko


HOST = "ssh-myvault.alwaysdata.net"
HOST_FINGERPRINT = "SHA256:5i/vJYokzNsnXAeHkwzEm+3kxPQWwsRzwXFPQ7oOvNI"
APP = PurePosixPath("/home/myvault/MyVault-comptes/myvault-app")
SERVER_FILES = ["server/collection-validation.cjs", "server/collection.html"]
REQUIRED_CODE = {"dist/index.html", "dist/css/style.css", *SERVER_FILES}


@contextmanager
def sftp_connection():
    user = os.environ.get("SFTP_USER")
    password = os.environ.get("SFTP_PASSWORD")
    configured_path = os.environ.get("CONFIGURED_APP_DIR", "").rstrip("/")
    if not user or not password:
        raise RuntimeError("Renseigner les identifiants de l’utilisateur SSH/SFTP.")
    # Accepter l'ancienne notation FTP du secret. La connexion SFTP
    # vérifie et utilise toujours le chemin absolu fixé dans APP.
    if configured_path not in {str(APP), "/MyVault-comptes/myvault-app"}:
        raise RuntimeError("Le secret de chemin ne correspond pas au dossier MyVault prévu.")

    with socket.create_connection((HOST, 22), timeout=15) as sock:
        with paramiko.Transport(sock) as transport:
            transport.get_security_options().key_types = ("ssh-ed25519",)
            transport.start_client(timeout=15)
            host_key = transport.get_remote_server_key()
            digest = hashlib.sha256(host_key.asbytes()).digest()
            fingerprint = "SHA256:" + base64.b64encode(digest).decode().rstrip("=")
            if host_key.get_name() != "ssh-ed25519" or fingerprint != HOST_FINGERPRINT:
                raise RuntimeError("L’empreinte ED25519 du serveur SSH diffère de celle d’alwaysdata.")
            print("Identité ED25519 du serveur SSH vérifiée.", flush=True)
            transport.auth_timeout = 15
            transport.auth_password(user, password)
            with paramiko.SFTPClient.from_transport(transport) as sftp:
                sftp.get_channel().settimeout(30)
                if sftp.normalize(str(APP)) != str(APP):
                    raise RuntimeError("Le chemin SFTP résolu diffère du dossier MyVault prévu.")
                for name in ("", "dist", "server"):
                    if not stat.S_ISDIR(sftp.lstat(str(APP / name)).st_mode):
                        raise RuntimeError(f"Dossier distant invalide : {name or 'MyVault'}")
                if not stat.S_ISREG(sftp.lstat(str(APP / "myvault.env")).st_mode):
                    raise RuntimeError("Le fichier de configuration attendu est introuvable.")
                yield sftp


def deployment_files():
    tracked = subprocess.check_output(
        ["git", "ls-files", "-z", "--", "dist", *SERVER_FILES]
    ).decode().split("\0")
    paths = [name for name in tracked if name]
    for name in paths:
        parts = PurePosixPath(name).parts
        if any(part.startswith(".") or part.lower().endswith(".env") for part in parts):
            raise RuntimeError(f"Fichier de configuration ou chemin caché dans le lot : {name}")
        if Path(name).is_symlink() or not Path(name).is_file():
            raise RuntimeError(f"Fichier local inattendu : {name}")
    if not REQUIRED_CODE.issubset(paths):
        raise RuntimeError("Des fichiers requis manquent dans le lot Git.")
    # Publier les ressources avant leurs points d'entrée.
    entry_points = {"dist/css/style.css", "dist/index.html", "server/collection.html"}
    return sorted(paths, key=lambda path: (path in entry_points, path))


def file_state(sftp, path):
    try:
        attrs = sftp.lstat(str(path))
    except FileNotFoundError:
        return None
    if not stat.S_ISREG(attrs.st_mode):
        raise RuntimeError(f"Fichier distant non ordinaire : {path.name}")
    return [attrs.st_size, attrs.st_mtime, stat.S_IMODE(attrs.st_mode)]


def verify_parents(sftp, paths, create=False):
    parents = {parent for path in paths for parent in PurePosixPath(path).parents}
    for parent in sorted(parents, key=lambda path: (len(path.parts), str(path))):
        remote = str(APP / parent)
        try:
            attrs = sftp.lstat(remote)
        except FileNotFoundError:
            if create:
                sftp.mkdir(remote)
            continue
        if not stat.S_ISDIR(attrs.st_mode):
            raise RuntimeError(f"Dossier distant non ordinaire : {parent}")


def backup(sftp, files, directory):
    verify_parents(sftp, files)
    manifest = {}
    for name in files:
        remote = APP / name
        before = file_state(sftp, remote)
        manifest[name] = before
        if before is None:
            if name in REQUIRED_CODE:
                raise RuntimeError(f"Fichier requis introuvable en production : {name}")
            continue
        target = directory / name
        target.parent.mkdir(parents=True, exist_ok=True)
        sftp.get(str(remote), str(target), prefetch=False)
        if target.stat().st_size != before[0] or file_state(sftp, remote) != before:
            raise RuntimeError(f"Fichier modifié pendant la sauvegarde : {name}")
    (directory / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Dossier de production vérifié. {sum(state is not None for state in manifest.values())} fichiers sauvegardés.")


def verify_version(directory):
    pattern = r"style\.css\?v=(\d+)"
    local = re.search(pattern, Path("dist/index.html").read_text(encoding="utf-8"))
    remote = re.search(pattern, (directory / "dist/index.html").read_text(encoding="utf-8"))
    if local is None or local[1] != "36":
        raise RuntimeError("Le dépôt ne contient pas le marqueur attendu de la V36.")
    if remote is None:
        raise RuntimeError("La page de production ne fournit pas de numéro de version CSS comparable.")
    print(f"Version CSS en production : {remote[1]}. Version prévue : {local[1]}.")
    if int(remote[1]) > int(local[1]):
        raise RuntimeError("La page de production référence une version CSS supérieure à V36.")


def publish(sftp, files, directory):
    manifest = json.loads((directory / "manifest.json").read_text(encoding="utf-8"))
    verify_parents(sftp, files)
    for name in files:
        if file_state(sftp, APP / name) != manifest[name]:
            raise RuntimeError(f"Le fichier distant a changé depuis la sauvegarde : {name}")

    changed = [
        name for name in files
        if manifest[name] is None or not filecmp.cmp(name, directory / name, shallow=False)
    ]
    if not changed:
        print("Les fichiers de production correspondent déjà au dépôt.")
        return

    staging = APP / f".myvault-deploy-{uuid.uuid4().hex}"
    sftp.mkdir(str(staging), mode=0o700)
    prepared = []
    applied = []
    keep_staging = False
    try:
        for index, name in enumerate(changed):
            pending = str(staging / f"new-{index}")
            previous = str(staging / f"old-{index}")
            prepared.extend((pending, previous))
            state = manifest[name]
            mode = state[2] if state is not None else 0o644
            sftp.put(name, pending, confirm=True)
            sftp.chmod(pending, mode)
            if state is not None:
                sftp.put(str(directory / name), previous, confirm=True)
                sftp.chmod(previous, mode)
                sftp.utime(previous, (state[1], state[1]))

        verify_parents(sftp, changed, create=True)
        for index, name in enumerate(changed):
            destination = str(APP / name)
            sftp.posix_rename(str(staging / f"new-{index}"), destination)
            applied.append((index, name))
    except Exception:
        try:
            for index, name in reversed(applied):
                destination = str(APP / name)
                if manifest[name] is None:
                    sftp.remove(destination)
                else:
                    sftp.posix_rename(str(staging / f"old-{index}"), destination)
        except (OSError, paramiko.SSHException):
            keep_staging = True
            print(
                f"Restauration SFTP interrompue. Utiliser la sauvegarde GitHub ou {staging}.",
                file=sys.stderr,
            )
            raise
        if applied:
            print("Les fichiers remplacés ont été restaurés.", file=sys.stderr)
        raise
    finally:
        if not keep_staging:
            for path in prepared:
                with suppress(OSError):
                    sftp.remove(path)
            with suppress(OSError):
                sftp.rmdir(str(staging))
    print(f"{len(changed)} fichiers publiés par SFTP.")


def main(operation):
    directory = Path(os.environ["RUNNER_TEMP"]) / "myvault-backup"
    if operation == "verifier-version":
        verify_version(directory)
        return

    files = deployment_files()
    with sftp_connection() as sftp:
        if operation == "sauvegarder":
            backup(sftp, files, directory)
        elif operation == "publier":
            verify_version(directory)
            publish(sftp, files, directory)
        else:
            raise RuntimeError("Opération inconnue.")


if __name__ == "__main__":
    try:
        main(sys.argv[1])
    except (OSError, RuntimeError, paramiko.SSHException) as exc:
        sys.exit(f"Déploiement MyVault : {exc}")
