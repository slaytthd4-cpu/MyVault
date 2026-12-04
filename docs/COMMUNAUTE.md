# Mode Communauté

Fiche de cadrage demandée par le propriétaire le 4 décembre 2026. Inspiration : les fonctions sociales des applis de collection (fil d'activité, profils, défis, messagerie, annonces), refaites à la façon DexVault, avec son identité visuelle.

**Règle du chantier :** tout est d'abord construit et essayé **hors ligne**, sur l'aperçu local (`npm run dev`, faux comptes éphémères, aucune donnée réelle). Rien n'est publié et aucune migration n'est appliquée sur la base d'alwaysdata sans l'accord du propriétaire. On avance **une brique à la fois**, dans l'ordre ci-dessous.

## Ce qui existe déjà (à conserver)

Profil (@pseudo, avatar, vitrine de 3 badges), amis (demandes, invitation par lien, blocage), notifications sur le téléphone, collection d'un ami en lecture seule (seulement s'il l'a ouverte), badges, duels entre amis (en développement). L'onglet Échanges a été retiré à la demande du propriétaire en novembre 2026 ; il revient dans la Communauté (décision du 4 décembre, plus bas).

## Principes communs

- **Confidentialité d'abord.** Le réglage « Qui peut voir ma collection ? » reste la référence : un joueur à la collection privée n'apparaît dans aucun fil, classement ni profil public. La valeur n'est montrée que s'il a coché « Montrer la valeur de ma collection ». Jamais d'e-mail, de prix d'achat, de notes ni de provenance.
- **Blocage = disparition.** Un joueur bloqué ne voit plus rien de toi et ne peut plus te contacter.
- **Sécurité par ligne** (comme les amis) : chaque table nouvelle est protégée dans PostgreSQL, pas seulement dans le code du site. Les lectures croisées passent par des fonctions dédiées qui vérifient l'amitié et la visibilité.
- **Tout est supprimé avec le compte.**
- **Identité DexVault** : thème clair blanc, bleu et rouge et thème sombre bleu nuit, variables `--ds-…`, vérifié sur téléphone.

## Les briques

| #   | Brique                                    | Ce qui change pour l'utilisateur                                                                                                                                                                                                                                                    | Base de données                                             | État                          |
| --- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ----------------------------- |
| 1   | **Fil d'actu, réactions et « Coucou ! »** | Page « Communauté » (onglet de la barre du bas, et Mon compte en attendant) : nouveautés de ses amis (cartes ajoutées, belles prises, badges, extensions complétées), réactions 👏 🔥 😍, bouton 👋 « Coucou ! » avec notification. Ses propres nouveautés aussi, avec qui a réagi. | Migration 014 : `activities`, `activity_reactions`, `pokes` | **En ligne**, réservée au propriétaire |
| 2   | **Profils publics**                       | Nouveau choix « Tout le monde (lien public) » : page `dexvault.fr/@pseudo` visible sans compte (avatar, vitrine, chiffres clés, plus belles cartes, extensions), bouton « Rejoins-moi sur DexVault », aperçu soigné quand on partage le lien.                                       | Migration 015 : fonction de lecture publique                | À faire                       |
| 3   | **Défis, XP et classement**               | Défis de la semaine (« Ajoute 10 cartes », « Range 20 cartes »…), points d'expérience et niveau de Dresseur, classement de la semaine entre amis (remis à zéro le lundi).                                                                                                           | Migration 016 : `xp_events`, défis de la semaine            | À faire                       |
| 4   | **Messagerie entre amis**                 | Conversations privées entre amis acceptés, pastille de nouveaux messages, notification, signalement d'un message, blocage depuis la conversation.                                                                                                                                   | Migration 017 : `conversations`, `messages`, `reports`      | À faire — décisions à prendre |
| 5   | **Place de marché**                       | Annonces « à vendre / à échanger » créées depuis ses doubles, recherche par carte, contact du vendeur par la messagerie. DexVault ne gère ni paiement ni envoi.                                                                                                                     | Migration 018 : `listings`                                  | À faire — décisions à prendre |

## Décisions du 4 décembre 2026 (après les captures de PokéItem)

Le propriétaire a montré des captures de PokéItem comme modèle **dans les grandes lignes**, en gardant l'identité DexVault. Démo cliquable (faux joueurs, rien d'enregistré) : nouvelle barre du bas, Communauté à onglets, Quêtes, Marché.

