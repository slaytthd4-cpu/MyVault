"""Renouvelle les secrets du site dexvault.fr, directement sur le serveur.

Créé après l'intrusion chez alwaysdata des 15 et 16 décembre 2026 (alwaysdata
demande de considérer comme volés tous les secrets rangés sur ses serveurs).
Lancé à la main, seulement après accord du propriétaire
(.github/workflows/renouveler-secrets.yml).

- Tire au hasard, sur la machine de GitHub, un nouveau mot de passe pour le
  compte PostgreSQL du site (myvault_authapp) et une nouvelle AUTH_SECRET.
  Ils ne sont jamais affichés : ils passent au serveur par l'entrée standard.
- Sur le serveur, Node.js réécrit myvault.env : PGPASSWORD_B64 et AUTH_SECRET
  remplacés ; si le site avait des clés de notifications (VAPID), une
  nouvelle paire est créée sur place (la clé privée ne quitte jamais le
  serveur). Aucune autre ligne n'est touchée. Une copie privée (600) de
  l'ancien fichier est gardée à côté : myvault.env.avant-renouvellement.
- Puis le nouveau mot de passe est donné à alwaysdata par son API. Si l'API
  refuse, l'ancien myvault.env est remis aussitôt : rien n'a changé. Les
  droits de connexion des bases sont relevés avant et comparés après ; si
  alwaysdata les a changés, ils sont remis tels qu'avant.
- Le site tourne encore avec les anciens réglages jusqu'à son redémarrage,
  fait juste après par le workflow.

Secrets : SFTP_USER / SFTP_PASSWORD (comme la publication), API_TOKEN (jeton
API alwaysdata).

Usage : python3 renouveler-secrets.py
"""
import base64
import importlib.util
import json
import os
import pathlib
import secrets
import shlex
import sys
import urllib.error
import urllib.request

here = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("sauvegarde", here / "sauvegarder-base.py")
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)

ENV_FILE = base.ENV_FILE
ACCOUNT = "myvault"
SITE_PGUSER = "myvault_authapp"
NOTIFICATIONS_COMMENT = "# Notifications sur le téléphone"

# Programme Node.js exécuté sur le serveur. « renouveler » lit sur l'entrée
# standard {"pg": mot de passe en base64, "secret": AUTH_SECRET} ; « restaurer »
# remet la copie de l'ancien fichier. Rien de secret n'est affiché : seul le
# début de la nouvelle clé publique des notifications (publique) l'est.
NODE_SCRIPT = r"""
const fs = require("fs"), crypto = require("crypto");
const [file, mode] = process.argv.slice(1);
const backup = file + ".avant-renouvellement";
const tmp = file + ".tmp-renouvellement";
const write = (path, text) => {
  fs.writeFileSync(tmp, text, { mode: 0o600 });
  fs.chmodSync(tmp, 0o600);
  fs.renameSync(tmp, path);
};
if (mode === "restaurer") {
  if (!fs.existsSync(backup)) { console.error("Pas de copie de l'ancien fichier."); process.exit(2); }
  write(file, fs.readFileSync(backup, "utf8"));
  console.log("RESTAURE");
  process.exit(0);
}
if (mode !== "renouveler") { console.error("Mode inconnu."); process.exit(2); }
const input = JSON.parse(fs.readFileSync(0, "utf8"));
if (!/^[A-Za-z0-9+/=]{20,}$/.test(input.pg) || !/^[a-f0-9]{64,}$/.test(input.secret)) {
  console.error("Nouvelles valeurs invalides."); process.exit(2);
}
const text = fs.readFileSync(file, "utf8");
const key = (line) => (line.match(/^\s*(?:export\s+)?([A-Za-z0-9_]+)=/) || [])[1];
const value = (name) => {
  const line = text.split("\n").find((l) => key(l) === name);
  return line ? line.slice(line.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "") : "";
};
const hadVapid = Boolean(value("VAPID_PRIVATE_KEY"));
const subject = value("VAPID_SUBJECT") || value("PUBLIC_ORIGIN");
const out = [];
let pg = false, secret = false;
for (const line of text.split("\n")) {
  const k = key(line);
  if (line.trim().startsWith("# Notifications sur le téléphone")) continue;
  if (k && k.startsWith("VAPID_")) continue;
  if (k === "PGPASSWORD" || k === "PGPASSWORD_B64") {
    if (!pg) out.push("PGPASSWORD_B64=" + input.pg);
    pg = true;
    continue;
  }
  if (k === "AUTH_SECRET") {
    if (!secret) out.push("AUTH_SECRET=" + input.secret);
    secret = true;
    continue;
  }
  out.push(line);
}
if (!pg || !secret) { console.error("PGPASSWORD ou AUTH_SECRET absent de myvault.env."); process.exit(2); }
let next = out.join("\n").replace(/\n*$/, "\n");
let pub = "";
if (hadVapid) {
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  const raw = ecdh.getPrivateKey();
  pub = ecdh.getPublicKey().toString("base64url");
  next += [
    "",
    "# Notifications sur le téléphone (renouvelées par renouveler-secrets)",
    "VAPID_PUBLIC_KEY=" + pub,
    "VAPID_PRIVATE_KEY=" + Buffer.concat([Buffer.alloc(32 - raw.length), raw]).toString("base64url"),
    "VAPID_SUBJECT=" + (subject || "https://dexvault.fr"),
    "",
  ].join("\n");
}
fs.writeFileSync(backup, text, { mode: 0o600 });
fs.chmodSync(backup, 0o600);
write(file, next);
console.log("RENOUVELE" + (pub ? " " + pub.slice(0, 12) : ""));
"""


