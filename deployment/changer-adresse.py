"""Change l'adresse publique du site dans myvault.env, directement sur le serveur.

Lancé à la main, après accord du propriétaire
(.github/workflows/changer-adresse.yml).

- Se connecte en SSH avec la même vérification d'identité du serveur que la
  publication et la sauvegarde.
- Sur le serveur, Node.js remplace la valeur de PUBLIC_ORIGIN (et de
  VAPID_SUBJECT s'il existe) par la nouvelle adresse. Aucune autre ligne
  n'est touchée et aucun secret n'est affiché : seules les adresses le sont.
- Avant la première modification, une copie privée (600) de l'ancien fichier
  est gardée à côté : myvault.env.avant-changement-adresse.
- Relancer avec la même adresse ne change rien.
- La nouvelle adresse est prise en compte au redémarrage du site.

Usage : python3 changer-adresse.py https://dexvault.fr
"""
import importlib.util
import pathlib
import shlex
import sys
from urllib.parse import urlsplit

here = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("sauvegarde", here / "sauvegarder-base.py")
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)

ENV_FILE = base.ENV_FILE

NODE_SCRIPT = r"""
const fs = require("fs");
const [file, origin] = process.argv.slice(1);
const text = fs.readFileSync(file, "utf8");
const pattern = (name) => new RegExp("^(\\s*(?:export\\s+)?" + name + "=).*$", "m");
const current = (text.match(/^\s*(?:export\s+)?PUBLIC_ORIGIN=["']?([^"'\s]+)/m) || [])[1];
if (!current) { console.error("PUBLIC_ORIGIN absent de myvault.env"); process.exit(2); }
let next = text.replace(pattern("PUBLIC_ORIGIN"), "$1" + origin);
next = next.replace(pattern("VAPID_SUBJECT"), "$1" + origin);
if (next === text) { console.log("DEJA " + current); process.exit(0); }
const backup = file + ".avant-changement-adresse";
if (!fs.existsSync(backup)) {
  fs.writeFileSync(backup, text, { mode: 0o600 });
  fs.chmodSync(backup, 0o600);
}
const tmp = file + ".tmp-adresse";
fs.writeFileSync(tmp, next, { mode: 0o600 });
fs.chmodSync(tmp, 0o600);
fs.renameSync(tmp, file);
console.log("MODIFIE " + current + " -> " + origin);
"""


def check_origin(origin):
    parts = urlsplit(origin)
    if parts.scheme != "https" or not parts.hostname or origin != f"https://{parts.netloc}":
        raise SystemExit("L'adresse doit être de la forme https://exemple.fr (sans chemin ni / final).")
    return origin


def remote_command(origin, env_file=ENV_FILE):
    return "node -e " + shlex.quote(NODE_SCRIPT) + " " + shlex.quote(env_file) + " " + shlex.quote(origin)


def main():
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    origin = check_origin(sys.argv[1])
    with base.open_server() as transport:
        channel = transport.open_session(timeout=20)
        channel.settimeout(60)
        channel.exec_command("bash -lc " + shlex.quote(remote_command(origin)))
        out = channel.makefile("r").read().decode(errors="replace").strip()
        err = channel.makefile_stderr("r").read().decode(errors="replace").strip()
        status = channel.recv_exit_status()
    if status != 0 or not (out.startswith("MODIFIE ") or out.startswith("DEJA ")):
        print("::error::L'adresse n'a pas pu être changée (code %s)." % status)
        print(err[-500:])
        sys.exit(1)
    if out.startswith("DEJA "):
        print("myvault.env utilise déjà %s : rien n'a été modifié." % origin)
    else:
        print("myvault.env : %s" % out[8:])
        print("Copie de l'ancien fichier : myvault.env.avant-changement-adresse (sur le serveur).")


if __name__ == "__main__":
    main()
