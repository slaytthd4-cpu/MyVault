# Consignes pour les agents de code (Codex et autres) — DexVault / MyVault

Ce fichier reprend les règles de `CLAUDE.md` pour les agents qui lisent `AGENTS.md` (Codex notamment). Si tu modifies l'un des deux, mets l'autre à jour aussi.

Tu travailles sur MyVault V2, publié sous le nom **DexVault** (https://dexvault.fr) : un gestionnaire de collection de cartes Pokémon (Node.js + PostgreSQL chez alwaysdata).
Lis d'abord `README.md`, puis selon le sujet `docs/ARCHITECTURE.md`, `docs/REGLES-COLLECTION.md`, `docs/AUTHENTIFICATION.md`, `docs/ROADMAP.md` et `docs/DEPLOIEMENT-ALWAYSDATA.md`.

## Identité visuelle DexVault (à lire avant tout changement d'écran)

- Le site s'appelle **DexVault**. L'ancien look de MyVault (fond sombre turquoise, dégradé bleu-cyan-vert partout, logo Poké Ball) **n'est plus la référence** : ne le reproduis pas, même si tu le vois dans d'anciens fichiers ou commits.
- Thème par défaut : **clair**, blanc, bleu et rouge, inspiré du Pokémon Center (police Nunito, en-têtes illustrés, « tickets » bleus à encoches, barre du bas). Thème sombre : **bleu nuit**. Le dégradé cyan → vert ne reste qu'en petite touche dans le thème sombre. L'utilisateur choisit Clair, Sombre ou Automatique dans les Réglages.
- Tout nouveau style utilise les variables `--ds-…` en tête de `dist/css/theme.css` (couleurs, tailles, espacements, arrondis, ombres), jamais des couleurs écrites à la main. Vérifie le rendu dans les **deux** thèmes et sur téléphone.
- `dist/css/clair-auto.css` et `dist/css/sombre-auto.css` sont générés : ne les modifie pas à la main, relance `node scripts/themes.cjs` après tout changement de couleur.
- Logo : trois cartes en éventail avec une étincelle (pas de Poké Ball). Dans les textes visibles, écris « DexVault », jamais « MyVault ».
- Détails : section « Thèmes clair et sombre » de `docs/ARCHITECTURE.md`.
- Le skill de design **TasteSkill** (`taste-skill:design-taste-frontend`) est déclaré dans `.claude/settings.json` (Claude Code propose de l'installer à l'ouverture du projet). Il sert à auditer et peaufiner les écrans, surtout `dist/presentation.html` ; en cas de conflit, l'identité DexVault ci-dessus et ce fichier passent avant ses règles (pas de refonte « site vitrine », pas de photos de stock ni d'effets shader).

## Avec le propriétaire du projet

- Le propriétaire n'est pas développeur : explique en français simple, sans jargon, et dis concrètement ce qui change sur le site.
- Carte blanche tant que le site reste en ligne. Demande quand même avant une publication, une opération sur la base de production ou la suppression d'une fonctionnalité visible.

## Méthode

- GitHub est la source de vérité : travaille sur une branche `feature/<sujet>` et ouvre une pull request vers `main`.
- Une fonctionnalité à la fois. Avant une réécriture ou une migration, écris le plan et ses impacts.
- Respecte le design existant et les interactions mobiles.
- Le site s'appelle **DexVault** pour les utilisateurs, mais les noms techniques gardent `myvault` (schéma PostgreSQL, compte alwaysdata, `myvault.env`, secrets GitHub, clés du navigateur) : ne les renomme pas.
- `dist/` est le code source servi directement (pas de compilation) : ne le traite pas comme un dossier jetable.
- Après un changement de JS ou de CSS, augmente le `?v=` du fichier dans `server/collection.html` ou `dist/index.html` pour que les navigateurs prennent la nouvelle version.
- Lance `npm test` après chaque changement, et `python3 deployment/test-publier.py` (et `test-sauvegarde.py`) si tu touches à la publication ou à la sauvegarde. Dis ce qui n'a pas pu être testé.
- Mets à jour la documentation quand un fonctionnement change.

## Sécurité

- Ne commite **aucun secret, identifiant, jeton, cookie, fichier .env ou export d'utilisateurs**. `server/.env.example` ne contient que des exemples.
- Ne copie pas de données personnelles de production dans les tests ou dans GitHub.
- Ne désactive pas les contrôles de session, CSRF ou la validation des collections pour simplifier un test.
- Tu n'as pas besoin des accès alwaysdata pour développer : les tests utilisent une base PostgreSQL intégrée (PGlite) et `npm run dev` crée des comptes fictifs.

## Fonctionnalités

- Conserver les comptes, classeurs, cartes à ranger, collection, souhaits et le catalogue français.
- Évolutions prévues : scanner, prix et statistiques, amélioration des parcours. Vérifier le périmètre précis avant de coder.

## Commandes

```sh
npm ci
npm test
npm run dev
npm run format:check
python3 deployment/test-publier.py
python3 deployment/test-sauvegarde.py
```
