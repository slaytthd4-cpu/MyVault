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

| #   | Brique                                    | Ce qui change pour l'utilisateur                                                                                                                                                                                                                                                    | Base de données                                                                        | État                                   |
| --- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------- |
| 1   | **Fil d'actu, réactions et « Coucou ! »** | Page « Communauté » (onglet de la barre du bas, et Mon compte en attendant) : nouveautés de ses amis (cartes ajoutées, belles prises, badges, extensions complétées), réactions 👏 🔥 😍, bouton 👋 « Coucou ! » avec notification. Ses propres nouveautés aussi, avec qui a réagi. | Migration 014 : `activities`, `activity_reactions`, `pokes`                            | **En ligne**, réservée au propriétaire |
| 2   | **Profils publics**                       | Nouveau choix « Tout le monde (lien public) » : page `dexvault.fr/@pseudo` visible sans compte (avatar, vitrine, chiffres clés, plus belles cartes, extensions), bouton « Rejoins-moi sur DexVault », aperçu soigné quand on partage le lien.                                       | Migration à venir : fonction de lecture publique                                       | À faire                                |
| 3   | **Défis, XP et classement**               | Défis de la semaine (« Ajoute 10 cartes », « Range 20 cartes »…), points d'expérience et niveau de Dresseur, classement de la semaine entre amis (remis à zéro le lundi).                                                                                                           | Migration à venir : `xp_events`, défis de la semaine                                   | À faire                                |
| 4   | **Messagerie**                            | Conversations privées avec **tout joueur** (réglage « Qui peut m'écrire ? »), demandes de message pour les inconnus, texte et cartes du catalogue, pastille de nouveaux messages, notification, signalement d'un message, blocage depuis la conversation. Détail plus bas.          | Migration 015 : `conversations`, `conversation_members`, `messages`, `message_reports` | **En ligne**, réservée au propriétaire |
| 5   | **Place de marché**                       | Annonces « à vendre / à échanger » créées depuis ses doubles, recherche par carte, contact du vendeur par la messagerie. DexVault ne gère ni paiement ni envoi.                                                                                                                     | Migration à venir : `listings`                                                         | À faire — décisions à prendre          |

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
| **Barre du bas** | **Validée** : Accueil · Classeurs · Scanner · Communauté · Marché, avec un bouton rouge ➕ (ajouter une carte, publier, échanger, vrai ou faux, vendre) — **retiré pour l'instant** (décembre 2026), à remettre plus tard. Mon compte passe sur l'avatar en haut à droite, avec 🔔 notifications et 💬 messages ; Souhaits se range dans Mon compte. **L'Accueil reste inchangé** (pas d'encart Communauté, Quêtes ni Marché).                                                                             | Décidé               |

## Décisions du 4 décembre 2026 (après-midi) : la Communauté façon réseau social

Le propriétaire veut faire de la Communauté un vrai lieu de découverte et d'échange entre collectionneurs. La démo cliquable (faux joueurs) a été complétée et validée (« ça me semble pas trop mal maintenant »).

| Sujet                              | Décision                                                                                                                                                                                                            |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Match automatique des échanges** | **Refusé.** Pas de repère « Pour moi » ni de message pré-rempli avec ses doubles. Le filtre devient « Tout · Mes amis · Mes échanges ». Le joueur choisit lui-même avec qui échanger.                               |
| **Nouveautés automatiques**        | Cartes ajoutées, badges et extensions complétées restent **dans l'onglet Amis seulement**, jamais dans le fil public « Pour toi ».                                                                                  |
| **Accueil**                        | Pas de bloc « Au Marché » sur l'Accueil.                                                                                                                                                                            |
| **Profils de collectionneur**      | Bio, **carte Graal** (« Je l'ai ! Lui écrire »), Pokémon préféré, vitrine, cartes, extensions, abonnés, abonnements, clubs, note d'échangeur et posts. Jamais la valeur, les prix d'achat ni une collection privée. |
| **Posts**                          | Carte taguée du catalogue (« + Souhaits »), posts d'ouverture de booster (meilleure prise mise en avant), sondages, hashtags cliquables.                                                                            |
| **Explorer**                       | Hashtags du moment, cartes tendance avec « Qui l'a en double ? » (seulement les joueurs qui montrent leurs doubles), belles prises du jour, « Collectionneurs comme toi » (d'après les profils publics), recherche. |
| **Clubs**                          | Clubs régionaux (sans adresse), par Pokémon, par époque, entraide ; défi de la semaine avec hashtag ; sondage de la semaine.                                                                                        |
| **Avis de confiance**              | Après un échange : étoiles et qualités (Fiable, Rapide, Bien emballé, Sympa), visibles sur le profil.                                                                                                               |

