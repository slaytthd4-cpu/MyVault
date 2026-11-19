# Consignes Claude Code — MyVault

Tu travailles sur l'application MyVault V2, un gestionnaire de collection de cartes Pokémon.
Lis d'abord `README.md`, `docs/ARCHITECTURE.md`, `docs/REGLES-COLLECTION.md`, `docs/AUTHENTIFICATION.md` et `docs/ROADMAP.md`.

## Règles de collaboration avec ChatGPT
- GitHub est la source de vérité : fais des modifications sur une branche `feature/<sujet>` et propose une pull request, plutôt que modifier directement `main`.
- Travaille sur une fonctionnalité à la fois. Avant toute réécriture ou migration, rédige le plan et les impacts.
- Respecte le design existant et les interactions mobiles ; ne supprime aucune donnée ni fonctionnalité sans validation.
- Les fichiers de `dist/` sont actuellement le code source servi directement : **ne les considère pas comme des artefacts jetables**.
- Lance `npm test` après chaque changement de logique ; indique ce qui n'a pas pu être testé.
- Mets à jour les documents utiles quand un fonctionnement change.
- Ne modifie jamais la base de données de production ou l'hébergement sans validation explicite.

## Sécurité
- Ne commite **aucun secret, identifiant de connexion, jeton, cookie, fichier .env ou export d'utilisateurs**.
- `server/.env.example` contient uniquement des valeurs d'exemple ; les vraies valeurs restent hors de Git.
- Ne copie pas les données personnelles de production dans les tests ni dans GitHub.
- Ne désactive pas les contrôles de session, CSRF ou la validation des collections pour simplifier un test.

## Fonctionnalités
- Conserver la logique actuelle des comptes, classeurs, cartes à ranger, collection, souhaits et catalogue français.
- Le scanner, les statistiques de prix et l'amélioration des parcours utilisateur font partie des évolutions ; vérifier le périmètre précis avant de coder.

## Commandes
```sh
npm ci
npm test
npm run dev
```
