# Comptes MyVault — première livraison

## État

Inscription, connexion, déconnexion, consultation de la session, confirmation d'adresse et récupération du mot de passe sont implémentées. Les tests HTTP locaux utilisent deux comptes fictifs dans PostgreSQL via PGlite, avec un rôle limité et un service d'e-mail simulé. Aucun e-mail réel n'a été envoyé pendant les tests.

Le serveur de comptes est actif sur https://myvault.alwaysdata.net/ depuis le 17 novembre 2026. Le site alwaysdata `1106271` utilise Node.js 22 et HTTPS. L'inscription du premier compte et le chargement de sa collection ont été confirmés en production.

La migration `002_auth.sql` est appliquée (COMMIT confirmé). L'utilisateur `myvault_authapp` et les droits de `database/auth-grants.sql` sont vérifiés : gestion des comptes/sessions autorisée, lecture des collections et création de tables interdites. Après le nouveau transfert d'Evan, l'application se trouve dans `/home/myvault/MyVault-comptes/myvault-app`, avec `myvault.env` à sa racine, en permissions `600`.

Le premier essai avait échoué avec `28P01` (authentification PostgreSQL refusée). La configuration privée a été corrigée par Evan. Le formulaire local doit recopier exactement le mot de passe PostgreSQL défini chez alwaysdata. Les commandes temporaires de diagnostic ont été retirées.

L'accueil vérifie la session avant de servir l'application. Sans session valide, il redirige vers `/connexion`. L'inscription est disponible à `/inscription` et la déconnexion ramène à la page de connexion.

La migration `003_collection_sync.sql` est installée sur alwaysdata. Chaque compte charge sa collection en ligne. Les états complets (cartes et quantités, classeurs et réservations, souhaits) sont sauvegardés en une transaction, avec vérification de la révision. Ce format conserve celui de l'interface actuelle. Le modèle par exemplaire reste prévu pour une évolution ultérieure.

Les anciennes collections restent disponibles dans « Informations » sur le navigateur où elles ont été saisies. Elles peuvent être exportées, ou prévisualisées puis importées explicitement dans un compte qui n'a encore aucune sauvegarde en ligne. Les données invité et les données d'un autre compte ne sont pas importées.

### Sauvegarde historique du prototype (`myvault-v1`)

Le prototype, avant les comptes, enregistrait la collection dans `localStorage` sous la clé exacte `myvault-v1`. Une fois connecté, `CollectionStorage.load()` lit seulement la clé du compte (`myvault-v1:account:<uuid>`) : cette ancienne clé n'était donc plus visible.

Si elle existe, « Informations » propose désormais « Consulter l'ancienne sauvegarde du navigateur » :

- lecture seule de la clé exacte `myvault-v1` (`CollectionStorage.inspectLegacy()`), qui n'écrit, ne déplace et n'efface jamais rien ;
- le contenu n'est affiché qu'après ce clic, sous forme de récapitulatif chiffré (exemplaires, classeurs, listes et souhaits), sans nom de carte ;
- « Télécharger l'export JSON » enregistre le texte stocké tel quel, à l'octet près. Une sauvegarde illisible peut être téléchargée telle quelle en `.txt`, sans récapitulatif ;
- aucune fusion, aucun import ni aucune écriture dans la collection du compte. L'import de cette clé n'est pas proposé ; il fera l'objet d'une migration versionnée séparée.

Cette clé n'appartient à aucun compte : toute personne connectée sur ce navigateur peut la consulter après un clic. L'import existant (clé du compte, vers un compte sans sauvegarde en ligne, avec la validation serveur et le contrôle de révision) est inchangé.

