"""Applique UNE migration de database/migrations/ sur la base de production.

Lancé à la main seulement, depuis GitHub Actions
(.github/workflows/migration-base.yml), après accord du propriétaire.

- Même connexion SSH vérifiée et même compte PostgreSQL que la sauvegarde
  (propriétaire de la base, secrets MYVAULT_BACKUP_PGUSER / _PGPASSWORD).
- Refuse si la base n'est pas exactement à la version précédente : une
  migration n'est jamais appliquée deux fois ni dans le désordre.
- Le fichier SQL contient sa propre transaction (BEGIN … COMMIT) ; psql
  s'arrête à la première erreur, et rien n'est alors enregistré.

Usage : python3 appliquer-migration.py 4
"""
import importlib.util
import os
import pathlib
import shlex
import sys

here = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("sauvegarde", here / "sauvegarder-base.py")
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)


def migration_file(version):
    matches = sorted((here.parent / "database" / "migrations").glob(f"{version:03d}_*.sql"))
    if len(matches) != 1:
        raise SystemExit(f"Migration {version:03d} introuvable ou en double.")
    return matches[0]


def remote_script(settings, version):
    exports = " ".join(
        f"{k}={shlex.quote(settings[k])}" for k in base.PG_KEYS if k != "PGPASSWORD" and settings.get(k)
    )
    return f"""set -euo pipefail
IFS= read -r PGPASSWORD
export PGPASSWORD {exports}
current=$(psql -X -tA -c "SELECT coalesce(max(version), 0) FROM myvault.schema_migrations" < /dev/null)
if [ "$current" != "{version - 1}" ]; then echo "VERSION $current"; exit 4; fi
psql -X -q -v ON_ERROR_STOP=1
echo "OK $(psql -X -tA -c "SELECT max(version) FROM myvault.schema_migrations" < /dev/null)"
"""


def main():
    import paramiko  # noqa: F401  (même dépendance que la sauvegarde)

    version = int(sys.argv[1])
    sql = migration_file(version).read_text()
    if not (os.environ.get("BACKUP_PGUSER") and os.environ.get("BACKUP_PGPASSWORD")):
        raise SystemExit("Secrets MYVAULT_BACKUP_PGUSER / MYVAULT_BACKUP_PGPASSWORD manquants.")
    with base.open_server() as transport:
        settings = base.server_settings(transport)
        channel = transport.open_session(timeout=20)
        channel.settimeout(300)
        channel.exec_command("bash -c " + shlex.quote(remote_script(settings, version)))
        channel.sendall((settings["PGPASSWORD"] + "\n" + sql).encode())
        channel.shutdown_write()
        out = channel.makefile("r").read().decode(errors="replace")
        err = channel.makefile_stderr("r").read().decode(errors="replace")
        status = channel.recv_exit_status()
    if status == 4:
        print(f"::error::La base n'est pas à la version {version - 1} ({out.strip()}) : rien n'a été fait.")
        sys.exit(1)
    if status != 0 or f"OK {version}" not in out:
        print(f"::error::La migration {version:03d} a échoué ; la transaction est annulée.")
        print(err.strip()[-2000:])
        sys.exit(1)
    print(f"Migration {version:03d} appliquée : la base est à la version {version}.")


if __name__ == "__main__":
    main()
