# Publication contrôlée de MyVault sur alwaysdata

L'application de production est un site **Node.js** sur alwaysdata, distinct du dépôt GitHub. Une fusion sur `main` **ne déploie pas automatiquement**.

Le workflow GitHub **Publier MyVault sur alwaysdata (manuel)** (`.github/workflows/deploy-alwaysdata.yml`) sert à publier la version v36 *seulement après configuration explicite et lancement manuel*.

## Préparer les accès (une seule fois)

Dans le dépôt GitHub privé : **Settings → Secrets and variables → Actions → New repository secret**.

Créer ces quatre secrets, sans jamais les envoyer dans un chat ni les placer dans un fichier du dépôt :

| Secret | Valeur |
| --- | --- |
| `MYVAULT_FTP_USER` | Identifiant FTP alwaysdata avec droits d'écriture sur les fichiers de MyVault |
| `MYVAULT_FTP_PASSWORD` | Mot de passe de cet utilisateur FTP |
| `MYVAULT_FTP_APP_DIR` | Chemin **absolu depuis la racine FTP** du répertoire de l'application (celui qui contient `myvault.env`, `dist/` et `server/`). Vérifier avec le client FTP : il peut être `/MyVault-comptes/myvault-app` si la racine FTP correspond à `/home/myvault`, ou un chemin différent selon la configuration de l'utilisateur FTP. |
| `MYVAULT_ALWAYS_API_TOKEN` | Token API alwaysdata créé dans **Profil** (nécessaire pour redémarrer le site Node.js) |

**Prérequis à vérifier** : compte alwaysdata `myvault`, site Node.js ID `1106271`, domaine `https://myvault.alwaysdata.net/` et chemin exact du site. Ces paramètres proviennent de la documentation MyVault du 17 novembre 2026 ; s'ils ont changé, mettre à jour le workflow avant le lancement.

L'accès FTP doit être chiffré (FTPS) ; le workflow vérifie le certificat TLS et ne publie pas les secrets. Ne jamais mettre `myvault.env` dans GitHub.

## Lancer la publication

1. Faire une sauvegarde appropriée de PostgreSQL dans alwaysdata (ou vérifier que la sauvegarde administrée est disponible) et prévoir un retour arrière.
2. Sur GitHub : **Actions → Publier MyVault sur alwaysdata (manuel) → Run workflow**.
3. Choisir la branche `main`, saisir la confirmation exacte `PUBLIER_MYVAULT`, puis lancer.
4. Vérifier le résultat du workflow. En cas d'échec, **ne pas tenter de redéployer aveuglément** ; regarder le journal de l'étape en erreur.

Le workflow exécute `npm ci` et `npm test`, se connecte en FTPS, contrôle la présence des fichiers existants, **sauvegarde le code actuel (sans `myvault.env`)** comme artefact GitHub pendant 7 jours, puis transfère `dist/` et les deux fichiers serveur modifiés (`server/collection.html`, `server/collection-validation.cjs`). Aucun fichier distant n'est supprimé et aucune migration SQL n'est appliquée.

Enfin, il appelle l'API alwaysdata pour redémarrer le site Node.js et vérifie la présence des nouveaux fichiers CSS v36.

> Les fichiers de production (notamment `myvault.env`, les comptes, les sessions, la base PostgreSQL) restent sur alwaysdata. Les changements sont contrôlés en CI, mais les parcours utilisateurs réels doivent encore être vérifiés après la publication.

## Retour arrière

En cas d'erreur, ne pas modifier la base à l'aveugle. Les anciennes pages et deux fichiers serveur sont présents dans l'artefact `myvault-code-before-deployment-<run_id>` du workflow GitHub (dans la limite de sa période de conservation). Restaurer le code depuis cet artefact ou déployer un commit précédent, puis redémarrer le site. La sauvegarde PostgreSQL est séparée.

Références officielles :
- https://help.alwaysdata.com/fr/docs/hebergement-web/acces-distant/ftp/
- https://help.alwaysdata.com/fr/docs/hebergement-web/sites/redemarrer-un-site/
- https://help.alwaysdata.com/fr/docs/developpement/api/utilisation/
