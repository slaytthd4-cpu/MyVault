# Architecture — interface actuelle et base cible

## Découpage conservateur

Les fichiers sont séparés par responsabilité. L'écran de connexion charge ses scripts depuis `dist/index.html` et l'application les charge depuis `server/collection.html`. Ces scripts classiques partagent un état et se chargent dans un ordre explicite, sans étape de compilation.

`core/state.js` contient l'état de la collection et de la navigation. Les vues lisent cet état et appellent les fonctions des autres domaines. `app.js` lance le chargement du catalogue seulement après la déclaration de toutes les fonctions, y compris celles des classeurs. Les tests vérifient cet ordre réel.

Côté serveur, `server/app.cjs` assemble les routes et sert les pages. `server/http/session.cjs` gère les cookies et la protection des requêtes. Les routes délèguent au service des comptes ou au stockage de la collection. `server/collection-validation.cjs` contrôle la forme et la cohérence des données avant l'écriture. Il distingue les identifiants internes (exemplaire, classeur, liste : lettres, chiffres, `_` et `-`) des références du catalogue (`cardId` des exemplaires, cases, réservations et souhaits), qui acceptent aussi `.`, `!` et la seule séquence `%3F` pour les extensions comme `sv03.5` et les Zarbi `exu-!` / `exu-%3F`. Ce format reste fermé (pas d'espace, de `..`, de barre oblique, de guillemet ni de chevron) ; l'appartenance au catalogue n'est pas vérifiée, pour conserver les anciennes références et les fiches manuelles.

## Cartes à ranger

`collection/to-sort.js` affiche sous les classeurs les exemplaires possédés sans classeur (`binder` vide), groupés par extension du catalogue dans l'ordre de l'accueil. Les fiches manuelles et les cartes absentes du catalogue forment le groupe « Série inconnue ». Les réservations (cases de classeur) et les souhaits n'y figurent jamais. Le regroupement (`unsortedGroups`) ne modifie pas les données.

« Ranger » déplace **un** exemplaire existant vers la première case libre du classeur choisi avec `BinderModel.put` (`existing:<id>`) : une ligne `qty > 1` est scindée, sans créer d'exemplaire ; le total reste identique. Les cases occupées ou réservées sont sautées et une page est ajoutée si besoin. Les fiches manuelles ne peuvent pas être rangées depuis cet écran.

## Suppression de classeurs et de pages

Le menu ⋮ d'un classeur regroupe, séparées des actions courantes, « Supprimer la page N » et « Supprimer le classeur », toujours après une fenêtre de confirmation où « Annuler » est l'action principale (`binders/view.js`).

- `BinderModel.removeBinder` vide uniquement le champ `binder` des exemplaires du classeur : ils restent dans « Mes cartes », non rangés, sans suppression, fusion ni duplication. Les pages et réservations du classeur disparaissent ; les souhaits ne changent pas.
- `BinderModel.removePage` refuse une page qui contient une carte ou une réservation, et la dernière page d'un classeur. Une page vide est retirée et les pages suivantes avancent d'une page, dans le même ordre.
- `BinderModel.resize` garde le nombre de pages et n'en ajoute que si les cases utilisées ne tiennent plus : basculer 9 ↔ 12 n'accumule plus de pages vides. La séquence des cases (trous et réservations) est conservée ; seules les cases vides en fin de tableau sont retirées.

Chaque action passe par `CollectionSync.change` : contrôle de révision, retour à l'état précédent en cas d'échec et rechargement de la version en ligne en cas de conflit.

## Listes de souhaits

Dans une liste (`wishes/wishes.js`), chaque souhait a un bouton « Retirer », et la liste peut être renommée ou supprimée depuis une zone de suppression séparée. Chaque retrait ou suppression passe par une fenêtre de confirmation dont « Annuler » est l'action principale. `WishModel` ne modifie que `state.wishes` : jamais les cartes possédées ni les cases et réservations des classeurs. Un souhait est retiré par sa position, et doit correspondre au souhait affiché lors de la confirmation : même carte pour une référence du catalogue (un seul doublon retiré), même contenu complet (nom compris) pour une fiche manuelle. Si la liste a changé, le souhait est retrouvé ailleurs seulement s'il est unique ; plusieurs fiches manuelles identiques à une autre position provoquent un refus, jamais la suppression d'une autre fiche. Ce contrôle est fait avant l'envoi pour afficher la vraie raison d'un refus.

Si une liste a disparu (supprimée sur un autre appareil), l'action est refusée avec un message explicite : un ajout depuis cette liste n'est jamais déplacé vers « À trouver ». Seul l'ajout sans liste précisée (fiche carte) utilise « À trouver », comme avant. Les modifications passent par `CollectionSync.change` (révision, retour arrière, rechargement en cas de conflit).

## Stockage

`core/collection-sync.js` charge et enregistre la collection du compte via `/api/collection`. Chaque écriture compare la révision attendue à celle de PostgreSQL pour empêcher un appareil d'écraser une mise à jour plus récente.

La collection n'est jamais enregistrée dans le navigateur (`localStorage`) : l'ancien import des sauvegardes locales a été retiré une fois tous les comptes passés en ligne. `npm test` vérifie qu'aucun script n'y accède.

## Modèle actuel

- Le catalogue décrit une référence de carte avec un identifiant stable.
- Une entrée de collection possède son propre identifiant, une référence de carte, une variante, une quantité et éventuellement un classeur.
- Un emplacement référence un exemplaire enregistré ou réserve une carte manquante.
- Un souhait référence une carte sans augmenter la quantité possédée.

Le fonctionnement cible est défini dans [REGLES-COLLECTION.md](REGLES-COLLECTION.md). Le schéma PostgreSQL correspondant est disponible dans `database/`, avec son [guide et ses limites](../database/README.md). Il distingue chaque exemplaire physique, ses emplacements, les réservations et les souhaits. Des contraintes et une sécurité par ligne protègent les relations entre comptes.

Le schéma et le catalogue sont installés sur alwaysdata dans `myvault_v2`. La migration 2 ajoute les sessions, jetons et limites de comptes. La migration 3 stocke une collection par compte avec une révision et une protection par ligne. Cette sauvegarde conserve le format de l'interface actuelle. Les tests PGlite s'exécutent dans une base éphémère. Voir [AUTHENTIFICATION.md](AUTHENTIFICATION.md).

## Catalogue et fichiers

Les chemins `data/` et `assets/` restent relatifs au document HTML. `dist/data/` ne contient que `catalog.json`, le seul fichier lu par l'application ; les sources qui servent à le fabriquer sont dans `catalogue/`. `catalog/set-logos.js` associe chaque extension à un code Pokécardex dont le logo est `assets/set-logos/<CODE>.png`. `cards/details-data.js` centralise le chargement et le cache des données utilisées par les fiches et les classeurs. `dist/css/style.css` fixe l'ordre de chargement des styles communs. `connexion.css` complète ces styles sur les écrans de connexion et d'inscription.

## Discipline de modification

1. Définir un seul objectif et le comportement attendu.
2. Modifier le domaine concerné, sans ajouter de fonctions hors périmètre.
3. Lancer `npm test` et les vérifications visuelles adaptées.
4. Mettre à jour la feuille de route et documenter les limites.
5. Publier une version identifiable, avec possibilité de retour via Git.
