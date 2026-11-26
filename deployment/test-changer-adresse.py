"""Test de deployment/changer-adresse.py, en local, sur un faux myvault.env
(aucune connexion au serveur) : seules PUBLIC_ORIGIN et VAPID_SUBJECT
changent, une copie de l'ancien fichier est gardée, tout reste privé (600),
aucun secret n'est affiché et une seconde exécution ne change rien."""

import importlib.util
import os
import pathlib
import stat
import subprocess
import tempfile

here = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("adresse", here / "changer-adresse.py")
adresse = importlib.util.module_from_spec(spec)
spec.loader.exec_module(adresse)

checks = 0
for bad in ("http://dexvault.fr", "https://dexvault.fr/", "https://dexvault.fr/connexion", "dexvault.fr"):
    try:
        adresse.check_origin(bad)
    except SystemExit:
        checks += 1
    else:
        raise AssertionError("adresse refusée : " + bad)
assert adresse.check_origin("https://dexvault.fr") == "https://dexvault.fr"

ORIGINAL = (
    "NODE_ENV=production\n"
    "PUBLIC_ORIGIN=https://myvault.alwaysdata.net\n"
    "PGPASSWORD_B64=c2VjcmV0\n"
    "AUTH_SECRET=tres-secret\n"
    "# VAPID_SUBJECT=https://commentaire.example\n"
    "VAPID_PRIVATE_KEY=cle-privee\n"
    "VAPID_SUBJECT=https://myvault.alwaysdata.net\n"
)

with tempfile.TemporaryDirectory() as folder:
    env = pathlib.Path(folder) / "myvault.env"
    env.write_text(ORIGINAL)
    os.chmod(env, 0o600)

    def run():
        return subprocess.run(
            ["bash", "-c", adresse.remote_command("https://dexvault.fr", str(env))],
            capture_output=True, text=True, check=True,
        )

    first = run()
    assert first.stdout.strip() == "MODIFIE https://myvault.alwaysdata.net -> https://dexvault.fr", first.stdout + first.stderr
    checks += 1
    expected = (
        ORIGINAL.replace("PUBLIC_ORIGIN=https://myvault.alwaysdata.net", "PUBLIC_ORIGIN=https://dexvault.fr")
        .replace("\nVAPID_SUBJECT=https://myvault.alwaysdata.net", "\nVAPID_SUBJECT=https://dexvault.fr")
    )
    assert env.read_text() == expected, "seules les deux adresses changent, commentaires et secrets intacts"
    checks += 1
    for secret in ("tres-secret", "c2VjcmV0", "cle-privee"):
        assert secret not in first.stdout + first.stderr, "aucun secret affiché"
    checks += 1
    backup = pathlib.Path(str(env) + ".avant-changement-adresse")
    assert backup.read_text() == ORIGINAL, "copie de l'ancien fichier"
    assert stat.S_IMODE(env.stat().st_mode) == 0o600 and stat.S_IMODE(backup.stat().st_mode) == 0o600, "fichiers privés (600)"
    checks += 2

    second = run()
    assert second.stdout.strip() == "DEJA https://dexvault.fr" and env.read_text() == expected, "rien ne change la deuxième fois"
    assert backup.read_text() == ORIGINAL, "la copie d'origine n'est pas écrasée"
    checks += 1

    env.write_text("AUTH_SECRET=x\n")
    missing = subprocess.run(
        ["bash", "-c", adresse.remote_command("https://dexvault.fr", str(env))], capture_output=True, text=True
    )
    assert missing.returncode != 0 and env.read_text() == "AUTH_SECRET=x\n", "fichier sans PUBLIC_ORIGIN laissé tel quel"
    checks += 1

print(f"PASS: changement d'adresse — {checks} contrôles (adresses refusées, deux lignes seulement, secrets jamais affichés, copie gardée, fichiers privés, relance sans effet).")
