"""Deploy only the V36 code changes. Run from the root of a full checkout."""
import base64
import hashlib
import hmac
import json
import os
from contextlib import contextmanager
from pathlib import Path
import socket
import stat
import subprocess
import sys

BASE = "0412d30b8445a4422c842502136627b174bcff94"
HOST = "ssh-myvault.alwaysdata.net"
FINGERPRINT = "5i/vJYokzNsnXAeHkwzEm+3kxPQWwsRzwXFPQ7oOvNI"
ROOT = "/home/myvault/MyVault-comptes/myvault-app"
SERVER_FILES = ["server/collection.html", "server/collection-validation.cjs"]


@contextmanager
def connect():
    import paramiko

    configured = os.environ["SFTP_APP_DIR"].rstrip("/")
    if configured not in (ROOT, ROOT.removeprefix("/home/myvault")):
        raise ValueError("Le dossier configuré ne correspond pas à la cible MyVault.")
    with socket.create_connection((HOST, 22), timeout=20) as sock:
        with paramiko.Transport(sock) as transport:
            transport.get_security_options().key_types = ("ssh-ed25519",)
            transport.start_client(timeout=20)
            public_key = transport.get_remote_server_key()
            digest = hashlib.sha256(public_key.asbytes()).digest()
            fingerprint = base64.b64encode(digest).decode().rstrip("=")
            if public_key.get_name() != "ssh-ed25519" or not hmac.compare_digest(fingerprint, FINGERPRINT):
                raise RuntimeError("Empreinte ED25519 différente de celle publiée par alwaysdata.")
            print("Identité ED25519 du serveur vérifiée.", flush=True)
            transport.auth_password(os.environ["SFTP_USER"], os.environ["SFTP_PASSWORD"], fallback=False)
            with transport.open_sftp_client() as sftp:
                sftp.get_channel().settimeout(60)
                if sftp.normalize(ROOT) != ROOT:
                    raise RuntimeError("La cible SFTP se résout vers un autre chemin.")
                sftp.chdir(ROOT)
                for name in ("dist", "server"):
                    if not stat.S_ISDIR(sftp.lstat(name).st_mode):
                        raise RuntimeError(f"Dossier attendu : {name}")
                for name in ("myvault.env", "server/start.cjs", "dist/index.html", *SERVER_FILES):
                    if not stat.S_ISREG(sftp.lstat(name).st_mode):
                        raise RuntimeError(f"Fichier ordinaire attendu : {name}")
                yield sftp


def git(*args):
    return subprocess.check_output(["git", *args])


def sha(data):
    return hashlib.sha256(data).hexdigest()


def remote_file(sftp, path):
    # Check every ancestor as well as the file; never follow a link into private data.
    for parent in reversed(Path(path).parents):
        if parent != Path(".") and not stat.S_ISDIR(sftp.lstat(str(parent)).st_mode):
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


def prepare(sftp, backup):
    changes = git("diff", "--no-renames", "--name-status", BASE, "HEAD", "--", "dist/", *SERVER_FILES)
    plan = {}
    for line in changes.decode().splitlines():
        status, path = line.split("\t")
        local = Path(path)
        if status not in ("A", "M") or not local.is_file() or local.is_symlink():
            raise ValueError(f"Changement non pris en charge : {path}")
        if path not in SERVER_FILES and (local.suffix not in (".js", ".html", ".css") or
                                         any(part.startswith(".") for part in local.parts)):
            raise ValueError(f"Fichier hors périmètre V36 : {path}")
        data, mode = remote_file(sftp, path)
        previous = None if data is None else sha(data)
        if data is not None:
            saved = backup / path
            saved.parent.mkdir(parents=True, exist_ok=True)
            saved.write_bytes(data)
            if sha(saved.read_bytes()) != previous:
                raise RuntimeError(f"Sauvegarde illisible : {path}")
        base_hash = sha(git("show", f"{BASE}:{path}")) if status == "M" else None
        target = sha(local.read_bytes())
        plan[path] = dict(previous=previous, target=target, mode=mode,
                          conflict=previous not in (base_hash, target))
    if not plan:
        raise RuntimeError("Aucun fichier V36 trouvé.")
    (backup / "manifest.json").write_text(json.dumps(plan, indent=2) + "\n")
    print(f"{len(plan)} fichiers contrôlés ; sauvegarde vérifiée.")


def require_compatible(plan):
    conflicts = [path for path, entry in plan.items() if entry["conflict"]]
    if conflicts:
        raise RuntimeError("Production différente de la base V36 : " + ", ".join(conflicts))


def install(sftp, plan, backup, rollback=False):
    require_compatible(plan)
    tag = f"{int(os.environ['GITHUB_RUN_ID'])}-{int(os.environ['GITHUB_RUN_ATTEMPT'])}"
    conflicts = []
    for path, entry in plan.items():
        previous, target = entry["previous"], entry["target"]
        if previous == target:
            continue
        current, _ = remote_file(sftp, path)
        current_hash = sha(current) if current is not None else None
        wanted, expected = (previous, target) if rollback else (target, previous)
        if current_hash == wanted:
            continue
        if current_hash != expected:
            if rollback:
                conflicts.append(path)
                continue
            raise RuntimeError(f"Le fichier distant a changé : {path}")
        if wanted is None:  # Rollback of a file created by this deployment.
            sftp.remove(path)
            continue
        data = ((backup if rollback else Path(".")) / path).read_bytes()
        if sha(data) != wanted:
            raise RuntimeError(f"Contenu local inattendu : {path}")
        tmp = str(Path(path).with_name(f".{Path(path).name}.{tag}.{'restore' if rollback else 'new'}"))
        dest = sftp.open(tmp, "wx")
        try:
            with dest:
                dest.write(data)
            with sftp.open(tmp, "rb") as staged:
                if sha(staged.read()) != wanted:
                    raise RuntimeError(f"Transfert incomplet : {path}")
            sftp.chmod(tmp, entry["mode"] if entry["mode"] is not None else 0o644)
            sftp.posix_rename(tmp, path)
        finally:
            try:
                sftp.remove(tmp)
            except FileNotFoundError:
                pass

    if conflicts:
        raise RuntimeError("Restaurés sauf modifications concurrentes : " + ", ".join(conflicts))


if __name__ == "__main__":
    command = sys.argv[1]
    backup = Path(os.environ["RUNNER_TEMP"]) / "myvault-backup"
    if command == "prepare":
        backup.mkdir(mode=0o700)
        with connect() as client:
            prepare(client, backup)
    else:
        plan = json.loads((backup / "manifest.json").read_text())
        require_compatible(plan)
        if command in ("publish", "restore"):
            with connect() as client:
                install(client, plan, backup, rollback=command == "restore")
        elif command != "check":
            raise SystemExit("Commande inconnue")
