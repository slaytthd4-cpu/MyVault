"""Tests de deployment/compter-inscrits.py, sans serveur (faux psql)."""
import base64
import importlib.util
import os
import pathlib
import subprocess
import tempfile

here = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("inscrits", here / "compter-inscrits.py")
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

assert "email," not in mod.QUERY and "password" not in mod.QUERY, "ni e-mail ni mot de passe"
settings = {"PGHOST": "h", "PGDATABASE": "d", "PGUSER": "u", "PGPASSWORD": "s3cr3t'$(x)"}
script = mod.remote_script(settings)
assert "s3cr3t" not in script, "le mot de passe ne doit pas être dans la commande"

with tempfile.TemporaryDirectory() as tmp:
    tmp = pathlib.Path(tmp)
    psql = tmp / "psql"
    psql.write_text(
        '#!/bin/bash\n[ "$PGPASSWORD" = "$EXPECTED" ] || exit 3\n'
        '[[ "$PGOPTIONS" == *default_transaction_read_only=on* ]] || exit 4\n'
        'printf "inscription,pseudo,nom,confirme\\n2026-01-01 10:00,sacha,Sacha é,oui\\n"\n'
    )
    psql.chmod(0o755)
    r = subprocess.run(
        ["bash", "-c", script], input=(settings["PGPASSWORD"] + "\n").encode(), capture_output=True,
        env={**os.environ, "PATH": f"{tmp}:{os.environ['PATH']}", "EXPECTED": settings["PGPASSWORD"]},
    )
    assert r.returncode == 0, r.stderr

    key, cert = tmp / "cle.pem", tmp / "cert.pem"
    subprocess.run(
        ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-subj", "/CN=test", "-days", "1",
         "-keyout", str(key), "-out", str(cert)], check=True, capture_output=True,
    )
    hidden = mod.encrypt(r.stdout, base64.b64encode(cert.read_bytes()).decode())
    assert b"sacha" not in base64.b64decode(hidden), "le résultat doit être chiffré"
    clear = subprocess.run(
        ["openssl", "cms", "-decrypt", "-binary", "-inform", "DER", "-inkey", str(key), "-recip", str(cert)],
        input=base64.b64decode(hidden), capture_output=True, check=True,
    ).stdout
    assert clear == r.stdout

for bad in ("", base64.b64encode(b"pas un certificat").decode()):
    try:
        mod.encrypt(b"x", bad)
    except RuntimeError:
        continue
    raise AssertionError("mauvais certificat accepté")

print("PASS: inscrits — lecture seule, ni e-mail ni mot de passe, résultat toujours chiffré.")
