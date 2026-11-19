# Installation PostgreSQL — 17 novembre 2026

## Installation réalisée

Base créée dans le compte alwaysdata `myvault`, avec la locale `fr_FR.UTF-8` :

| Élément                    | Valeur                              |
| -------------------------- | ----------------------------------- |
| Base                       | `myvault_v2`                        |
| Hôte                       | `postgresql-myvault.alwaysdata.net` |
| Port                       | `5432`                              |
| Version observée           | PostgreSQL 17.12                    |
| Utilisateur d'installation | `myvault`                           |
| Schéma applicatif          | `myvault`                           |

Les fichiers `database/migrations/001_initial.sql`, puis `database/seeds/002_catalog.sql` ont été importés via phpPgAdmin. Les deux imports ont terminé avec `COMMIT` et `SQL executed`. Les fichiers SQL n'ont pas été déposés dans le dossier public du site.

## Vérifications sur le serveur

Une requête en lecture seule, disponible dans [database/verify-installation.sql](../database/verify-installation.sql), a confirmé :

| Contrôle                                         | Résultat |
| ------------------------------------------------ | -------- |
| Version de migration                             | 1        |
| Tables du schéma                                 | 12       |
| Extensions du catalogue                          | 187      |
| Cartes du catalogue                              | 20 226   |
| Alias de carte                                   | 1        |
| Comptes de l'application                         | 0        |
| Tables avec sécurité par ligne activée et forcée | 6        |
| Utilisateur d'installation superutilisateur      | Non      |
| Utilisateur d'installation doté de `BYPASSRLS`   | Non      |

![Résultat des contrôles dans phpPgAdmin](evidence/database-installation-2026-11-17.jpg)

## Limites et suite

Ces vérifications attestent de l'installation et des nombres d'enregistrements. Les 40 contrôles automatiques de comportement ont été exécutés localement avec PGlite ; les tests de concurrence entre connexions et des parcours authentifiés restent à réaliser avec le futur serveur.

Le compte `myvault` reste réservé à l'installation et à la maintenance. Le rôle de connexion de l'application, distinct et avec des droits limités, doit encore être configuré et testé. Ne pas utiliser le propriétaire du schéma pour les requêtes du site.

L'API, les sessions, la récupération de mot de passe, les mutations de collection et la migration explicite du stockage local restent à développer. Le site existant et les collections conservées dans les navigateurs n'ont pas été modifiés pendant l'installation.

Aucune identité de test, collection personnelle ou clé d'accès n'a été ajoutée aux fichiers SQL ou au projet.
