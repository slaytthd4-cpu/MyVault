# Combats entre amis

Des duels Pokémon entre amis de MyVault, au rythme des combats sur console portable. On choisit en secret, puis les actions se jouent l'une après l'autre. Les maquettes iPhone validées (menu Attaque / Sac / Fuite / Pokémon, choix des capacités, équipe, attente, abandon, fin du duel) servent de référence pour l'écran.

**Contenu.** Les règles (statistiques, types, formule de dégâts) sont des chiffres de quatrième génération, écrits à la main. Les images et les cris des Pokémon viennent de PokeAPI : ce sont des fichiers Nintendo, réservés à un usage privé entre amis, comme les logos animés des classeurs. Les musiques, les bruitages d'attaques et l'écran de combat de HeartGold/SoulSilver ne sont pas repris, ni aucune ROM ou émulateur : la musique et les bruitages viennent de bibliothèques libres (CC0).

## Décisions (validées par le propriétaire le 25 novembre 2026)

| Sujet         | Décision                                                                                                                                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pokémon       | Les 151 premiers, ajoutés par lots. Les six actuels servent à valider l'écran et le duel.                                                                                                                                 |
| Équipe        | 3 Pokémon, cachée à l'adversaire jusqu'à leur entrée en jeu.                                                                                                                                                              |
| Réglages      | Tout est fixé : niveau 50, IV et EV à 0, nature neutre, 4 capacités imposées par Pokémon.                                                                                                                                 |
| Images        | Sprites PokeAPI, de face et de dos.                                                                                                                                                                                       |
| Son           | Cris d'origine des Pokémon (PokeAPI), bruitages rétro et musique de combat en licence libre CC0 (OpenGameArt), activés par défaut, avec un bouton pour tout couper. Aucun son repris d'un jeu Pokémon en dehors des cris. |
| Qui joue      | Tous les amis MyVault : bouton « Défier » à côté de « Collection » dans « Mes amis », avec une notification pour l'invité. L'entraînement se trouve au même endroit.                                                      |
| Rythme        | En direct, les deux joueurs connectés en même temps.                                                                                                                                                                      |
| Joueur absent | Abandon automatique après un délai (2 minutes proposées), avec un compte à rebours visible.                                                                                                                               |
| Fuite         | Le bouton « Fuite » abandonne le combat, après confirmation.                                                                                                                                                              |
| Statistiques  | Aucune pour l'instant : pas de compteur de victoires, d'historique ni de badges de combat.                                                                                                                                |

## Feuille de route

| Étape                         | Ce qui change sur le site                                                                                                                        | État                                       |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| 1. Moteur de combat           | Rien de visible : règles et tests automatiques.                                                                                                  | Fait                                       |
| 2. Écran de combat            | Les maquettes à l'écran, avec les sprites et un entraînement contre l'ordinateur (6 Pokémon).                                                    | En ligne depuis le 25 novembre 2026        |
| 3. Cris, bruitages et musique | Cris d'origine (entrée en jeu, choix de l'équipe, K.O. plus grave), bruitages rétro CC0, musique de combat CC0 en boucle, bouton 🔊 / 🔇.        | Cris en ligne ; bruitages et musique prêts |
| 4. Duel entre amis            | Bouton ⚔️ « Défier », notification, choix secrets, compte à rebours, abandon, revanche, reprise après coupure réseau. Essai sur deux téléphones. | Fait, à essayer sur deux téléphones        |
| 5. Les 151                    | Liste des 4 capacités de chaque Pokémon, validée avant d'être codée. Ajout de la confusion et des effets nécessaires, par lots.                  | À faire                                    |

Idée pour plus tard : composer son équipe à partir des cartes de sa collection.

## L'écran (`/combat`)

Depuis la page Compte, la ligne **⚔️ Combats · Entraînement** ouvre `/combat`. La page est réservée aux comptes connectés (`server/app.cjs`, `server/combat.html`), sinon elle renvoie vers la connexion.