`localStorage` est propre à un navigateur, à un profil de ce navigateur et à une origine (`https://myvault.alwaysdata.net` n'a pas accès aux données d'un autre domaine ou de l'ancien site). Le serveur et GitHub ne peuvent pas récupérer une sauvegarde restée dans un autre navigateur, un autre appareil ou un profil effacé : l'export doit être fait depuis le navigateur où la collection a été saisie, sur la même adresse de site.

## Serveur

- Node.js 22 ou 24 ; Express pour HTTP, `pg` pour PostgreSQL, Nodemailer pour SMTP.
- Mot de passe de 6 à 128 caractères, haché avec scrypt (N=32768, r=8, p=3), sel aléatoire par mot de passe. Deux calculs simultanés maximum pour borner la mémoire.
- Session aléatoire de 256 bits, seule son empreinte SHA-256 est conservée. L'option « Rester connecté sur cet appareil » renouvelle le cookie et la session à chaque vérification, avec une échéance glissante de 400 jours. Sinon le cookie est limité à la session du navigateur et le serveur expire la session après 24 heures sans activité ou sept jours au total. Dix sessions maximum par compte.
- Cookies `__Host-`, Secure, HttpOnly, SameSite=Lax, sans Domain. Aucun jeton d'authentification dans le stockage JavaScript.
- Jeton anti-CSRF signé, vérification de l'origine exacte et corps JSON obligatoire pour chaque mutation. Réponses privées non mises en cache.
- Limites de tentatives persistantes en PostgreSQL, par adresse et par IP selon l'action. Les clés stockées sont des HMAC ; les adresses et IP ne sont pas enregistrées en clair dans ces compteurs.
- Connexion PostgreSQL en TLS avec certificat vérifié. Le serveur refuse un rôle propriétaire, superutilisateur, BYPASSRLS, autorisé à créer des objets dans le schéma métier ou à lire la table métier `owned_copies`.
- E-mails : liens à usage unique, stockés par empreinte et limités à 30 minutes pour un reset, 24 heures pour la confirmation. Le token est transmis dans le fragment du lien, puis retiré de l'URL par l'interface. Un changement de mot de passe révoque toutes les sessions du compte.
- Nettoyage des sessions, tokens et compteurs expirés au démarrage, puis chaque heure dans le processus applicatif.

Le rôle PostgreSQL lit et écrit les champs nécessaires aux comptes et les tables d'authentification. La migration 3 lui accorde la lecture, l'insertion et la mise à jour des sauvegardes, avec isolation par compte imposée par PostgreSQL.

## Routes

| Méthode | Route                | Usage                                                           |
| ------- | -------------------- | --------------------------------------------------------------- |
| GET     | `/api/auth/session`  | Identité actuelle, token anti-CSRF et disponibilité des e-mails |
| POST    | `/api/auth/register` | Inscription et ouverture d'une nouvelle session                 |
| POST    | `/api/auth/login`    | Connexion et renouvellement de session                          |
| POST    | `/api/auth/logout`   | Révocation de la session courante                               |
| POST    | `/api/auth/forgot`   | Demande d'un lien de récupération, réponse générique            |
| POST    | `/api/auth/reset`    | Changement du mot de passe avec un lien valide                  |
| POST    | `/api/auth/resend`   | Renvoi de la confirmation pour le compte connecté               |
| POST    | `/api/auth/verify`   | Confirmation de l'adresse                                       |
| GET     | `/api/collection`    | Lecture de la collection du compte connecté                     |
| POST    | `/api/collection`    | Sauvegarde de la collection si la révision correspond           |

## Installation alwaysdata

1. Les migrations 1 à 3 sont déjà installées sur alwaysdata. Sur un nouvel environnement, appliquer les migrations 1 et 2 avec le propriétaire, créer le rôle et lui donner les droits de l'étape 2, puis appliquer la migration 3.
2. Créer l'utilisateur PostgreSQL `myvault_authapp`, avec un mot de passe propre à cet accès. Choisir **aucun droit** sur `myvault_v2` dans le panneau ; les droits précis seront appliqués ensuite par le propriétaire avec `database/auth-grants.sql`.
3. Ne pas revalider les permissions dans le panneau après ces GRANT : alwaysdata réinitialise les droits personnalisés lors de cette validation. En cas de changement nécessaire, réappliquer les droits précis et revérifier.
4. Décompresser le paquet de livraison. Ouvrir `CONFIGURER.html` sur le PC, renseigner le mot de passe du rôle dédié et télécharger `myvault.env`. Cette page n'effectue aucune requête réseau et génère le secret aléatoire localement. Le mot de passe encodé en base64 reste un secret : ce n'est pas un chiffrement.
5. Placer `myvault.env` à la racine de `myvault-app`, à côté de `server/` et `dist/`. Le transfert actuel contient le dossier extérieur `MyVault-comptes` : mettre à jour `/home/myvault/MyVault-comptes/myvault-app` avec FileZilla. Le paquet contient déjà les dépendances de production. Mettre le fichier privé en permissions `600`.
6. Configuration active du site alwaysdata : type **Node.js**, version **22**, répertoire de travail `MyVault-comptes/myvault-app`, commande `sh -c 'chmod 600 /home/myvault/MyVault-comptes/myvault-app/myvault.env && exec node --env-file=/home/myvault/MyVault-comptes/myvault-app/myvault.env /home/myvault/MyVault-comptes/myvault-app/server/start.cjs'`. Les variables IP/PORT sont fournies par alwaysdata. HTTPS obligatoire. Si le dossier est déplacé, adapter ensemble le répertoire et les deux chemins de la commande.
7. Après une publication, vérifier l'inscription, la connexion, la déconnexion et le chargement de la collection sur le site réel.

La configuration du panneau et les fichiers privés restent hors Git et hors `dist/`. Aucun mot de passe de l'hébergement n'est inclus dans le paquet.

## E-mails et limites de cette version

Sans SMTP configuré, l'inscription/connexion fonctionnent mais les comptes restent non vérifiés. Le profil le signale et la récupération par e-mail n'est pas proposée. Pour l'activer, compléter les variables SMTP du modèle `server/.env.example` avec une boîte autorisée et un expéditeur valide, puis tester la réception réelle avant l'ouverture à d'autres personnes.

Un échec de remise d'un e-mail ne révèle pas l'existence d'un compte dans le parcours de récupération ; un nouvel envoi reste possible. Cette version n'intègre pas encore de file d'attente d'e-mails, de MFA, de suppression de compte, de modification d'adresse ou de session d'administration. Un doublon à l'inscription retourne un conflit générique ; la réponse reste distinguable d'une inscription réussie, malgré les limites de fréquence.

Les collections du navigateur ne sont pas chiffrées sur le poste : la séparation par compte évite les mélanges dans l'interface, mais ne protège pas contre une personne ayant accès aux outils du navigateur ou au profil système.

## Validation

- `npm test` : contrôles de structure et d'authentification, dont les redirections sans session, le renouvellement d'une session mémorisée et sa révocation à la déconnexion.
- Récupération/confirmation testées avec transport simulé, aucun message envoyé.
- Connexion PostgreSQL réelle, démarrage du serveur et chargement de la collection en ligne vérifiés en production.
- SMTP non configuré ; aucune réception réelle d'e-mail vérifiée.
- Formulaires inspectés dans le navigateur sur ordinateur et dans un viewport de 390 px ; pas de débordement horizontal observé. L'ouverture/fermeture est vérifiée ; les soumissions sont testées via HTTP, sans saisir de vrais identifiants dans la prévisualisation.
- `npm audit --omit=dev --audit-level=high` : aucune vulnérabilité signalée lors de la livraison.

Références : [Node.js chez alwaysdata](https://help.alwaysdata.com/fr/docs/hebergement-web/langages/nodejs/configuration/), [permissions PostgreSQL alwaysdata](https://help.alwaysdata.com/fr/docs/hebergement-web/bases-de-donnees/postgresql/), [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).
