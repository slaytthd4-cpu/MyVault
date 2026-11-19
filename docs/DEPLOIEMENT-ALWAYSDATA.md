# Publication contrôlée de MyVault sur alwaysdata

Le workflow manuel [Publier MyVault sur alwaysdata](../.github/workflows/deploy-alwaysdata.yml) publie la V36 depuis `main`. Il utilise le site Node.js alwaysdata `1106271` et le dossier `/home/myvault/MyVault-comptes/myvault-app`.

## Accès GitHub Actions

Renseigner les quatre secrets dans **Settings → Secrets and variables → Actions** ou dans l’environnement `production`.

| Secret | Valeur |
| --- | --- |
| `MYVAULT_FTP_USER` | Identifiant SSH/SFTP alwaysdata autorisé sur le dossier MyVault. Le nom de secret `MYVAULT_FTP_USERNAME` est aussi pris en charge. |
| `MYVAULT_FTP_PASSWORD` | Mot de passe de cet utilisateur SSH/SFTP. La connexion par mot de passe se configure dans **Accès distant → SSH/SFTP** sur alwaysdata. |
| `MYVAULT_FTP_APP_DIR` | `/home/myvault/MyVault-comptes/myvault-app`. L’ancienne valeur `/MyVault-comptes/myvault-app` est aussi acceptée. |
| `MYVAULT_ALWAYS_API_TOKEN` | Jeton API alwaysdata autorisé à consulter et à redémarrer le site Node.js. |

Le workflow compare la clé ED25519 de `ssh-myvault.alwaysdata.net:22` à l’empreinte SHA-256 publiée dans l’administration alwaysdata avant d’envoyer le mot de passe. Après un changement de clé serveur, vérifier la nouvelle empreinte dans cette interface avant de mettre à jour le script de déploiement.

## Vérification et publication

1. Vérifier la disponibilité de la sauvegarde PostgreSQL administrée dans alwaysdata.
2. Dans **Actions → Publier MyVault sur alwaysdata (manuel) → Run workflow**, sélectionner `main` et l’opération `verifier`. Ce mode exécute les tests, vérifie l’API, l’identité SSH et le dossier, puis crée une sauvegarde du code déployable.
3. Après réussite, relancer le workflow avec l’opération `publier` et la confirmation `PUBLIER_MYVAULT`. Les contrôles et la sauvegarde sont répétés avant le moindre transfert vers le serveur.
4. Vérifier que le contrôle HTTPS de la page de connexion et des fichiers CSS V36 réussit après le redémarrage Node.js.

La sauvegarde du code est conservée sept jours dans l’artefact GitHub `myvault-code-before-deployment-<run_id>-<run_attempt>`. Le transfert couvre les fichiers publics suivis sous `dist/` et les deux fichiers serveur de la V36, `server/collection.html` et `server/collection-validation.cjs`. Le contrôle de version refuse de remplacer une page qui référence une version CSS supérieure à V36.

## Retour arrière

Si le transfert échoue pendant le remplacement des fichiers, le script essaie de rétablir les fichiers déjà remplacés. Pour une restauration manuelle, récupérer l’artefact du lancement concerné, restaurer le code en respectant ses chemins relatifs, puis redémarrer le site Node.js. Le manifeste indique les fichiers qui étaient absents avant la publication.

Le workflow limite son accès à `myvault.env` à un contrôle de présence. Les comptes, les sessions et les données PostgreSQL restent chez alwaysdata.

- [Accès SFTP](https://help.alwaysdata.com/fr/docs/hebergement-web/acces-distant/sftp/)
- [Sauvegardes alwaysdata](https://help.alwaysdata.com/fr/docs/hebergement-web/sauvegardes/)
- [Redémarrage d’un site par l’API](https://help.alwaysdata.com/fr/docs/developpement/api/)
