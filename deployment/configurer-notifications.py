"""Crée les clés des notifications (VAPID) directement sur le serveur.

À lancer UNE fois, à la main, après accord du propriétaire
(.github/workflows/configurer-notifications.yml).

- Se connecte en SSH avec la même vérification d'identité du serveur que la
  publication et la sauvegarde.
- Sur le serveur, Node.js crée une paire de clés et l'ajoute à la fin de
  `myvault.env` (droits 600). La clé privée ne quitte jamais le serveur :
  elle n'apparaît ni sur GitHub, ni dans les journaux.
- Si les clés existent déjà, rien n'est modifié (on peut relancer sans
  risque).
- Les clés sont prises en compte au prochain redémarrage du site (la
  publication suivante le redémarre).
"""
import importlib.util
import pathlib
import shlex
import sys

# Même connexion SSH vérifiée que la sauvegarde.
here = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("sauvegarde", here / "sauvegarder-base.py")
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)

ENV_FILE = base.ENV_FILE

# Programme Node.js exécuté sur le serveur. Il ne lit que PUBLIC_ORIGIN et
# la présence éventuelle de clés ; il n'affiche jamais la clé privée.
NODE_SCRIPT = r"""
const fs = require("fs"), crypto = require("crypto");
const file = process.argv[1];
const text = fs.readFileSync(file, "utf8");
if (/^\s*(export\s+)?VAPID_PRIVATE_KEY=/m.test(text)) {
  console.log("DEJA");
  process.exit(0);
}
const origin = (text.match(/^\s*(?:export\s+)?PUBLIC_ORIGIN=["']?([^"'\s]+)/m) || [])[1];
const ecdh = crypto.createECDH("prime256v1");
ecdh.generateKeys();
const pub = ecdh.getPublicKey();
const raw = ecdh.getPrivateKey();
const priv = Buffer.concat([Buffer.alloc(32 - raw.length), raw]);
const lines = [
  "",
  "# Notifications sur le téléphone (créées par configurer-notifications)",
  "VAPID_PUBLIC_KEY=" + pub.toString("base64url"),
  "VAPID_PRIVATE_KEY=" + priv.toString("base64url"),
  "VAPID_SUBJECT=" + (origin && origin.startsWith("https://") ? origin : "https://myvault.alwaysdata.net"),
  "",
];
fs.appendFileSync(file, (text.endsWith("\n") ? "" : "\n") + lines.join("\n"), { mode: 0o600 });
fs.chmodSync(file, 0o600);
console.log("CREE " + pub.toString("base64url"));
"""


def remote_command(env_file=ENV_FILE):
    return "node -e " + shlex.quote(NODE_SCRIPT) + " " + shlex.quote(env_file)


def main():
    with base.open_server() as transport:
        channel = transport.open_session(timeout=20)
        channel.settimeout(60)
        channel.exec_command("bash -lc " + shlex.quote(remote_command()))
        out = channel.makefile("r").read().decode(errors="replace").strip()
        err = channel.makefile_stderr("r").read().decode(errors="replace").strip()
        status = channel.recv_exit_status()
    if status != 0 or not (out.startswith("CREE ") or out == "DEJA"):
        print("::error::Les clés n'ont pas pu être créées (code %s)." % status)
        # Le message d'erreur de Node ne contient aucune clé (rien n'a été écrit).
        print(err[-1500:])
        sys.exit(1)
    if out == "DEJA":
        print("Les clés des notifications existent déjà sur le serveur : rien n'a été modifié.")
    else:
        print("Clés des notifications créées sur le serveur (clé publique : %s…)." % out[5:17])
        print("Elles seront prises en compte à la prochaine publication (redémarrage du site).")


if __name__ == "__main__":
    main()
