"""Test de deployment/configurer-notifications.py, en local, sur un faux
myvault.env (aucune connexion au serveur) : les clés sont ajoutées une seule
fois, le fichier reste privé (600), la clé privée n'est jamais affichée et
le serveur du site accepte les clés créées."""

import importlib.util
import json
import os
import pathlib
import stat
import subprocess
import tempfile

here = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("configurer", here / "configurer-notifications.py")
configurer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(configurer)

checks = 0
with tempfile.TemporaryDirectory() as folder:
    env = pathlib.Path(folder) / "myvault.env"
    env.write_text("PUBLIC_ORIGIN=https://myvault.example\nAUTH_SECRET=abc")
    os.chmod(env, 0o644)

    first = subprocess.run(["bash", "-c", configurer.remote_command(str(env))], capture_output=True, text=True, check=True)
    assert first.stdout.startswith("CREE "), first.stdout + first.stderr
    checks += 1
    text = env.read_text()
    values = dict(
        line.split("=", 1) for line in text.splitlines() if line and not line.startswith("#") and "=" in line
    )
    assert values["AUTH_SECRET"] == "abc", "lignes existantes conservées"
    assert values["VAPID_SUBJECT"] == "https://myvault.example", "contact = adresse du site"
    assert values["VAPID_PRIVATE_KEY"] not in first.stdout + first.stderr, "clé privée jamais affichée"
    assert stat.S_IMODE(env.stat().st_mode) == 0o600, "fichier privé (600)"
    checks += 4

    second = subprocess.run(["bash", "-c", configurer.remote_command(str(env))], capture_output=True, text=True, check=True)
    assert second.stdout.strip() == "DEJA" and env.read_text() == text, "rien n'est modifié la deuxième fois"
    checks += 1

    # Le serveur du site lit ces clés et signe un jeton valable.
    probe = subprocess.run(
        [
            "node",
            "-e",
            "const p=require(process.argv[1]);const k=p.vapidKeys(JSON.parse(process.argv[2]));"
            "process.stdout.write(String(p.vapidToken('https://fcm.googleapis.com/x',k).split('.').length))",
            str(here.parent / "server" / "push.cjs"),
            json.dumps(values),
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    assert probe.stdout == "3", probe.stdout + probe.stderr
    checks += 1

print(f"PASS: clés des notifications — {checks} contrôles (ajout unique, lignes conservées, fichier privé, clé privée jamais affichée, clés acceptées par le site).")
