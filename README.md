# MyVault — dépôt privé

Application de collection de cartes Pokémon (MyVault V2).

> **Import du projet à terminer.** Le dépôt GitHub a été initialisé, mais l'ensemble des fichiers de l'application n'a pas encore été envoyé. Ne pas le déployer tant que l'archive complète n'a pas été importée et testée.

## Source à importer

L'archive de travail est `MyVault-GitHub-ready.zip`, préparée à partir de `MyVault-v34.zip`. Elle contient le code du site, le serveur Node.js, le catalogue Pokémon, les migrations PostgreSQL, la documentation et les consignes `CLAUDE.md`.

### Import avec Claude Code

1. Télécharger l'archive `MyVault-GitHub-ready.zip` depuis la conversation ChatGPT.
2. Décompresser l'archive sur son PC.
3. Ouvrir le dépôt `https://github.com/slaytthd4-cpu/MyVault` avec Claude Code et demander d'importer **le contenu décompressé** à la racine du dépôt (pas le fichier ZIP).
4. Vérifier qu'aucun secret, `.env`, mot de passe, session ni export de comptes utilisateurs n'est ajouté.
5. Exécuter `npm ci` puis `npm test`, avant tout déploiement.

## Collaboration

- **Claude Code** : développement dans des branches `feature/<sujet>` et création de pull requests.
- **ChatGPT** : architecture, spécifications, revue du code, validation des changements.
- **main** : version validée. Pas de déploiement automatique en production.

Le catalogue et le schéma de base de données ne sont **pas** une copie des comptes et collections présents sur l'hébergement de production.