| Sujet            | Décision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | État                 |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| **Fil**          | **Ouvert à tous** : onglets « Pour toi » (tous les joueurs), « Abonnements » (amis et joueurs suivis), « Amis » (les nouveautés automatiques de la brique 1). Posts libres avec texte et photos de cartes, réponses, « j'aime », partage, bouton « Suivre ».                                                                                                                                                                                                                                               | Décidé               |
| **Modération**   | **Validée.** Obligatoire avant d'ouvrir le fil public : ⋯ « Signaler » sur chaque post, échange, annonce et conversation, « Bloquer » en un appui, liste des joueurs bloqués dans Mon compte. Chaque signalement envoie un **e-mail au propriétaire**, et une **page d'administration** réservée au propriétaire permet de masquer un contenu ou de suspendre un compte en un appui.                                                                                                                       | Décidé               |
| **Échanges**     | **On les remet**, dans la Communauté : « Je cherche / Je propose » avec des cartes du catalogue, repère « Pour moi » (il a mes souhaits ou cherche mes doubles), « Proposer un échange » ouvre une conversation. DexVault ne gère ni envoi ni paiement.                                                                                                                                                                                                                                                    | Décidé               |
| **Vrai ou faux** | Un joueur montre une carte (recto, verso), la communauté vote Authentique / Contrefaçon pendant 48 h, résultats en pourcentages. Avis de joueurs, pas une expertise.                                                                                                                                                                                                                                                                                                                                       | Proposé dans la démo |
| **Quêtes et XP** | Quêtes quotidiennes, de collection, sociales et « une seule fois », XP, niveau de Dresseur, saisons avec une récompense cosmétique, classement des amis de la semaine. Rien ne s'achète. Remplace la brique 3.                                                                                                                                                                                                                                                                                             | Proposé dans la démo |
| **Marché**       | **Option A + B validée.** A : les joueurs publient leurs annonces (photo, prix, état) et peuvent coller leur lien Vinted, eBay ou Leboncoin ; sans lien, on écrit au vendeur. B : en plus, des annonces eBay automatiques par le programme officiel d'eBay (eBay Partner Network, commission possible). **Le propriétaire doit créer le compte partenaire eBay** (les clés ne vont jamais dans GitHub). Vinted n'a pas d'accès officiel : pas d'import automatique. DexVault ne gère ni paiement ni envoi. | Décidé               |
| **Barre du bas** | **Validée** : Accueil · Classeurs · Scanner · Communauté · Marché, avec un bouton rouge ➕ (ajouter une carte, publier, échanger, vrai ou faux, vendre). Mon compte passe sur l'avatar en haut à droite, avec 🔔 notifications et 💬 messages ; Souhaits se range dans Mon compte. **L'Accueil reste inchangé** (pas d'encart Communauté, Quêtes ni Marché).                                                                                                                                               | Décidé               |

## Questions encore ouvertes

- **Messagerie** : seulement entre amis, ou aussi avec un vendeur ou un échangeur depuis son annonce ?
- **Âge** : DexVault ne demande pas l'âge, alors que le fil public et la messagerie touchent des mineurs. Proposition : pas de lien cliquable ni de coordonnées dans les posts, photos de cartes seulement, signalement et blocage en un appui.
- **Textes légaux** : mettre à jour `dist/confidentialite.html` (et des règles de publication) avant de publier le fil public, les profils publics, les messages et les annonces.
- **Ordre de construction** des nouvelles briques (barre du bas, posts publics et modération, échanges, vrai ou faux, quêtes, marché, messagerie).

## Brique 1 — Fil d'actu, réactions et « Coucou ! »

### Ce que l'on voit

- **Accueil** : **inchangé** (décision du propriétaire). La Communauté aura son onglet dans la nouvelle barre du bas.
- **Barre du bas** : l'onglet **Communauté** ouvre la page, sur son onglet « Fil ».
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
- Nouveaux fichiers `dist/js/core/community.js` et `dist/css/communaute.css`. Petits ajouts dans Mon compte, la navigation et la synchronisation de la collection.
- Tests : `scripts/test-community.cjs` (sécurité, confidentialité, réactions, coucou), ajouté à `npm test`.

### Publication réservée au propriétaire

**En ligne depuis le 4 décembre 2026** (pull request #180, migration 014 appliquée, publication du commit `8c49960`, qui contenait aussi « Sécuriser les sauvegardes de collection » #179, avec l'accord du propriétaire).

Le propriétaire a demandé (4 décembre 2026) de **mettre en ligne en ne la montrant qu'à lui**. La nouvelle navigation, la Communauté et le Marché sont donc réservés aux comptes de test de `server/dev-access.cjs`, comme les combats : seul le pseudo SlayTthd (ou la liste `ACCES_DEVELOPPEMENT`) les voit ; le serveur refuse `/api/community` aux autres, qui gardent l'ancienne barre du bas et n'envoient aucune nouveauté. Ses nouveautés n'apparaissent que pour ses amis eux-mêmes autorisés : pour essayer le fil à deux, ajouter un second compte de test à `ACCES_DEVELOPPEMENT`.

### Pour publier (plus tard, avec l'accord du propriétaire)

1. Appliquer la migration 014 avec le propriétaire de `myvault_v2` (comme les migrations 008 à 013).
2. Publier le site.
3. Vérifier sur deux téléphones : un ajout de carte chez l'un apparaît chez l'autre, réaction, coucou et notification.