1. **Choix de l'équipe** : 3 Pokémon parmi les 6. Le premier choisi entre en jeu en premier. L'ordinateur tire 3 Pokémon différents au hasard.
2. **Combat**, fidèle aux maquettes :
   - en haut, la scène avec le décor de l'arène MyVault (`assets/duel/arena.webp`), le Pokémon adverse de face et le sien de dos ;
   - les jauges de PV : niveau, statut (PAR, BRÛ, PSN, SOM) et PV chiffrés pour son propre Pokémon ;
   - le message en dessous, puis les commandes ATTAQUE, SAC (indisponible), FUITE et POKÉMON.
3. **ATTAQUE** affiche les 4 capacités aux couleurs de leur type, avec leurs PP. **POKÉMON** affiche l'équipe avec ses PV. **FUITE** et **Quitter** demandent confirmation avant d'abandonner.
4. **Déroulé d'un tour** : chaque événement est joué l'un après l'autre. Le texte s'écrit lettre par lettre, le Pokémon s'élance, celui qui est touché clignote et la jauge descend progressivement. Un Pokémon K.O. disparaît. Un appui sur la scène ou sur le message accélère.
5. **Après un K.O.**, on choisit son remplaçant, sans retour possible. L'ordinateur choisit le sien.
6. **Fin du combat** : Revanche (même équipe, nouvel adversaire), Changer d'équipe ou Retour à MyVault.

Si le téléphone demande de réduire les animations, les mouvements sont coupés et les messages s'affichent d'un coup.

**Sprites** : sprites animés de PokeAPI (`assets/duel/sprites/<numéro>.gif`, de face, et `<numéro>-back.gif`, de dos), les mêmes que les logos des classeurs. Ils sont copiés dans MyVault, car la règle de sécurité du site n'autorise pas d'images venant d'ailleurs.

