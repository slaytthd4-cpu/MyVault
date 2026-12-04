# Mode Communauté

Fiche de cadrage demandée par le propriétaire le 4 décembre 2026. Inspiration : les fonctions sociales des applis de collection (fil d'activité, profils, défis, messagerie, annonces), refaites à la façon DexVault, avec son identité visuelle.

**Règle du chantier :** tout est d'abord construit et essayé **hors ligne**, sur l'aperçu local (`npm run dev`, faux comptes éphémères, aucune donnée réelle). Rien n'est publié et aucune migration n'est appliquée sur la base d'alwaysdata sans l'accord du propriétaire. On avance **une brique à la fois**, dans l'ordre ci-dessous.

## Ce qui existe déjà (à conserver)

Profil (@pseudo, avatar, vitrine de 3 badges), amis (demandes, invitation par lien, blocage), notifications sur le téléphone, collection d'un ami en lecture seule (seulement s'il l'a ouverte), badges, duels entre amis (en développement). L'onglet Échanges a été retiré à la demande du propriétaire en novembre 2026.

## Principes communs

- **Confidentialité d'abord.** Le réglage « Qui peut voir ma collection ? » reste la référence : un joueur à la collection privée n'apparaît dans aucun fil, classement ni profil public. La valeur n'est montrée que s'il a coché « Montrer la valeur de ma collection ». Jamais d'e-mail, de prix d'achat, de notes ni de provenance.
- **Blocage = disparition.** Un joueur bloqué ne voit plus rien de toi et ne peut plus te contacter.
- **Sécurité par ligne** (comme les amis) : chaque table nouvelle est protégée dans PostgreSQL, pas seulement dans le code du site. Les lectures croisées passent par des fonctions dédiées qui vérifient l'amitié et la visibilité.
- **Tout est supprimé avec le compte.**
- **Identité DexVault** : thème clair blanc, bleu et rouge et thème sombre bleu nuit, variables `--ds-…`, vérifié sur téléphone.

## Les briques

| #   | Brique                                    | Ce qui change pour l'utilisateur                                                                                                                                                                                                                                   | Base de données                                             | État                          |
| --- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- | ----------------------------- |
| 1   | **Fil d'actu, réactions et « Coucou ! »** | Page « Communauté » ouverte depuis l'Accueil et Mon compte : nouveautés de ses amis (cartes ajoutées, belles prises, badges, extensions complétées), réactions 👏 🔥 😍, bouton 👋 « Coucou ! » avec notification. Ses propres nouveautés aussi, avec qui a réagi. | Migration 014 : `activities`, `activity_reactions`, `pokes` | **Prête en local**, à essayer |
| 2   | **Profils publics**                       | Nouveau choix « Tout le monde (lien public) » : page `dexvault.fr/@pseudo` visible sans compte (avatar, vitrine, chiffres clés, plus belles cartes, extensions), bouton « Rejoins-moi sur DexVault », aperçu soigné quand on partage le lien.                      | Migration 015 : fonction de lecture publique                | À faire                       |
| 3   | **Défis, XP et classement**               | Défis de la semaine (« Ajoute 10 cartes », « Range 20 cartes »…), points d'expérience et niveau de Dresseur, classement de la semaine entre amis (remis à zéro le lundi).                                                                                          | Migration 016 : `xp_events`, défis de la semaine            | À faire                       |
| 4   | **Messagerie entre amis**                 | Conversations privées entre amis acceptés, pastille de nouveaux messages, notification, signalement d'un message, blocage depuis la conversation.                                                                                                                  | Migration 017 : `conversations`, `messages`, `reports`      | À faire — décisions à prendre |
| 5   | **Place de marché**                       | Annonces « à vendre / à échanger » créées depuis ses doubles, recherche par carte, contact du vendeur par la messagerie. DexVault ne gère ni paiement ni envoi.                                                                                                    | Migration 018 : `listings`                                  | À faire — décisions à prendre |

Quand la messagerie arrivera (brique 4), la Communauté aura assez de contenu pour mériter son **onglet dans la barre du bas**. Le propriétaire choisira alors l'emplacement (modifier la barre du bas change un écran visible par tous).

## Décisions à prendre avant les briques 4 et 5

- **Âge** : DexVault ne demande pas l'âge. Une messagerie ouverte à des mineurs demande de la modération. Proposition : messagerie **seulement entre amis acceptés**, sans photo ni lien cliquable au début, avec signalement et blocage en un appui.
- **Signalements** : qui les lit, et comment (e-mail au propriétaire, page d'administration) ?
- **Place de marché** : l'onglet Échanges avait été retiré. Confirmer que des annonces (vente ou échange, sans paiement dans DexVault) sont bien voulues, entre amis seulement ou ouvertes à tous.
- **Textes légaux** : mettre à jour `dist/confidentialite.html` avant de publier les briques 2, 4 et 5 (profil public, messages, annonces).

## Brique 1 — Fil d'actu, réactions et « Coucou ! »

### Ce que l'on voit

- **Accueil** : un encart « Quoi de neuf chez tes amis ? » avec la dernière nouveauté et une pastille s'il y a du nouveau depuis la dernière visite. Un appui ouvre la page **Communauté**.
- **Mon compte** : un bouton « Communauté » au-dessus de « Mes amis ».
- **Page Communauté** :
  - en haut, la rangée de ses amis (avatars) : un appui sur 👋 leur fait coucou ;
  - un rappel si sa collection est privée (« Tes amis ne voient pas tes nouveautés » → réglage) et, sans amis, un bouton pour en ajouter ;
  - le fil, du plus récent au plus ancien, 30 nouveautés à la fois (« Voir plus ») :
    - **cartes ajoutées** : « Léo a ajouté 12 cartes », regroupées par jour, avec jusqu'à 6 vignettes (les cartes spéciales d'abord, avec une étincelle) ; un appui sur une vignette ouvre la fiche de la carte ;
    - **badge** : médaille et nom (« Badge or · Collectionneur », « Badge secret découvert : Vintage »), et **extension complétée** avec son logo ;
    - **coucou reçu** : « 👋 Léo te fait coucou ! » avec « Répondre 👋 » ;
  - sous chaque nouveauté, les réactions 👏 🔥 😍 (une par personne, un nouvel appui la retire) ; sur ses propres nouveautés, les prénoms de ceux qui ont réagi, et « Retirer de mon fil ».

### Ce qui est enregistré

- Une nouveauté est envoyée par l'appli **après** l'enregistrement réussi d'une modification de la collection : cartes ajoutées, nouveau niveau de badge, badge secret, extension complétée (100 %).
- Le serveur vérifie la forme de chaque nouveauté, que les cartes citées sont bien dans la collection enregistrée, et ignore les doublons (un même badge n'apparaît qu'une fois). Rien n'est enregistré si la collection est privée. Badges jamais partagés : Sociable ; Trésorier et Pépite seulement pour les amis qui voient la valeur.
- Coucou : au plus un par ami toutes les 12 heures, seulement entre amis acceptés.
- Le fil ne montre que ses amis acceptés dont la collection est ouverte, et ses propres nouveautés. Les nouveautés de plus de 90 jours ne sont plus montrées.

### Impacts

- Nouvelle migration 014 (trois tables, une fonction de lecture du fil). Aucune donnée existante modifiée.
- Nouvelles adresses `/api/community/…`. Aucune adresse existante modifiée.
- Nouveaux fichiers `dist/js/core/community.js` et `dist/css/communaute.css`. Petits ajouts dans l'Accueil, Mon compte, la navigation et la synchronisation de la collection.
- Tests : `scripts/test-community.cjs` (sécurité, confidentialité, réactions, coucou), ajouté à `npm test`.

### Pour publier (plus tard, avec l'accord du propriétaire)

1. Appliquer la migration 014 avec le propriétaire de `myvault_v2` (comme les migrations 008 à 013).
2. Publier le site.
3. Vérifier sur deux téléphones : un ajout de carte chez l'un apparaît chez l'autre, réaction, coucou et notification.
