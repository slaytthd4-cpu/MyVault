"""Contrôle en lecture seule du serveur après l'intrusion chez alwaysdata.

alwaysdata demande de vérifier l'intégrité de ses fichiers sur la période où
l'attaquant était présent : du 15/12/2026 6h55 au 16/12/2026 13h30, heure de
Paris. Rien n'est écrit sur le serveur, et rien de privé n'est affiché (le
dépôt est public, ses journaux aussi) :

1. Code du site : chaque fichier de dist/ et server/ est comparé à la version
   publiée (commit noté dans .myvault-version). Seuls les chemins des fichiers
   différents, absents ou en trop sont affichés.
2. Fichiers du compte modifiés pendant l'intrusion : chemins affichés seulement
   pour le code et les réglages (.js, .env, .sh, .bashrc…), le reste (photos,
   sauvegardes, journaux) seulement compté par dossier.
3. Clés SSH autorisées (empreintes, qui sont publiques) et nombre de tâches
   planifiées (crontab), sans leur contenu.

Secrets : SFTP_USER / SFTP_PASSWORD / SFTP_APP_DIR (comme la publication).
"""
import collections
import importlib.util
import pathlib
import shlex
import stat
from pathlib import PurePosixPath

here = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("publier", here / "publier.py")
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)

HOME = "/home/myvault"
# Heure de Paris = UTC+1 en décembre.
DEBUT, FIN = "2026-12-15 05:55 UTC", "2026-12-16 12:30 UTC"
DONNEES = {"upload", "uploads", "exports", "backups", "node_modules", "photos", "post-photos"}
CODE = {".js", ".cjs", ".mjs", ".html", ".css", ".json", ".py", ".sh", ".php", ".env", ".conf",
        ".htaccess", ".pem", ".key", ".jks", ".keystore", ".ini", ".toml", ".yml", ".yaml"}
FICHIERS_SENSIBLES = {"authorized_keys", "authorized_keys2", ".bashrc", ".profile", ".bash_profile",
                      "crontab", ".htaccess", "myvault.env", "proprietaire.env"}

SCRIPT_SERVEUR = f"""set -u
echo '== FICHIERS'
find {HOME} -xdev \\( -path {HOME}/admin/logs -o -name node_modules -o -path {HOME}/.cache -o -path {HOME}/.npm \\) -prune \\
  -o -type f -newermt {shlex.quote(DEBUT)} ! -newermt {shlex.quote(FIN)} -printf '%TY-%Tm-%Td %TH:%TM\\t%p\\n' 2>/dev/null
echo '== CLES'
for f in {HOME}/.ssh/authorized_keys {HOME}/.ssh/authorized_keys2; do
  [ -f "$f" ] && ssh-keygen -lf "$f" 2>/dev/null | awk '{{print $1, $2, $NF}}'
done
echo '== CRON'
crontab -l 2>/dev/null | grep -cv '^\\s*\\(#\\|$\\)' || true
echo '== FIN'
"""


def classer(lignes):
    """Sépare les fichiers modifiés à montrer (code, réglages) de ceux à
    seulement compter (données), par dossier."""
    montres, comptes = [], collections.Counter()
    for ligne in lignes:
        if "\t" not in ligne:
            continue
        quand, chemin = ligne.split("\t", 1)
        p = PurePosixPath(chemin)
        if not DONNEES.intersection(p.parts) and (p.suffix.lower() in CODE or p.name in FICHIERS_SENSIBLES):
            montres.append(f"{quand}  {chemin}")
        else:
            relatif = p.relative_to(HOME) if p.is_relative_to(HOME) else p
            comptes["/".join(relatif.parts[:2]) if len(relatif.parts) > 2 else str(relatif.parent)] += 1
    return sorted(montres), comptes


def sections(sortie):
    parts, courant = {}, None
    for ligne in sortie.splitlines():
        if ligne.startswith("== "):
            courant = ligne[3:].strip()
            parts[courant] = []
        elif courant:
            parts[courant].append(ligne)
    return parts


def controler_code(sftp):
    version = release.online_version(sftp)
    if not version:
        print("Version en ligne inconnue : comparaison du code impossible.")
        return
    print(f"Version publiée : {version[:7]}")
    attendus = release.tracked(version)
    differents, absents = [], []
    for chemin in sorted(attendus):
        data, _ = release.remote_file(sftp, chemin)
        if data is None:
            absents.append(chemin)
        elif release.sha(data) != release.sha(release.content(version, chemin, attendus)):
            differents.append(chemin)
    en_trop = []

    def parcourir(dossier):
        for info in sftp.listdir_attr(dossier):
            chemin = f"{dossier}/{info.filename}"
            if info.filename.startswith(".") or info.filename in DONNEES:
                continue
            if stat.S_ISDIR(info.st_mode):
                parcourir(chemin)
            elif chemin not in attendus:
                en_trop.append(chemin)

    for racine in ("dist", "server"):
        parcourir(racine)
    print(f"{len(attendus)} fichiers comparés à Git.")
    for titre, liste in (("Différents de Git", differents), ("Absents", absents), ("En trop", en_trop)):
        if liste:
            print(f"::warning::{titre} ({len(liste)}) : " + ", ".join(liste[:50]))
    if not (differents or absents or en_trop):
        print("Code du site identique à la version publiée.")


def main():
    with release.connect() as sftp:
        print("== 1. Code du site")
        controler_code(sftp)
        canal = sftp.get_channel().get_transport().open_session(timeout=20)
        canal.settimeout(300)
        canal.exec_command("bash -c " + shlex.quote(SCRIPT_SERVEUR))
        sortie = canal.makefile("r").read().decode(errors="replace")
        canal.recv_exit_status()
    parts = sections(sortie)
    if "FIN" not in parts:
        raise SystemExit("Le contrôle sur le serveur n'est pas allé au bout.")
    montres, comptes = classer(parts.get("FICHIERS", []))
    print(f"== 2. Fichiers modifiés entre le {DEBUT} et le {FIN}")
    for ligne in montres[:200]:
        print("  " + ligne)
    if not montres:
        print("  Aucun fichier de code ou de réglages modifié pendant l'intrusion.")
    for dossier, n in sorted(comptes.items()):
        print(f"  {n} autre(s) fichier(s) dans {dossier}")
    print("== 3. Accès")
    cles = parts.get("CLES", [])
    print(f"  {len(cles)} clé(s) SSH autorisée(s)" + (" :" if cles else "."))
    for cle in cles:
        print("    " + cle)
    cron = (parts.get("CRON") or ["0"])[0].strip() or "0"
    print(f"  {cron} tâche(s) planifiée(s) dans la crontab.")


if __name__ == "__main__":
    main()
