# Collaboration ChatGPT + Claude Code

## Objectif
Garder une source unique sur un dépôt **privé GitHub** pour faire évoluer MyVault sans perdre les fonctions existantes.

## Mode de travail
1. Décrire une seule tâche, avec comportement attendu et écrans concernés.
2. Claude Code travaille dans une branche `feature/<sujet>` et ouvre une pull request.
3. ChatGPT examine les changements, les risques fonctionnels, les tests et la cohérence UI.
4. La branche `main` est mise à jour seulement après revue.

## Première étape
- Déposer la version existante du projet telle quelle ; ne pas la reconstruire depuis zéro.
- Installer les dépendances (`npm ci`) puis lancer `npm test`.
- Comparer l'état du déploiement à cette archive avant toute mise en production.

## Données et limites
- Ce dépôt comprend le **catalogue Pokémon, ses fichiers JSON et son import SQL**, ainsi que le code de l'application, du serveur et les migrations de la base.
- Il ne contient **pas** les comptes utilisateurs, les collections personnelles hébergées en production, les mots de passe, ni une sauvegarde de PostgreSQL.
- Sauvegarder la base de données de production séparément, dans un endroit privé et sécurisé si nécessaire.

## Déploiement
Ne pas déployer automatiquement sur alwaysdata à chaque commit. Contrôler d'abord les modifications avec tests et revue.
