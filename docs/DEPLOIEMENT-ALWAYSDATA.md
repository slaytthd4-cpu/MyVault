# Publier MyVault sur alwaysdata

La publication se lance à la main depuis GitHub Actions, toujours depuis `main`. Elle met à jour le site Node.js alwaysdata `1106271` (https://dexvault.fr/, voir « Adresse du site » plus bas). L'outil est `deployment/publier.py`.

## En une phrase

L'outil envoie les fichiers de `dist/` et `server/` qui ont changé depuis la version en ligne, supprime ceux qui ont été retirés de Git et ne touche à rien d'autre. Il sauvegarde tout ce qu'il modifie avant de commencer et peut revenir en arrière.

## Lancer la publication

1. Dans **Actions**, ouvrir « Publier MyVault sur alwaysdata (manuel) » et cliquer sur **Run workflow** avec la branche `main`.
2. Laisser `VERIFIER` pour un essai à blanc : tests, connexion, sauvegarde et liste des changements, sans rien modifier en ligne.
3. Saisir `PUBLIER_MYVAULT` pour publier. Le site est ensuite redémarré puis vérifié en HTTPS : la présentation publique (`/`, sans compte), la page de connexion et quelques fichiers doivent être identiques au commit publié. En cas d'échec, l'ancienne version est remise automatiquement. Après une publication réussie, les moteurs de recherche sont prévenus par IndexNow (adresses de `dist/sitemap.xml`) ; si cet envoi échoue, la publication reste valide.

## Ce que fait l'outil

- **Version en ligne.** Le serveur garde le commit publié dans `myvault-app/.myvault-version`, un fichier non servi au public. Avant la première publication avec cet outil, ce fichier n'existe pas : la production est alors comparée aux versions connues listées dans `ANCIENNES_VERSIONS` : l'import initial, la V36 et le relevé exact du site du 19 novembre 2026.
- **Périmètre.** Seuls les fichiers suivis par Git dans `dist/` et `server/` sont concernés, sauf les fichiers cachés comme `server/.env.example`. Ne sont jamais touchés : `myvault.env`, `node_modules/`, et tout fichier ajouté à la main sur le serveur.
- **Modifications manuelles.** Si un fichier en ligne ne correspond à aucune version connue, par exemple après une modification par FileZilla, la publication s'arrête sans rien changer. Comparer ce fichier avec la sauvegarde, reporter la modification dans Git si elle doit être gardée, puis relancer.
- **Garde-fous.**
  - Les fichiers essentiels (`dist/index.html`, `dist/data/catalog.json`, `server/start.cjs`, `server/app.cjs`, `server/collection.html`) ne sont jamais supprimés.
  - Un changement des dépendances de `package.json` bloque la publication : il faut d'abord installer `node_modules` à la main.
  - Aucune opération PostgreSQL n'est faite.
- **Sauvegarde.** Avant toute écriture, chaque fichier concerné est copié avec ses droits et contrôlé. La copie et son `manifest.json` restent sept jours dans l'exécution GitHub Actions, sous le nom « myvault-code-before-deployment ».
- **Retour arrière.** `publier.py restore` remet le contenu et les droits sauvegardés, recrée les fichiers supprimés, retire ceux qui ont été ajoutés et remet l'ancien `.myvault-version`. Un fichier modifié entre-temps est signalé et laissé tel quel.

- **Durée.** La publication envoie les fichiers un par un : une grosse mise à jour (les 151 Pokémon : environ 450 images et sons) dépasse 15 minutes. La limite du travail « deploy » est donc de 45 minutes. Si une publication est coupée (limite atteinte, panne de GitHub), le retour arrière automatique ne se lance pas, car une coupure n'est pas un échec. **Il suffit de relancer la publication** : les fichiers déjà à jour sont sautés, `.myvault-version` n'est écrit qu'à la fin, et le site n'est redémarré qu'une fois tout envoyé.

Le test `python3 deployment/test-publier.py` rejoue tout cela sur un faux serveur local. Il tourne aussi dans GitHub Actions avant chaque publication.

## Accès

Les quatre secrets GitHub conservent leurs noms historiques. Ils se trouvent dans **Settings → Secrets and variables → Actions**.

| Secret GitHub              | Valeur attendue                                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `MYVAULT_FTP_USER`         | Identifiant SSH/SFTP autorisé à écrire dans le dossier de l'application (le nom `MYVAULT_FTP_USERNAME` est aussi accepté) |
| `MYVAULT_FTP_PASSWORD`     | Mot de passe de cet utilisateur                                                                                           |
| `MYVAULT_FTP_APP_DIR`      | `/home/myvault/MyVault-comptes/myvault-app`                                                                               |
| `MYVAULT_ALWAYS_API_TOKEN` | Jeton API alwaysdata autorisé à lire et redémarrer le site `1106271`                                                      |

La connexion SFTP passe par `ssh-myvault.alwaysdata.net`, port 22. Avant d'envoyer le mot de passe, l'outil compare la clé ED25519 du serveur à l'empreinte relevée dans **alwaysdata → Accès distant → SSH/SFTP**. Si alwaysdata change cette clé, vérifier la nouvelle empreinte dans cette interface avant de mettre à jour `FINGERPRINT` dans `publier.py`.

## Relever le code en ligne

Si le site a été modifié à la main (FileZilla…), la publication s'arrête. Le workflow « Relever le code en ligne (lecture seule) » copie alors les fichiers de l'application en ligne sur la branche `production/releve`, par-dessus la V36, pour voir et récupérer les différences. Il n'écrit rien sur le serveur et ne lit ni `myvault.env` ni `node_modules`.

## Sauvegarde automatique de la base

Chaque nuit vers 3 h 40 (heure de Paris en hiver), le workflow « Sauvegarder la base MyVault (chaque nuit) » (`.github/workflows/sauvegarde-base.yml`) lance `deployment/sauvegarder-base.py` :

- connexion SSH avec les secrets de publication (`MYVAULT_FTP_USER`, `MYVAULT_FTP_PASSWORD`) et la même vérification d'identité du serveur ;
- lecture des paramètres `PG*` dans `myvault.env` (mot de passe `PGPASSWORD_B64` décodé), jamais affichés ; le mot de passe est transmis au serveur par l'entrée standard, pas dans la commande ;
- le compte du site (`myvault_authapp`) a des droits volontairement limités. Si la sauvegarde échoue avec « permission denied », ajouter dans GitHub (Settings → Environments → production → secrets) `MYVAULT_BACKUP_PGUSER` et `MYVAULT_BACKUP_PGPASSWORD`, le compte principal de la base créé dans l'administration alwaysdata : il remplace alors le compte du site pour la sauvegarde seulement ;
- sur le serveur, `pg_dump` compressé dans `~/sauvegardes-myvault/` (dossier 700, fichier 600, hors du site), contrôlé avant de **remplacer la sauvegarde précédente** : il en reste toujours une seule, celle des dernières 24 heures. Si la sauvegarde échoue, l'ancienne est gardée et l'exécution GitHub est en échec (e-mail de GitHub).
- Aucune donnée d'utilisateur ne passe par GitHub.

On peut aussi la lancer à la main : Actions → « Sauvegarder la base MyVault (chaque nuit) » → Run workflow. Test sans serveur : `python3 deployment/test-sauvegarde.py`.

**Restaurer** (uniquement à la demande du propriétaire, après avoir prévenu) : en SSH sur alwaysdata, avec les variables `PG*` de `myvault.env` chargées, `gzip -dc ~/sauvegardes-myvault/myvault-….sql.gz | psql`. alwaysdata garde aussi ses propres sauvegardes, restaurables depuis son interface d'administration.

### Lecture des tables personnelles

Les tables personnelles ont une sécurité par ligne **forcée**, qui s'applique aussi au propriétaire de la base. La migration `004_backup_read.sql` ajoute la règle `backup_read` : le propriétaire (compte de la sauvegarde) peut **lire** toutes les lignes, sans aucun droit d'écriture en plus ; le rôle du site reste limité à son compte. La sauvegarde utilise `pg_dump --enable-row-security`. Test : `scripts/test-backup-policy.cjs`.

## Appliquer une migration de la base

Uniquement après accord du propriétaire. Actions → « Appliquer une migration de la base (manuel) » → Run workflow, avec le numéro (ex. `4`) et `APPLIQUER_MIGRATION`. L'outil (`deployment/appliquer-migration.py`) utilise le compte de la sauvegarde, refuse si la base n'est pas exactement à la version précédente (jamais deux fois, jamais dans le désordre) et s'arrête à la première erreur, la transaction étant alors annulée.

## Surveillance du site

`.github/workflows/surveillance.yml` vérifie **chaque heure** (à la minute 17, et à la main depuis l'onglet Actions) que DexVault répond, avec `deployment/surveiller.py`, sans compte ni mot de passe :

- la page de connexion (le serveur Node.js répond, et la page contient « DexVault ») ;
- `/api/auth/session` (le serveur interroge la base à chaque visite : une réponse correcte prouve que la base répond aussi).

Chaque vérification est retentée 3 fois (20 s d'écart) avant de conclure à une panne. En cas de panne, une alerte **« 🚨 DexVault ne répond plus »** est ouverte dans les Issues du dépôt (étiquette `surveillance`, une seule à la fois) et l'exécution échoue : GitHub prévient par e-mail. Dès que le site répond de nouveau, l'alerte est fermée automatiquement avec un commentaire. Un site lent (plus de 8 s) est signalé dans le rapport sans déclencher d'alerte.

Fréquence : une fois par heure, parce que le dépôt est privé et que les minutes gratuites de GitHub Actions sont limitées (environ 720 minutes par mois pour la surveillance). Test : `python3 deployment/test-surveillance.py` (faux site local : sain, base en panne, page cassée, panne passagère, site éteint), lancé aussi par la CI.

Un second robot, `.github/workflows/veille-cartes.yml`, vérifie chaque lundi si TCGdex ou Pokécardex ont des cartes absentes du catalogue et ouvre alors une alerte « 🆕 Nouvelles cartes à ajouter » (voir `catalogue/LISEZ-MOI.md`, « Veille des nouvelles cartes »).

## Clés des notifications (une seule fois)

Workflow manuel **« Créer les clés des notifications »** (Actions → Run workflow, taper `CREER_CLES_NOTIFICATIONS`), avec `deployment/configurer-notifications.py` : connexion SSH vérifiée comme la sauvegarde, puis Node.js crée la paire de clés **sur le serveur** et l'ajoute à la fin de `myvault.env` (droits 600). La clé privée n'apparaît ni sur GitHub ni dans les journaux ; seul le début de la clé publique est affiché. Sans effet si les clés existent déjà. Publier ensuite pour redémarrer le site. Test local : `python3 deployment/test-configurer-notifications.py` (aussi dans la CI).

## Renouveler les secrets

Créé après l'intrusion chez alwaysdata des 15 et 16 décembre 2026 (alwaysdata demande de considérer comme volés tous les secrets rangés sur ses serveurs). Workflow manuel **« Renouveler les secrets du site »** (Actions → Run workflow, taper `RENOUVELER_SECRETS`), seulement après accord du propriétaire, avec `deployment/renouveler-secrets.py` :

- tire au hasard un nouveau mot de passe pour `myvault_authapp` et une nouvelle `AUTH_SECRET`, jamais affichés (ils passent au serveur par l'entrée standard) ;
- sur le serveur, Node.js réécrit `myvault.env` (droits 600) : `PGPASSWORD_B64` et `AUTH_SECRET` remplacés, et si le site avait des clés de notifications, une nouvelle paire créée sur place. Les autres lignes ne bougent pas. Copie de l'ancien fichier : `myvault.env.avant-renouvellement` (600) ;
- donne le nouveau mot de passe à alwaysdata par l'API (secret `MYVAULT_ALWAYS_API_TOKEN`) ; si l'API refuse, l'ancien `myvault.env` est remis aussitôt ; les droits de connexion des bases sont relevés avant et, si alwaysdata les a changés, remis tels qu'avant ;
- redémarre le site et vérifie qu'il répond (il ne démarre que s'il se connecte à la base).

Ce que vivent les joueurs : personne n'est déconnecté. Une page restée ouverte pendant le changement dit une fois « La page a expiré » à l'enregistrement suivant : il suffit de la recharger. Les téléphones abonnés aux notifications se réabonnent seuls avec les nouvelles clés à la prochaine ouverture de DexVault (`Push.renew`, `dist/js/core/push.js`).

Si le site ne redémarre pas : en SSH, `cd ~/MyVault-comptes/myvault-app && cp myvault.env.avant-renouvellement myvault.env`, remettre dans l'administration alwaysdata (Bases de données → PostgreSQL → Utilisateurs → `myvault_authapp`) un mot de passe et le reporter encodé en base64 dans `PGPASSWORD_B64`, puis redémarrer le site.

Restent à changer à la main par le propriétaire, dans l'administration alwaysdata : mot de passe du compte (et double authentification), mots de passe SSH/FTP, mot de passe du compte principal de la base et des boîtes e-mail, puis les recoller dans les secrets GitHub (voir « Accès »). Le jeton API a été renouvelé par alwaysdata le 17 décembre 2026.

### Contrôler le serveur (lecture seule)

Workflow manuel **« Contrôler le serveur après l'intrusion »**, avec `deployment/controler-serveur.py`. Rien n'est écrit sur le serveur. Il compare chaque fichier de `dist/` et `server/` en ligne à la version publiée (`.myvault-version`), liste les fichiers de code ou de réglages du compte modifiés entre le 15/12/2026 6h55 et le 16/12/2026 13h30 (heure de Paris), compte seulement les autres (photos, sauvegardes), et donne les empreintes des clés SSH autorisées et le nombre de tâches planifiées. Le dépôt étant public, ses journaux le sont aussi : aucun contenu de fichier, nom de joueur ni secret n'y apparaît.

## Appli Android : clé et fabrication

Deux workflows manuels, détaillés dans [APPLI-ANDROID.md](APPLI-ANDROID.md), étape 3 :

- **« Créer la clé de l'appli Android »** (une seule fois, taper `CREER_CLE_ANDROID`). Il fabrique la clé de signature et la range sur alwaysdata dans `~/android-dexvault/` (dossier 700, fichiers 600), hors du site et hors de la publication. Il ne remplace jamais une clé existante.
- **« Fabriquer l'appli Android »**. Il récupère cette clé, fabrique l'appli avec Bubblewrap, puis met à disposition le `.aab` et le `.apk`.

Les deux utilisent les secrets SFTP de la publication et la même vérification d'identité du serveur. Aucun mot de passe n'apparaît dans les journaux. Test : `python3 deployment/test-cle-android.py` (aussi dans la CI).

## Adresse du site (dexvault.fr)

Le site répond sur **https://dexvault.fr**. L'ancienne adresse `myvault.alwaysdata.net` est coupée, sans redirection. Les noms techniques du compte alwaysdata (`ssh-myvault.alwaysdata.net`, `postgresql-myvault.alwaysdata.net`, compte `myvault`) ne changent pas.

L'adresse est écrite à quatre endroits, qu'il faut changer **ensemble** :

1. `PUBLIC_ORIGIN` dans `myvault.env` sur le serveur. Le serveur refuse les connexions venant d'une autre adresse (protection CSRF) et s'en sert pour les liens des e-mails. `VAPID_SUBJECT`, s'il est présent, prend la même valeur.
2. La vérification de publication (`.github/workflows/deploy-alwaysdata.yml`). Elle exige que le site alwaysdata `1106271` ait l'adresse `dexvault.fr`, puis elle contrôle les fichiers sur `https://dexvault.fr`.
3. La surveillance horaire (`.github/workflows/surveillance.yml`).
4. Les exemples (`server/.env.example`, `deployment/CONFIGURER.html`).

### Bascule, dans l'ordre

1. **DNS (chez le bureau d'enregistrement du domaine, par exemple OVH).** Faire pointer `dexvault.fr` et `www.dexvault.fr` vers alwaysdata, avec les enregistrements indiqués par **alwaysdata → Domaines**. Le plus simple est souvent de déclarer le domaine chez alwaysdata et de mettre ses serveurs DNS (`dns1.alwaysdata.com`, `dns2.alwaysdata.com`) chez le bureau d'enregistrement. Le changement peut prendre jusqu'à 24 h.
2. **alwaysdata → Web → Sites → site `1106271` → Adresses.** Ajouter `dexvault.fr` (et `www.dexvault.fr` si souhaité). Vérifier dans **Web → SSL** qu'un certificat Let's Encrypt est actif pour la nouvelle adresse.
3. **Contrôler** que `https://dexvault.fr` affiche la page de connexion, avec le cadenas.
4. **Le même jour :** fusionner la pull request du changement d'adresse, puis lancer **Actions → « Changer l'adresse du site (manuel) »** avec `CHANGER_ADRESSE`. Cet outil (`deployment/changer-adresse.py`) remplace `PUBLIC_ORIGIN` et `VAPID_SUBJECT` dans `myvault.env` sans toucher aux autres lignes ni afficher de secret, garde une copie de l'ancien fichier (`myvault.env.avant-changement-adresse`, droits 600), redémarre le site et vérifie qu'il accepte la nouvelle adresse. Pour revenir en arrière : relancer avec l'ancienne adresse. Test sans serveur : `python3 deployment/test-changer-adresse.py`.
5. **Retirer** `myvault.alwaysdata.net` des adresses du site `1106271`.

### Ce que vivent les utilisateurs

Pour le navigateur, une nouvelle adresse est un nouveau site :

- tout le monde doit **se reconnecter** une fois (les comptes, classeurs et collections sont sur le serveur et restent intacts) ;
- les réglages gardés dans le navigateur (thème, tutoriel déjà vu…) repartent à zéro ;
- l'application installée sur l'écran d'accueil pointe encore vers l'ancienne adresse : il faut la **supprimer et la réinstaller** depuis `https://dexvault.fr` ;
- les **notifications** doivent être réactivées depuis la nouvelle adresse. Les anciens abonnements deviennent inutiles et sont nettoyés par le serveur dès qu'un envoi échoue.
