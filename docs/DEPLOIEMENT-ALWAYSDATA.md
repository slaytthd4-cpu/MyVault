# Publier MyVault V36 sur alwaysdata

Le déploiement se lance manuellement depuis GitHub Actions sur `main`. Le site Node.js à publier est le site alwaysdata `1106271`, accessible à l’adresse https://myvault.alwaysdata.net/.

## Accès

Les quatre secrets GitHub conservent leurs noms historiques. Saisir leurs valeurs dans **Settings → Secrets and variables → Actions**.

| Secret GitHub | Valeur attendue |
| --- | --- |
| `MYVAULT_FTP_USER` | Identifiant SSH/SFTP autorisé à écrire dans le dossier de l’application. Le workflow accepte aussi le nom `MYVAULT_FTP_USERNAME`. |
| `MYVAULT_FTP_PASSWORD` | Mot de passe de cet utilisateur SSH/SFTP |
| `MYVAULT_FTP_APP_DIR` | `/home/myvault/MyVault-comptes/myvault-app` |
| `MYVAULT_ALWAYS_API_TOKEN` | Jeton API alwaysdata autorisé à lire et à redémarrer le site `1106271` |

La connexion SFTP utilise `ssh-myvault.alwaysdata.net` sur le port 22. Avant d’envoyer le mot de passe, `deployment/sftp-release.py` compare la clé ED25519 du serveur à l’empreinte SHA-256 relevée dans **alwaysdata → Accès distant → SSH/SFTP**. Si alwaysdata change la clé, vérifier la nouvelle empreinte dans cette interface avant de mettre le script à jour.

## Lancer la publication

1. Dans **Actions**, ouvrir le workflow de publication alwaysdata et cliquer sur **Run workflow**.
2. Choisir `main`. Le mode par défaut `VERIFIER` effectue les tests, la sauvegarde et le contrôle des divergences. Saisir `PUBLIER_MYVAULT` pour lancer la publication.
3. Suivre les étapes de tests, de sauvegarde, de transfert, de redémarrage et de vérification du site.

Le workflow exécute `npm ci` et `npm test`. Sur le serveur, il contrôle le chemin canonique du dossier cible, la présence de `myvault.env` et les fichiers qui identifient l’application. La configuration privée reste sur le serveur. Ce déploiement porte uniquement sur le code et n’exécute aucune opération PostgreSQL.

Le script compare les fichiers concernés à la base Git de la V36 et au contenu à publier. Il sauvegarde les fichiers existants et leurs permissions, puis vérifie les empreintes des copies. L’artefact de sauvegarde et son `manifest.json` sont disponibles dans l’exécution GitHub Actions pendant sept jours. Le manifeste indique aussi quels fichiers sont nouveaux.

Si un fichier de production contient des changements absents des deux versions Git, la publication s’arrête. Consulter les chemins signalés, comparer leurs copies dans la sauvegarde et réconcilier les changements avant un nouvel essai. La publication vérifie aussi le contenu distant avant chaque remplacement.

## Retour arrière

Le mode `restore` de `deployment/sftp-release.py` exploite le manifeste et la sauvegarde de l’exécution concernée. Il restaure le contenu et les permissions d’origine et retire les fichiers créés par cette publication quand leur empreinte correspond encore à la V36. Une modification concurrente est signalée et préservée pendant la restauration des autres fichiers.

Après une restauration, vérifier le redémarrage du site Node.js et l’ouverture de la page de connexion en HTTPS. L’artefact contient le code concerné par la publication. Les sauvegardes PostgreSQL se consultent séparément chez alwaysdata.
