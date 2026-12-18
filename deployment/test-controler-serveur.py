"""Test de deployment/controler-serveur.py sans serveur : le script lancé sur
le serveur est du bash valide, et seuls les chemins de code ou de réglages
sont affichés (les photos et sauvegardes sont seulement comptées)."""
import importlib.util
import pathlib
import subprocess

here = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("controle", here / "controler-serveur.py")
controle = importlib.util.module_from_spec(spec)
spec.loader.exec_module(controle)

subprocess.run(["bash", "-n", "-c", controle.SCRIPT_SERVEUR], check=True)
sortie = """== FICHIERS
2026-12-15 08:00\t/home/myvault/MyVault-comptes/myvault-app/server/app.cjs
2026-12-15 09:00\t/home/myvault/MyVault-comptes/myvault-app/myvault.env
2026-12-15 09:10\t/home/myvault/.ssh/authorized_keys
2026-12-15 10:00\t/home/myvault/MyVault-comptes/myvault-app/uploads/abc.js
2026-12-15 10:00\t/home/myvault/MyVault-comptes/myvault-app/uploads/photo.webp
2026-12-16 02:00\t/home/myvault/sauvegardes-myvault/myvault-2026-12-16.sql.gz
== CLES
256 SHA256:abc (ED25519)
== CRON
0
== FIN
"""
parts = controle.sections(sortie)
assert set(parts) == {"FICHIERS", "CLES", "CRON", "FIN"}
montres, comptes = controle.classer(parts["FICHIERS"])
assert [m.split("  ")[1] for m in montres] == [
    "/home/myvault/MyVault-comptes/myvault-app/server/app.cjs",
    "/home/myvault/MyVault-comptes/myvault-app/myvault.env",
    "/home/myvault/.ssh/authorized_keys",
], montres
assert comptes == {"MyVault-comptes/myvault-app": 2, "sauvegardes-myvault": 1}, comptes
print("PASS: contrôle du serveur — script valide, chemins privés seulement comptés.")
