"""Compte les inscrits de dexvault.fr et liste leurs pseudos (lecture seule).

Lancé à la main seulement, depuis GitHub Actions
(.github/workflows/compter-inscrits.yml), à la demande du propriétaire.

- Même connexion SSH vérifiée et même compte PostgreSQL que la sauvegarde.
- La base est ouverte en lecture seule : rien ne peut être modifié.
- Lit seulement la date d'inscription, le pseudo, le nom affiché et si
  l'adresse est confirmée. Jamais l'e-mail ni le contenu d'une collection.
- Les journaux GitHub sont publics : le résultat n'y paraît que chiffré, avec
  le certificat donné au lancement. Seul le détenteur de la clé peut le lire.

Usage : CERTIFICAT=<certificat PEM en base64> python3 compter-inscrits.py
"""
import base64
import importlib.util
import os
import pathlib
import shlex
import subprocess
import sys
import tempfile

here = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("sauvegarde", here / "sauvegarder-base.py")
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)

QUERY = """SELECT to_char(u.created_at AT TIME ZONE 'Europe/Paris', 'YYYY-MM-DD HH24:MI') AS inscription,
  coalesce(p.handle, '') AS pseudo, u.display_name AS nom,
  CASE WHEN u.email_verified_at IS NULL THEN 'non' ELSE 'oui' END AS confirme
FROM myvault.users u LEFT JOIN myvault.profiles p ON p.user_id = u.id
ORDER BY u.created_at"""


def remote_script(settings):
    """Le mot de passe est lu sur l'entrée standard, comme pour la sauvegarde."""
    exports = " ".join(
        f"{k}={shlex.quote(settings[k])}" for k in base.PG_KEYS if k != "PGPASSWORD" and settings.get(k)
    )
    return f"""set -euo pipefail
IFS= read -r PGPASSWORD
export PGPASSWORD {exports}
export PGOPTIONS='-c default_transaction_read_only=on'
psql -X -q --csv -v ON_ERROR_STOP=1 -c {shlex.quote(QUERY)} < /dev/null
"""


def encrypt(data, certificate):
    """Chiffre `data` pour le détenteur de la clé du certificat (CMS, AES-256)."""
    pem = base64.b64decode(certificate, validate=True)
    with tempfile.TemporaryDirectory() as tmp:
        path = pathlib.Path(tmp) / "certificat.pem"
        path.write_bytes(pem)
        done = subprocess.run(
            ["openssl", "cms", "-encrypt", "-binary", "-aes256", "-outform", "DER", str(path)],
            input=data, capture_output=True,
        )
    if done.returncode != 0 or not done.stdout:
        raise RuntimeError("Chiffrement impossible : certificat invalide ?")
    return base64.b64encode(done.stdout).decode()


def main():
    certificate = os.environ.get("CERTIFICAT", "")
    if not (os.environ.get("BACKUP_PGUSER") and os.environ.get("BACKUP_PGPASSWORD")):
        raise SystemExit("Secrets MYVAULT_BACKUP_PGUSER / MYVAULT_BACKUP_PGPASSWORD manquants.")
    encrypt(b"essai", certificate)  # refuse un mauvais certificat avant de lire la base
    with base.open_server() as transport:
        settings = base.server_settings(transport)
        channel = transport.open_session(timeout=20)
        channel.settimeout(120)
        channel.exec_command("bash -c " + shlex.quote(remote_script(settings)))
        channel.sendall((settings["PGPASSWORD"] + "\n").encode())
        channel.shutdown_write()
        out = channel.makefile("rb").read()
        err = channel.makefile_stderr("r").read().decode(errors="replace")
        status = channel.recv_exit_status()
    if status != 0 or not out.startswith(b"inscription,"):
        print(f"::error::La lecture a échoué (code {status}).")
        print(err.strip()[-2000:])
        sys.exit(1)
    print("Résultat chiffré :")
    print("DEBUT-RESULTAT " + encrypt(out, certificate) + " FIN-RESULTAT")


if __name__ == "__main__":
    main()