**Ordre de construction décidé** (une brique à la fois, réservée aux comptes de test jusqu'à l'ouverture) : 1. Modération ; 2. Profils publics ; 3. Posts et « Suivre » ; 4. Explorer, puis Clubs, puis avis de confiance.

## Questions encore ouvertes

- **Âge** : DexVault ne demande pas l'âge, alors que le fil public et la messagerie touchent des mineurs. Proposition : pas de lien cliquable ni de coordonnées dans les posts, photos de cartes seulement, signalement et blocage en un appui.
- **Textes légaux** : mettre à jour `dist/confidentialite.html` (et des règles de publication) avant de publier le fil public, les profils publics, les messages et les annonces.
- **Ordre de construction** : décidé le 4 décembre après-midi (voir plus haut). Restent à placer : échanges, vrai ou faux, quêtes, marché.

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

## Brique Messagerie

Demandée par le propriétaire le 4 décembre 2026. Ses trois choix :

1. **Tout le monde peut écrire à tout le monde**, pas seulement entre amis.
2. **Chaque joueur choisit « Qui peut m'écrire ? »** dans ses réglages : **Tout le monde** (par défaut ; le premier message d'un inconnu arrive dans « Demandes »), **Mes amis seulement**, ou **Personne**.
3. On envoie **du texte (avec emojis) et des cartes du catalogue** (vignette cliquable). **Pas de photo, pas de lien.**

### Ce que l'on voit

