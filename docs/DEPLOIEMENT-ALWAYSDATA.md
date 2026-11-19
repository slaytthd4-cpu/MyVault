# Publier MyVault sur alwaysdata

La publication se lance à la main depuis GitHub Actions, toujours depuis `main`. Elle met à jour le site Node.js alwaysdata `1106271` (https://myvault.alwaysdata.net/). L'outil est `deployment/publier.py`.

## En une phrase

L'outil envoie les fichiers de `dist/` et `server/` qui ont changé depuis la version en ligne, supprime ceux qui ont été retirés de Git et ne touche à rien d'autre. Il sauvegarde tout ce qu'il modifie avant de commencer et peut revenir en arrière.

## Lancer la publication

1. Dans **Actions**, ouvrir « Publier MyVault sur alwaysdata (manuel) » et cliquer sur **Run workflow** avec la branche `main`.
2. Laisser `VERIFIER` pour un essai à blanc : tests, connexion, sauvegarde et liste des changements, sans rien modifier en ligne.
3. Saisir `PUBLIER_MYVAULT` pour publier. Le site est ensuite redémarré puis vérifié en HTTPS. En cas d'échec, l'ancienne version est remise automatiquement.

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
