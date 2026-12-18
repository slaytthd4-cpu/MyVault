"""Test de deployment/renouveler-secrets.py, en local, sur un faux myvault.env
(aucune connexion au serveur ni à l'API) : seules les lignes de mot de passe,
AUTH_SECRET et des notifications changent, une copie de l'ancien fichier est
gardée, tout reste privé (600), aucun secret n'est affiché, et « restaurer »
remet l'ancien fichier."""

import base64
import importlib.util
import json
import os
import pathlib
import stat
import subprocess
import tempfile

here = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("renouveler", here / "renouveler-secrets.py")
tool = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tool)

ORIGINAL = (
    "NODE_ENV=production\n"
    "PUBLIC_ORIGIN=https://dexvault.fr\n"
    "PGHOST=postgresql-myvault.alwaysdata.net\n"
    "PGDATABASE=myvault_v2\n"
    "PGUSER=myvault_authapp\n"
    "PGPASSWORD_B64=YW5jaWVu\n"
    "AUTH_SECRET=" + "a" * 64 + "\n"
    "TRUST_PROXY=1\n"
    "SMTP_HOST=smtp.exemple\n"
    "\n"
    "# Notifications sur le téléphone (créées par configurer-notifications)\n"
    "VAPID_PUBLIC_KEY=ancienne-publique\n"
    "VAPID_PRIVATE_KEY=ancienne-privee\n"
    "VAPID_SUBJECT=mailto:contact@exemple.fr\n"
)

checks = 0


def run(env, mode, values=None):
    return subprocess.run(
        ["bash", "-c", tool.remote_command(mode, str(env))],
        input=None if values is None else json.dumps(values),
        capture_output=True, text=True,
    )


def settings(text):
    return dict(l.split("=", 1) for l in text.splitlines() if "=" in l and not l.startswith("#"))


with tempfile.TemporaryDirectory() as folder:
    env = pathlib.Path(folder) / "myvault.env"
    env.write_text(ORIGINAL)
    os.chmod(env, 0o600)

    password, values = tool.new_values()
    assert base64.b64decode(values["pg"]).decode() == password and len(values["secret"]) == 64
    first = run(env, "renouveler", values)
    assert first.returncode == 0 and first.stdout.startswith("RENOUVELE "), first.stdout + first.stderr
    new = env.read_text()
    got = settings(new)
    assert got["PGPASSWORD_B64"] == values["pg"] and got["AUTH_SECRET"] == values["secret"]
    assert "YW5jaWVu" not in new and "a" * 64 not in new and "ancienne" not in new
    assert got["VAPID_SUBJECT"] == "mailto:contact@exemple.fr", "adresse des notifications gardée"
    assert len(got["VAPID_PUBLIC_KEY"]) == 87 and len(got["VAPID_PRIVATE_KEY"]) == 43
    assert first.stdout.split()[1] == got["VAPID_PUBLIC_KEY"][:12]
    for line in ("NODE_ENV=production", "PUBLIC_ORIGIN=https://dexvault.fr", "PGUSER=myvault_authapp",
                 "TRUST_PROXY=1", "SMTP_HOST=smtp.exemple"):
        assert line + "\n" in new, line
    assert new.count("VAPID_PRIVATE_KEY=") == 1 and new.count("# Notifications") == 1
    for secret in (values["pg"], values["secret"], got["VAPID_PRIVATE_KEY"], password):
        assert secret not in first.stdout + first.stderr, "aucun secret affiché"
    backup = pathlib.Path(str(env) + ".avant-renouvellement")
    assert backup.read_text() == ORIGINAL
    assert stat.S_IMODE(env.stat().st_mode) == 0o600 and stat.S_IMODE(backup.stat().st_mode) == 0o600
    assert not list(pathlib.Path(folder).glob("*.tmp-*")), "aucun fichier temporaire laissé"
    checks += 12

    # « restaurer » remet l'ancien fichier.
    back = run(env, "restaurer")
    assert back.returncode == 0 and back.stdout.strip() == "RESTAURE" and env.read_text() == ORIGINAL
    checks += 1

    # Sans clés de notifications : aucune n'est ajoutée ; ancien PGPASSWORD en clair remplacé.
    env.write_text("PGUSER=myvault_authapp\nPGPASSWORD=clair\nAUTH_SECRET=" + "c" * 64 + "\n")
    _, values = tool.new_values()
    plain = run(env, "renouveler", values)
    assert plain.returncode == 0 and plain.stdout.strip() == "RENOUVELE"
    text = env.read_text()
    assert "VAPID" not in text and "clair" not in text and settings(text)["PGPASSWORD_B64"] == values["pg"]
    checks += 2

    # Fichier sans AUTH_SECRET ou valeurs invalides : refusé, rien n'est écrit.
    env.write_text("PGUSER=myvault_authapp\nPGPASSWORD_B64=eA==\n")
    refused = run(env, "renouveler", tool.new_values()[1])
    assert refused.returncode == 2 and env.read_text() == "PGUSER=myvault_authapp\nPGPASSWORD_B64=eA==\n"
    bad = run(env, "renouveler", {"pg": "x", "secret": "court"})
    assert bad.returncode == 2
    checks += 2

# Droits de connexion : seules les bases changées sont à remettre, telles qu'avant.
before = {1: {"myvault": "FULL", "myvault_authapp": "READONLY"}, 2: {"myvault_beta": "FULL"}}
after = {1: {"myvault": "FULL"}, 2: {"myvault_beta": "FULL"}}
assert tool.changed_permissions(before, after) == {1: before[1]}
assert tool.changed_permissions(before, before) == {}
checks += 2

# Seul le compte du site peut être visé.
users = [{"id": 1, "name": "myvault"}, {"id": 7, "name": "myvault_authapp"}, {"id": 9, "name": "myvault_beta"}]
assert tool.site_user_id(users, "myvault_authapp") == 7
for name in ("myvault", "myvault_beta", "myvault_betaapp"):
    try:
        tool.site_user_id(users, name)
    except SystemExit:
        checks += 1
    else:
        raise AssertionError("compte refusé : " + name)

print(f"PASS: renouvellement des secrets — {checks} contrôles (lignes visées seulement, copie 600, "
      "aucun secret affiché, restauration, refus hors du compte du site).")