- Un bouton **💬** en haut à droite, à côté de l'avatar Mon compte (sur ordinateur : « Messages » dans le menu), avec une pastille rouge du nombre de conversations non lues.
- **Page Messages** : deux onglets, **Messages** (ses conversations, la plus récente en haut : avatar, nom, début du dernier message, heure, point bleu si non lu) et **Demandes** (premiers messages d'inconnus). **« Nouveau message »** : sur téléphone, un crayon bleu en bas à droite, uniquement sur cette page (demande du propriétaire) ; choisir un ami, ou écrire le @pseudo exact d'un joueur. Liste vide : « Aucune discussion commencée ».
- **Conversation** : bulles (les siennes à droite en bleu, celles de l'autre à gauche), heure, cartes en vignette (un appui ouvre la fiche). En bas : zone de texte, bouton **🃏** pour joindre une carte, bouton Envoyer. Menu **⋯** : **Signaler**, **Bloquer**, **Supprimer la conversation** (pour soi seulement).
- **Demande reçue** : « Léo veut t'écrire » avec le premier message, et **Accepter**, **Refuser** ou **Bloquer**. Tant qu'elle n'est pas acceptée, l'autre ne peut pas envoyer d'autre message (un seul message en attente).
- Depuis la liste de ses amis : un bouton **💬 Écrire**.
- **Réglages** (Mon compte → ⚙) : **« Qui peut m'écrire ? »**.
- Notification sur le téléphone : « 💬 Léo : Salut ! T'as la Dracaufeu ? », ou « Léo veut t'écrire » pour une demande. Elle ouvre la conversation.

### Règles

- Il faut avoir choisi son **pseudo** pour écrire ou recevoir des messages.
- Entre **amis**, la conversation est ouverte tout de suite (sauf si l'autre a choisi « Personne »). Avec un **inconnu**, le premier message est une **demande** (sauf s'il a choisi « Mes amis seulement » ou « Personne » : on ne peut pas lui écrire). La conversation s'ouvre quand il accepte ou répond.
- **Blocage** (dans un sens ou dans l'autre) : plus aucun message possible, et le joueur bloqué ne peut plus trouver celui qui l'a bloqué. La conversation disparaît chez celui qui bloque. On débloque dans Mon compte → Amis → joueurs bloqués (liste existante).
- Message : **1 000 caractères au plus**, et/ou **une carte du catalogue**. Les **liens** (adresses de sites) sont refusés, avec une explication. Le texte est toujours affiché tel quel (jamais transformé en lien).
- Limites contre le spam : 30 nouvelles conversations par heure, 300 messages par heure, 20 demandes en attente au plus.
- **Signaler un message** : le joueur choisit un motif (insulte ou harcèlement, arnaque, contenu choquant, spam, autre). Le signalement garde une copie du message signalé et, si le réglage `SIGNALEMENTS_EMAIL` est rempli dans `myvault.env`, il **envoie un e-mail au propriétaire** (motif, pseudos, message). Il propose aussi de bloquer. La page d'administration (masquer un message, suspendre un compte) viendra avec la brique « Modération ».
- **Supprimer une conversation** la retire de sa liste et efface son historique pour soi seulement ; l'autre garde le sien. Un nouveau message la fait réapparaître, vide.
- Tout est supprimé avec le compte. Le propriétaire peut tout lire pour la sauvegarde.

### Ce qui est enregistré (migration 015)

- `profiles.messages_from` : « Qui peut m'écrire ? » (`everyone`, `friends`, `nobody`).
- `conversations` : les deux joueurs, qui l'a commencée, sa date. Jamais modifiée.
- `conversation_members` : pour chaque joueur, ce qui ne regarde que lui (demande acceptée, dernier message lu, historique effacé jusqu'à). Chacun ne modifie que sa ligne.
- `messages` : expéditeur, texte, carte, date. Lisible seulement par les deux joueurs de la conversation ; l'envoi est vérifié dans PostgreSQL (blocage, réglage de l'autre, demande en attente).
- `message_reports` : signalements (motif, copie du message). Le joueur ne voit que les siens.

### Impacts

- Nouvelle migration 015 (quatre tables, une colonne de profil, des fonctions de lecture). Aucune donnée existante modifiée.
- Nouvelles adresses `/api/messages/…`, réservées comme la Communauté aux comptes de test (`server/dev-access.cjs`). Aucune adresse existante modifiée.
- Nouveaux fichiers `server/messages.cjs`, `server/http/messages-routes.cjs`, `dist/js/core/messages.js`, `dist/css/messages.css`, `scripts/test-messages.cjs` (92 vérifications). Petits ajouts : bouton 💬 de l'en-tête, Réglages, liste des amis, notifications, e-mail de signalement.
- **Avant d'ouvrir la messagerie à tout le monde** : mettre à jour `dist/confidentialite.html` (messages conservés, signalements), et remplir `SIGNALEMENTS_EMAIL`.
- **Pour l'essayer en ligne à deux**, les deux comptes doivent être autorisés (`ACCES_DEVELOPPEMENT`), puisque les autres joueurs n'ont pas encore accès aux messages.

**En ligne depuis le 4 décembre 2026**, réservée aux comptes de test : pull request #181, migration 015 appliquée, publication du commit `b00da0e`, avec l'accord du propriétaire.

### Pour publier (avec l'accord du propriétaire)

1. Fusionner la pull request, puis appliquer la migration 015 (comme la 014).
2. Facultatif : ajouter `SIGNALEMENTS_EMAIL=…` dans `myvault.env` pour recevoir les signalements par e-mail.
3. Publier le site, puis essayer à deux comptes autorisés (`ACCES_DEVELOPPEMENT`) : message, carte, demande, signalement, notification.

## Brique Modération

Demandée par le propriétaire le 4 décembre 2026 : obligatoire avant d'ouvrir le fil public, les profils publics, les posts et les annonces.

### Ce que l'on voit

- **Fil (onglet Amis)** : sur la nouveauté d'un autre joueur, un bouton **⋯** → **Signaler** (motif : insulte ou harcèlement, arnaque, contenu choquant, spam, autre ; case « Bloquer aussi » cochée) ou **Bloquer**. Le joueur signalé n'est pas prévenu.
- **Messages** : inchangé (le signalement existait déjà).
- **Joueurs bloqués** : liste existante dans Mon compte → Mes amis → « Joueurs bloqués », avec « Débloquer ».
- **Page Modération** (réservée aux modérateurs, c'est-à-dire le propriétaire) : Mon compte → 🛡️ **Modération**. Deux onglets :
  - **À traiter** : chaque signalement (message ou nouveauté), avec le motif, la copie du contenu, qui a signalé, l'auteur et combien de fois il a déjà été signalé. Trois boutons : **Masquer** (le contenu disparaît pour tout le monde), **Suspendre** (masque le contenu et suspend le compte, avec un motif), **Classer** (rien à faire).
  - **Comptes suspendus** : nom, motif, date, et **Lever la suspension**.
- **Compte suspendu** : le joueur peut toujours se connecter et voir sa collection, mais ne peut plus écrire de message, commencer une conversation, réagir, faire coucou, partager ses nouveautés ni demander quelqu'un en ami. Il voit « Ton compte est suspendu… ». Ses nouveautés disparaissent du fil des autres.
- **E-mail au propriétaire** à chaque signalement (comme pour les messages), si `SIGNALEMENTS_EMAIL` est rempli.

### Règles

- On ne signale que ce qu'on a le droit de voir, et jamais soi-même. Un seul signalement par joueur et par contenu.
- Seuls les modérateurs lisent les signalements des autres et décident. Un modérateur ne peut pas se suspendre lui-même.
- Tout est vérifié dans PostgreSQL (sécurité par ligne) : un compte suspendu est refusé par la base elle-même, pas seulement par le site.
- Masquer ne supprime rien : le contenu reste lisible par le propriétaire pour la sauvegarde. Tout est supprimé avec le compte.

### Ce qui est enregistré (migration 016)

- `moderators` : les comptes modérateurs. La migration y met le compte au pseudo **slaytthd** (le propriétaire), s'il existe.
- `content_reports` : signalements des nouveautés du fil (et plus tard des posts, profils et annonces), avec une copie du contenu et leur suite (à traiter, masqué, suspendu, classé).
- `message_reports` : trois colonnes en plus pour la suite donnée (`status`, `handled_by`, `handled_at`). Aucune ligne existante modifiée : les signalements déjà reçus sont « à traiter ».
- `hidden_content` : contenus masqués (message ou nouveauté).
- `suspensions` : comptes suspendus, avec le motif et le modérateur.
- Des règles « compte actif » (politiques restrictives) refusent à un compte suspendu d'écrire dans les messages, conversations, nouveautés, réactions, coucous et demandes d'ami.
- `community_feed()`, `activity_visible()` et `my_conversations()` sont remplacées à l'identique, avec en plus : sans contenu masqué ni nouveautés d'un compte suspendu.
- Nouvelles fonctions : `is_moderator()`, `is_suspended()`, `activity_for_report()`, `moderation_queue()`, `moderation_suspended()`.

### Impacts

- Nouvelle migration 016. Aucune donnée existante modifiée ou supprimée.
- Nouvelles adresses : `POST /api/community/report` (réservée aux comptes de test comme la Communauté), `/api/moderation/…` (réservées aux modérateurs, vérifié dans la base). `/api/auth/session` dit en plus si le compte est modérateur.
- Nouveaux fichiers `server/moderation.cjs`, `server/http/moderation-routes.cjs`, `dist/js/core/moderation.js`, `dist/css/moderation.css`, `scripts/test-moderation.cjs`. Petits ajouts : fil (⋯), Mon compte (entrée Modération), e-mail de signalement, message d'erreur « compte suspendu », messages masqués.

**En ligne depuis le 4 décembre 2026**, réservée aux comptes de test : pull request #184, migration 016 appliquée, publication du commit `aa6b4ae`, avec l'accord du propriétaire.

### Pour publier (avec l'accord du propriétaire)

1. Fusionner la pull request, puis appliquer la migration 016 avec le propriétaire de `myvault_v2` (comme les migrations 014 et 015). Vérifier : `SELECT count(*) FROM myvault.moderators;` doit valoir 1.
2. Publier le site.
3. Essayer avec deux comptes de test : signaler une nouveauté, la masquer depuis Modération, suspendre puis lever la suspension.

## Brique Profils publics

Demandée par le propriétaire le 4 décembre 2026, avec une capture de PokéItem comme modèle **dans les grandes lignes** (bannière, avatar, nom, abonnés, Suivre / Message / ⋯, tuiles de chiffres), refaite avec l'identité DexVault. Ses choix :

1. **Valeur** : affichée seulement si le joueur a coché « Montrer la valeur de ma collection ».
2. **Pas de liens** vers d'autres réseaux (Discord, Instagram…) : le bouton Message suffit, plus sûr pour les mineurs. Les adresses de sites sont refusées dans la bio.
3. **Lien public** `dexvault.fr/@pseudo` (visible sans compte) **seulement si le joueur l'active**.
4. **Suivre, abonnés et abonnements** construits maintenant, avec le profil.

### Ce que l'on voit

- **Page profil** : bannière (un des décors DexVault, jour et nuit), avatar, nom, @pseudo, « Membre depuis 2026 », abonnés et abonnements, boutons **Suivre** (ou « Abonné ✓ »), **Message** et **⋯** (Signaler, Bloquer). Sur son propre profil : **Modifier mon profil** et **Partager**.
- **Bio** (160 caractères, sans lien), **Pokémon préféré**, **carte Graal** (« Je l'ai ! Lui écrire »), **vitrine** de 4 cartes et vitrine de badges existante.
- **Tuiles** : Valeur (si le joueur l'accepte), Cartes, Extensions, Doublons, Souhaits. « Scellés » de la capture n'existe pas : DexVault ne compte pas les produits scellés. Si la collection est privée, les tuiles sont remplacées par « Collection privée ».
- **Voir sa collection** : si vous êtes amis et que sa collection est ouverte (page existante « Collection d'un ami »).
- **Accès** : depuis le fil (avatar ou nom). **Un seul profil** (demande du propriétaire, 4 décembre 2026) : pour les comptes de test, la carte de profil remplace la carte de Dresseur en haut de **Mon compte** (avatar → nom, pseudo et avatar ; « Modifier » → profil public ; ⚙ → Réglages ; puce de confidentialité de la collection), avec Mes souhaits, Mes badges, l'Aventure, les Combats, la Modération et Mes amis juste en dessous. Sur Mon compte, les chiffres viennent de l'appareil et la valeur estimée est toujours affichée (« visible par toi seul » si elle est cachée aux autres).
- **Réglage « Qui peut voir mon profil ? »** : **Mes amis** (par défaut, rien ne change pour les comptes existants), **Tous les joueurs DexVault**, **Tout le monde (lien public)**.
- **Page publique** `dexvault.fr/@pseudo` (si « Tout le monde ») : la même chose sans les boutons, avec « Rejoins-moi sur DexVault » et un aperçu soigné quand on partage le lien.

### Règles

- On ne voit jamais un profil si l'un des deux a bloqué l'autre, ni celui d'un compte suspendu.
- On ne peut suivre qu'un joueur dont on voit le profil, et il faut avoir un pseudo. 2 000 abonnements au plus. Un joueur peut retirer un abonné.
- Jamais l'e-mail, les prix d'achat, les notes ni la provenance ; les chiffres sont calculés par la base à partir de la collection enregistrée.
- Tout est supprimé avec le compte.

### Ce qui est enregistré (migration 017)

- `profiles` : `profile_visibility` (`friends` par défaut, `players`, `public`), `bio`, `favorite_pokemon`, `grail_card_id`, `showcase_cards` (4 au plus), `banner`.
- `follows` : qui suit qui. Chacun ne voit que les lignes qui le concernent ; un compte suspendu ne peut plus suivre.
- Fonctions : `profile_visible()`, `player_profile()`, `player_by_handle()`, `public_profile()` (seulement les profils « Tout le monde »), qui rendent les chiffres (cartes, doublons, extensions, souhaits, valeur si acceptée) sans jamais rendre la collection elle-même.

### Impacts

- Nouvelle migration 017. Aucune donnée existante modifiée : tous les profils restent « Mes amis ».
- Nouvelles adresses `/api/players/…`, réservées aux comptes de test pendant le développement, et page `/@pseudo` (seulement pour les profils publics des comptes de test pendant le développement).
- Nouveaux fichiers `server/players.cjs`, `server/http/players-routes.cjs`, `dist/js/core/player-profile.js`, `dist/css/profil.css`, `scripts/test-players.cjs`. Petits ajouts : fil (avatar cliquable), Mon compte.
- **Avant d'ouvrir à tous** : mettre à jour `dist/confidentialite.html` (profils publics, abonnements).
