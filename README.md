# DexVault (projet MyVault V2)

Application de collection Pokémon pour téléphone et ordinateur, en ligne sur https://dexvault.fr.

**Nom :** le site s'appelle **DexVault** pour les utilisateurs (titres, e-mails, notifications, animation d'ouverture). Les noms techniques gardent `myvault` (schéma PostgreSQL, compte alwaysdata, `myvault.env`, secrets GitHub, clés du navigateur, fichiers du logo) : les renommer casserait le site ou effacerait les réglages des utilisateurs. Les pseudos commençant par `myvault` ou `dexvault` sont réservés.
Les comptes et la synchronisation des cartes, classeurs et souhaits fonctionnent chez alwaysdata. L'estimation des prix et la reconnaissance photo restent à développer.

## Développer

- Installer les outils : `npm ci` (Node.js 22 ou 24).
- Vérifier le projet : `npm test` (et `python3 deployment/test-publier.py` pour l'outil de publication).
- Formater le code : `npm run format`.
- Vérifier le format : `npm run format:check`.
- Prévisualisation avec comptes fictifs éphémères : `npm run dev`. Elle n'accède pas à alwaysdata et n'envoie aucun e-mail.

Le site ne nécessite ni compilation ni dépendance JavaScript externe pour son interface. Prettier et PGlite sont uniquement des outils de développement. Le dossier `dist/` contient actuellement les sources servies directement ; il ne doit pas être régénéré ou supprimé par un outil de build.

## Organisation

| Chemin                             | Responsabilité                                                                      |
| ---------------------------------- | ----------------------------------------------------------------------------------- |
| `dist/index.html`                  | Page dédiée à la connexion et à l'inscription                                       |
| `dist/presentation.html`           | Présentation publique, sur `/` pour les visiteurs sans compte                       |
| `server/collection.html`           | Application de collection accessible avec une session valide                        |
| `dist/css/`                        | Styles par écran, chargés dans l'ordre des balises `<link>` des pages               |
| `dist/js/core/`                    | Navigation, état partagé, comptes et synchronisation                                |
| `dist/js/catalog/`                 | Accueil, extensions, recherche, images et logos                                     |
| `dist/js/cards/`                   | Fiche, tuiles, chargement des détails et variantes                                  |
| `dist/js/collection/`              | Exemplaires possédés, statistiques, liste des classeurs/souhaits et cartes à ranger |
| `dist/js/binders/`                 | Modèle des emplacements, interface et sélection multiple                            |
| `dist/js/wishes/`                  | Ajout aux souhaits et consultation des listes                                       |
| `dist/js/app.js`                   | Démarrage, après le chargement de toutes les fonctions                              |
| `dist/data/catalog.json`           | Catalogue lu par l'application (fabriqué depuis `catalogue/`)                       |
| `server/app.cjs`                   | Assemblage Express et service des pages                                             |
| `server/http/`                     | Routes des comptes et collections, cookies et protection CSRF                       |
| `server/collection.cjs`            | Lecture et sauvegarde des collections par révision                                  |
| `server/collection-validation.cjs` | Validation des cartes, emplacements et souhaits                                     |
| `scripts/`                         | Tests et génération de l'import SQL                                                 |
| `catalogue/`                       | Sources et outils de fabrication du catalogue (non publiés)                         |
| `deployment/`                      | Publication sur alwaysdata et guide d'installation initiale                         |
| `database/`                        | Schéma PostgreSQL, import du catalogue et guide d'installation                      |
| `docs/`                            | Architecture, feuille de route et historique du catalogue                           |

Les [règles de collection](docs/REGLES-COLLECTION.md) définissent le fonctionnement cible de la V2.

La [structure PostgreSQL](database/README.md) et le catalogue sont installés chez alwaysdata dans `myvault_v2`. La migration 3 ajoute la sauvegarde en ligne par compte. Le dossier `database/` reste hors des fichiers publics. `npm run test:db` vérifie les contraintes et `npm run db:seed` régénère l'import du catalogue actuel.

Voir [l'architecture](docs/ARCHITECTURE.md), [la feuille de route](docs/ROADMAP.md), [l'appli Android](docs/APPLI-ANDROID.md), [les combats](docs/COMBATS.md), [l'aventure](docs/AVENTURE.md) et [le catalogue](catalogue/LISEZ-MOI.md).

Le [guide des comptes](docs/AUTHENTIFICATION.md) décrit le serveur, les tests, la configuration privée et les étapes d'activation. Le serveur Node.js sert uniquement `dist/` au public ; `server/`, `database/` et le fichier privé `myvault.env` restent hors des fichiers servis.

## Livraison

Exécuter les tests, vérifier le parcours PC/mobile, fusionner dans `main`, puis lancer la publication depuis GitHub Actions : voir [le guide de publication](docs/DEPLOIEMENT-ALWAYSDATA.md). Ne jamais stocker de secrets dans les fichiers servis.