**Cris** (`dist/js/duel/sound.js`) : les cris d'origine de PokeAPI (série « legacy », celle des anciens jeux), convertis du format .ogg en MP3 (mono, 96 kbit/s, environ 10 Ko), car les iPhone lisent mal le .ogg. Ils sont rangés dans `assets/duel/cries/<numéro>.mp3`. Un cri se joue quand on choisit un Pokémon pour son équipe et quand un Pokémon entre en jeu. Au K.O., le cri est plus grave et plus lent (vitesse × 0,78), comme sur console. Le son est **activé par défaut**. Le bouton 🔊 / 🔇 de l'en-tête le coupe, et ce choix reste sur le téléphone (`localStorage`, clé `myvault-duel-son`, préférence d'appareil). L'iPhone ne joue aucun son avant le premier appui sur l'écran : le module « réveille » le son à ce moment-là. Sans réseau ou sans son, le combat continue normalement.

Pour ajouter un cri : `curl -o cri.ogg https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/legacy/<numéro>.ogg`, puis `ffmpeg -i cri.ogg -ac 1 -ar 44100 -b:a 96k dist/assets/duel/cries/<numéro>.mp3`.

**Bruitages** (`DuelSound.sfx(nom, options)`) : collection rétro de Juhani Junkala, « The Essential Retro Video Game Sound Effects Collection » (512 sons, licence CC0, OpenGameArt). 32 sons ont été choisis et convertis en MP3 (`assets/duel/sfx/<nom>.mp3`, environ 250 Ko en tout) :

- un son par type d'attaque, de `normal.mp3` à `steel.mp3`, joué quand le Pokémon s'élance (Lutte prend le son Normal) ;
- `hit`, `hit-strong` (super efficace), `hit-weak` (pas très efficace) et `crit` pour les impacts ; le moteur transmet `factor` et `crit` dans l'événement `damage` ;
- `stat-up`, `stat-down`, `status`, `protect`, `miss`, `fail`, `ball` (avant le cri), `faint` (avec le cri grave), `click` (boutons), `win` et `lose`.

La jauge de PV descend en silence. Les sons ont été choisis d'après leur nom, sans écoute préalable ; le propriétaire les a acceptés le 25 novembre 2026, et ils seront ajustés au besoin (la collection complète en compte 512). Pour changer un son, remplacer le fichier MP3 du même nom et augmenter son `?v=` dans `sound.js`.

**Niveaux** (réglés le 25 novembre 2026 à partir des fichiers d'origine) : les blancs du début et de la fin sont coupés, pour que chaque son parte pile au moment de l'action. Chaque son est réglé sur un niveau moyen cible, avec un limiteur à −1 dB contre la saturation :

| Sons                                                | Niveau moyen   |
| --------------------------------------------------- | -------------- |
| Attaques (17 types)                                 | −14 à −15,5 dB |
| Impact super efficace                               | −13,5 dB       |
| Impact normal                                       | −16,4 dB       |
| Impact pas très efficace                            | −20,6 dB       |
| Coup critique                                       | −15,5 dB       |
| Statistiques, statuts, Abri, raté, échec, Poké Ball | −15 à −17,5 dB |
| Clic des boutons                                    | −21,5 dB       |
| Cris                                                | environ −13 dB |
| Musique                                             | −24 dB         |

Les bruitages et les cris passent en plus par un volume général de 0,75. Pour changer un son, garder ces niveaux.

**Musique** : « Rin's Theme » en version boucle (licence CC0, OpenGameArt), dans `assets/duel/musique/combat.mp3` (MP3 mono 80 kbit/s, 2 min 10, 1,3 Mo, environ −24 dB). Elle est **jouée comme les bruitages, avec Web Audio**, en boucle sans blanc, avec un volume de 0,9, sans passer par le volume général. Elle est chargée avec les autres sons dès le début du combat. Elle démarre au lancement du combat : si le son dort encore, ce qui arrive sur iPhone avant un appui, elle part à son réveil. Elle tourne en boucle, s'arrête à la fin (où se joue le son de victoire ou de défaite), reprend avec le son au retour sur l'application et repart en rouvrant un duel en cours. Quatre autres musiques CC0 avaient été proposées (Battle Loop, RiderQuest Battle Theme, Jester Battle, Die Hard Battle) : il suffit de remplacer le fichier et d'augmenter son `?v=` dans `sound.js` pour en changer.

Pourquoi pas un lecteur audio classique : sur iPhone, Safari charge l'audio d'un lecteur par morceaux (en-tête `Range`). Le service worker essayait de mettre ces morceaux en cache, ce qui est impossible, et la musique restait muette alors que les bruitages, chargés d'un bloc, fonctionnaient. Le service worker laisse maintenant passer ces demandes par le réseau (`dist/sw.js`), et la musique n'utilise plus de lecteur.

**Son sur iPhone** (corrigé le 25 novembre 2026, après l'essai du propriétaire, qui n'entendait pas tous les sons ni la musique) :

- Après un écran verrouillé, un appel ou une notification, Safari met le son dans l'état « interrupted ». Chaque appui sur l'écran le réveille, quel que soit son état, et un retour sur l'application tente aussi de le réveiller.
- Avant de jouer un son, le module tente de réveiller le son pendant 250 ms au plus, puis abandonne pour ne pas bloquer le combat.
- `navigator.audioSession.type = "playback"` (iOS 17 et plus) : le bouton silencieux du téléphone ne coupe plus les bruitages. Le bouton 🔇 de l'écran sert à couper le son.

Le bouton 🔊 / 🔇 coupe tout : cris, bruitages et musique. Les sources et licences sont rappelées dans `assets/duel/LICENCES.md`.

**Police** : Pixelify Sans (Google Fonts). Elle dessine mal le « î », qui est donc écrit avec la police normale (classe `glyph`).

**Ordinateur** (`dist/js/duel/ai.js`) : il ne connaît que ce qu'un joueur voit. Trois fois sur quatre, il prend la capacité la plus utile (dégâts attendus, statut à poser, coup de grâce), sinon une autre capacité utile. Il ne change de Pokémon que si aucune de ses attaques ne fait effet. Après un K.O., il envoie le Pokémon le mieux placé face à l'adversaire.

## Duel entre amis (étape 4)

**Parcours**

1. Dans **Compte → Mes amis**, le bouton **⚔️** à côté d'un ami envoie un défi et ouvre `/combat?duel=<id>`. Un seul duel peut être ouvert à la fois entre deux joueurs : si un duel existe déjà, le bouton l'ouvre.
2. L'ami reçoit une **notification** (« Défi Pokémon ⚔️ », qui ouvre directement le duel). Dans MyVault, il voit :
   - une **fenêtre « Défi Pokémon »** : l'appli vérifie les défis toutes les 20 secondes quand elle est ouverte ;
   - la rubrique **Défis** en haut de Mes amis, avec Accepter / Refuser, les défis envoyés (Voir) et les duels en cours (Reprendre) ;
   - la pastille de l'onglet Compte, qui compte aussi les défis reçus.

   Sans réponse, l'invitation expire au bout de **5 minutes**. Celui qui défie peut l'annuler.

3. Chacun **choisit ses 3 Pokémon en secret**, avec 2 minutes pour le faire. L'adversaire ne découvre que le Pokémon en jeu.
4. **Combat en direct**, sur le même écran que l'entraînement :
   - après son choix, le joueur voit « Ton choix est enregistré · En attente… », comme sur la maquette ;
   - quand les deux ont choisi, les deux téléphones jouent la même séquence, chacun de son point de vue ;
   - un **compte à rebours** de 2 minutes par tour s'affiche dans l'en-tête et clignote en rouge à 20 secondes. Le joueur qui n'a pas choisi à temps perd. Si les deux sont absents, le duel se termine sans vainqueur.
5. **Fuite** ou **Quitter**, après confirmation, abandonne le duel. À la fin du duel, le bouton **Revanche** propose un nouveau duel à l'autre. Si l'autre l'a déjà proposée, le bouton devient « Revanche proposée : y aller ».
6. **Reprise** : en rouvrant la page (rechargement, téléphone déverrouillé, réseau revenu), le duel reprend dans son état actuel, sans rejouer les tours passés.

**Serveur, l'arbitre** (`server/duels.cjs`, routes `server/http/duel-routes.cjs`)

- `GET /api/duels` : duels ouverts du joueur.
- `POST /api/duels { friend }` : défier un ami accepté. 403 sinon, 30 défis par heure au plus.
- `GET /api/duels/:id` : vue du joueur.
- `POST /api/duels/:id { action }` : `accept`, `decline`, `cancel`, `team` (3 Pokémon différents), `choice` (`turn`, `round`, `choice`), `forfeit` ou `rematch`.
- Le serveur garde l'état complet dans la table `myvault.duels` : équipes, choix secrets, état du moteur et événements du dernier tour. Il fait avancer le combat avec le même moteur que l'entraînement (`dist/js/duel/engine.js`).
- Chaque lecture et chaque action se font dans une transaction qui verrouille la ligne (`FOR UPDATE`). Deux choix simultanés ne peuvent donc pas se marcher dessus. Les délais (5 minutes pour l'invitation, 2 minutes par étape) sont vérifiés à chaque passage.
- **Vue « retournée »** : chaque joueur reçoit une vue où il est toujours à la place 0. Il y voit son équipe complète, le seul Pokémon adverse en jeu (sans ses capacités ni ses réserves) et les événements du dernier tour, avec un numéro de tour (`round`) pour ne les jouer qu'une fois. Les choix en attente ne sont jamais envoyés.
- Un choix porte le numéro du tour : un choix en double ou en retard est refusé (409).
- Le téléphone lit la vue toutes les 1,5 seconde pendant le combat (3 secondes sinon), seulement quand la page est visible. La limite est de 7 200 lectures par heure et par compte.

**Base de données** (migration `012_duels.sql`, à appliquer **avant** de publier le code) :

- table `myvault.duels` (`challenger_id`, `opponent_id`, `status` parmi invited, teams, battle, over, declined, cancelled, expired, `revision`, `state` jsonb) ;
- un seul duel ouvert par paire de joueurs (index unique partiel) ;
- sécurité par ligne forcée : seuls les deux joueurs lisent et modifient leur duel, et l'insertion n'est permise qu'entre amis acceptés, ce qui est aussi vérifié en base ;
- lecture pour la sauvegarde (propriétaire) ;
- suppression avec le compte. Aucune donnée existante n'est modifiée.

**Téléphone** :

- `dist/js/core/duel-invites.js` : bouton ⚔️, rubrique Défis, fenêtre d'invitation, pastille ;
- `dist/js/duel/screen.js` : mode en ligne si l'adresse contient `?duel=` ;
- `core/push.js` et `screen.js` : une notification touchée alors que MyVault est ouvert ouvre le duel.

## Le moteur (`dist/js/duel/`)

- `data.js` contient la table des types, les six Pokémon et leurs capacités : nom français, type, catégorie, puissance, précision, PP, priorité et effets.
- `engine.js` contient les règles. Le même fichier sert sur le téléphone, pour l'entraînement, et sur le serveur, qui sera l'arbitre des duels entre amis.

Utilisation :

```js
let state = DuelEngine.createBattle([
  ["eevee", "pikachu"],
  ["squirtle", "gengar"],
]);
DuelEngine.availableActions(state, 0); // capacités (PP), changements possibles, Lutte
DuelEngine.validateChoice(state, 0, { type: "move", slot: 0 }); // null si c'est valable
const { state: next, events } = DuelEngine.resolveTurn(state, [
  { type: "move", slot: 0 },
  { type: "switch", to: 1 },
]);
events.map((e) => DuelEngine.describe(e, next, 0)); // « Évoli utilise Vive-Attaque ! »…
DuelEngine.forfeit(state, 0); // bouton Fuite : l'autre gagne
```

Le moteur ne modifie jamais l'état reçu. Le hasard passe par une fonction, ce qui permet aux tests d'imposer les tirages. Chaque événement porte l'état des deux Pokémon en jeu à cet instant, pour faire descendre la jauge au bon moment. `describe(événement, état, place)` écrit le texte du point de vue de chaque joueur : « En avant, Carapuce ! » pour l'un, « Le dresseur adverse envoie Carapuce ! » pour l'autre. Ses Pokémon sont suivis de « adverse ».

## Règles appliquées

- **Pokémon** : Bulbizarre, Salamèche, Carapuce, Pikachu, Évoli et Ectoplasma, au niveau 50, avec IV et EV à 0 et une nature neutre. Exemples : Évoli 115 PV, Pikachu 95 PV. Une équipe compte de 1 à 6 Pokémon.
- **Ordre d'un tour** : un changement de Pokémon passe en premier, puis viennent la priorité de la capacité (Abri +4, Vive-Attaque +1), puis la Vitesse (divisée par 4 si le Pokémon est paralysé), puis un tirage au sort. Un Pokémon K.O. avant d'agir perd son action.
- **Dégâts** : formule de quatrième génération arrondie à chaque étape. Elle tient compte de la brûlure (attaques physiques divisées par 2), du coup critique (×2, une chance sur 16, une sur 8 pour Tranch'Herbe), de la variation de 85 à 100 %, du bonus du même type (×1,5) et de la table des types.
- **Précision** : précision de la capacité, modifiée par la Précision et l'Esquive.
- **Coups critiques** : ils ignorent les baisses de l'attaquant et les hausses du défenseur.
- **Statistiques** : de −6 à +6. Toutes reviennent à zéro quand le Pokémon quitte le terrain.
- **Immunités** : une capacité de statut touche malgré le type, sauf Cage-Éclair. Mimi-Queue fonctionne donc sur Ectoplasma.
- **Capacités spéciales** : Draco-Rage inflige 40 PV, Ténèbres autant que le niveau (sans effet sur un Normal). Abri réussit à coup sûr la première fois, puis une fois sur deux, une sur quatre… s'il est relancé d'affilée. Il échoue si son lanceur agit en dernier.
- **Statuts** : la paralysie empêche d'agir une fois sur quatre. La brûlure et le poison font perdre 1/8 des PV en fin de tour. Le sommeil dure de 1 à 4 tours, et le Pokémon peut agir le tour de son réveil. La peur ne touche que si l'attaquant agit en premier. Un Feu ne peut pas être brûlé, un Poison ne peut pas être empoisonné, et Vampigraine est sans effet sur un Plante.
- **Talents** : Engrais, Brasier et Torrent multiplient par 1,5 la puissance du type quand il reste un tiers des PV ou moins. Statik paralyse une fois sur trois celui qui touche Pikachu au contact.
- **PP** : une capacité sans PP est refusée. Quand toutes sont à 0, le Pokémon utilise Lutte, qui n'a pas de type (elle touche donc les Spectre) et lui fait perdre 1/4 des dégâts infligés.
- **Après un K.O.** : le combat passe en phase « replace » et le dresseur choisit son remplaçant. Le combat se termine quand une équipe n'a plus de Pokémon. Si les deux tombent en même temps, c'est un match nul.
- **Fuite** : abandon immédiat, l'adversaire gagne.

**Pas encore prévu** : objets (le Sac reste indisponible), confusion, météo, attaques sur plusieurs tours et autres talents. Les ajouter demandera un test pour chaque nouvelle règle.

## Tests

`scripts/test-duel-engine.cjs` (lancé par `npm test`) vérifie les points suivants :

- les PV de la maquette et un calcul de dégâts exact, détaillé dans le test ;
- l'ordre des actions (Vive-Attaque passe avant Pikachu, plus rapide) et le changement avant l'attaque ;
- l'immunité d'Ectoplasma à Charge, Éclair super efficace sur Carapuce, Abri qui bloque Charge ;
- les PP et Lutte, la précision, le sommeil, la paralysie, la brûlure, le poison, Vampigraine, la peur, Statik et Torrent ;
- le remplacement après un K.O., la victoire, l'abandon et les textes ;
- un Pokémon K.O. perd son statut ;
- chaque Pokémon a son sprite de face, de dos et son cri ;
- l'ordinateur : Tonnerre contre Carapuce, Morsure plutôt que Charge contre Ectoplasma, Bulbizarre envoyé face à Carapuce ;
- 200 combats tirés au hasard contre l'ordinateur, qui doivent tous se terminer sans erreur, avec des choix toujours valables.

`scripts/test-duels.cjs` (55 contrôles, base comme chez alwaysdata) vérifie :

- l'invitation entre amis seulement, et un seul duel ouvert par paire ;
- les équipes secrètes et les vues retournées : réserves et capacités adverses cachées ;
- les choix secrets, le refus d'un choix en double ou en retard, et un duel complet jusqu'au K.O. avec le même vainqueur des deux côtés ;
- la revanche, l'abandon, le refus et l'annulation ;
- les délais, avec une horloge simulée ;
- la sécurité par ligne, la lecture du propriétaire et la suppression avec le compte.

`scripts/check-project.cjs` vérifie aussi la syntaxe des scripts et l'existence des fichiers chargés par `server/combat.html`. `scripts/test-auth.cjs` vérifie que `/combat` renvoie vers la connexion sans compte.