def remote_command(mode, env_file=ENV_FILE):
    return "node -e " + shlex.quote(NODE_SCRIPT) + " " + shlex.quote(env_file) + " " + shlex.quote(mode)


def new_values():
    password = secrets.token_urlsafe(32)
    return password, {"pg": base64.b64encode(password.encode()).decode(), "secret": secrets.token_hex(32)}


def api(method, path, data=None):
    token = os.environ["API_TOKEN"]
    request = urllib.request.Request(
        "https://api.alwaysdata.com/v1/" + path,
        method=method,
        data=None if data is None else json.dumps(data).encode(),
        headers={
            "Authorization": "Basic " + base64.b64encode(f"{token} account={ACCOUNT}:".encode()).decode(),
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            text = response.read().decode()
    except urllib.error.HTTPError as error:
        # Le corps d'erreur d'alwaysdata décrit le champ refusé, sans secret.
        raise RuntimeError(f"API alwaysdata {method} {path} : {error.code} {error.read().decode()[:300]}") from None
    return json.loads(text) if text.strip() else None


def site_user_id(users, name):
    if name != SITE_PGUSER:
        raise SystemExit(f"Refusé : myvault.env n'utilise pas le compte du site ({SITE_PGUSER}).")
    found = [u for u in users if u.get("name") == name]
    if len(found) != 1:
        raise SystemExit(f"Compte PostgreSQL {name} introuvable chez alwaysdata.")
    return found[0]["id"]


def database_permissions():
    """Droits de connexion de chaque base PostgreSQL du compte, par numéro."""
    return {d["id"]: d.get("permissions") or {} for d in api("GET", "database/?type=POSTGRESQL")}


def changed_permissions(before, after):
    """Bases dont alwaysdata a changé les droits de connexion pendant le
    changement de mot de passe (à remettre tels qu'avant)."""
    return {i: perms for i, perms in before.items() if after.get(i) != perms}


def restore_permissions(before, after):
    for database_id, perms in changed_permissions(before, after).items():
        api("PATCH", f"database/{database_id}/", {"permissions": perms})
        print(f"::warning::Droits de connexion de la base {database_id} remis comme avant le changement.")


def run(transport, mode, stdin=None):
    channel = transport.open_session(timeout=20)
    channel.settimeout(60)
    channel.exec_command("bash -lc " + shlex.quote(remote_command(mode)))
    if stdin is not None:
        channel.sendall(stdin.encode())
    channel.shutdown_write()
    out = channel.makefile("r").read().decode(errors="replace").strip()
    err = channel.makefile_stderr("r").read().decode(errors="replace").strip()
    return channel.recv_exit_status(), out, err


def main():
    if not os.environ.get("API_TOKEN"):
        raise SystemExit("Secret MYVAULT_ALWAYS_API_TOKEN manquant.")
    users = api("GET", "database/user/?type=POSTGRESQL")
    password, values = new_values()
    with base.open_server() as transport:
        with transport.open_sftp_client() as sftp:
            with sftp.open(ENV_FILE, "r") as handle:
                settings = base.read_pg_settings(handle.read().decode())
        user_id = site_user_id(users, settings["PGUSER"])
        status, out, err = run(transport, "renouveler", json.dumps(values))
        if status != 0 or not out.startswith("RENOUVELE"):
            print("::error::myvault.env n'a pas pu être réécrit (code %s) : rien n'a changé." % status)
            print(err[-500:])
            sys.exit(1)
        before = database_permissions()
        try:
            api("PATCH", f"database/user/{user_id}/", {"password": password})
        except Exception as error:
            status, back, err = run(transport, "restaurer")
            print("::error::alwaysdata a refusé le nouveau mot de passe (%s)." % error)
            print("Ancien myvault.env remis : %s." % ("oui" if back == "RESTAURE" else "NON, " + err[-300:]))
            sys.exit(1)
    restore_permissions(before, database_permissions())
    print(f"Nouveau mot de passe pour {SITE_PGUSER} et nouvelle AUTH_SECRET dans myvault.env.")
    if len(out.split()) > 1:
        print("Nouvelles clés des notifications (clé publique : %s…)." % out.split()[1])
    print("Copie de l'ancien fichier : myvault.env.avant-renouvellement (sur le serveur).")
    print("Le site doit être redémarré pour les prendre en compte.")


if __name__ == "__main__":
    main()
