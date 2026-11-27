# L'Aventure MyVault · fiche de cadrage

Cadrage validé par le propriétaire le 25 novembre 2026, à partir d'un questionnaire en 5 séries. Il remplace les pistes précédentes : écran « Espace Jeu » à 5 onglets, maquettes du 25 novembre (branche `maquettes/aventure`, gardées pour référence) et récompenses au choix.

Le moteur de combat, les 151 Pokémon, les sons et les duels décrits dans [COMBATS.md](COMBATS.md) sont réutilisés.

**Accès :** pendant le développement, L'Aventure est réservée au pseudo @SlayTthd ; les autres joueurs voient le bouton « (en développement) ». Voir [COMBATS.md, « Accès en développement »](COMBATS.md#accès-en-développement).

## Vision

- **Une aventure à faire progresser**, jouée surtout **seul**, aussi longtemps qu'on veut.
- **L'esprit d'un jeu Pokémon sur DS** : style rétro fidèle à l'écran de combat actuel (boîtes de texte crème, police pixel, arène, sprites animés).
- **Le son reste comme aujourd'hui** : musique de combat, bruitages et cris.

## Progression

- **Une suite de combats** contre des dresseurs de plus en plus forts. Il n'y a pas de carte à explorer.
- **Dresseurs boss** tous les 5 combats : ils sont plus forts et plus marquants, et servent de paliers.
- **Nouveaux Pokémon** obtenus en **récompense de victoire**.
- **Objets du Sac** (Potions, pierres d'évolution…) obtenus aussi **en récompense de victoire**. Il n'y a ni argent ni boutique.
- **Expérience** : formule et courbes de la 4ᵉ génération, avec **environ deux fois plus d'XP** que le vrai jeu. Il y a des niveaux, des capacités apprises par niveau (en oubliant une capacité s'il y en a déjà 4) et des évolutions qu'on peut annuler.
- **Défaite** : aucune punition ; l'équipe est soignée si plus aucun Pokémon n'est apte, et on retente le combat.
- **Objectifs** : **compléter le Pokédex** des 151 et suivre **une petite histoire**.

## Histoire

- Racontée par des **boîtes de dialogue avec portraits**.
- Un seul personnage : **le Professeur**. Il t'accueille, te confie ton starter (Bulbizarre, Salamèche ou Carapuce, niveau 5) et te guide au fil des combats.
- Il s'appelle le **Professeur Kerlann** : un explorateur barbu au bonnet rouge, en caban de marin à col de fourrure, avec une marinière et une boussole dans la poche. Le portrait est une illustration originale générée par le propriétaire avec ChatGPT, puis convertie en vrai pixel art : 96 × 96 pixels, palette de 24 couleurs, fond transparent, affiché sans lissage. Il est rangé dans `dist/assets/aventure/kerlann/neutre.png`.
- **Ses 6 expressions**, dans le même dossier : `neutre`, `content`, `surpris`, `fier`, `inquiet` et `reflechi` (`.png`). Elles ont été générées par le propriétaire avec ChatGPT à partir du même dessin, puis converties de la même façon, avec exactement les 24 couleurs du portrait neutre pour rester identiques d'une image à l'autre.

## Jeu

- **6 Pokémon en équipe** et une **boîte PC** pour les autres. Les combats de l'aventure se jouent **à 6 contre 6**.
- **Sac et objets** : utilisables en combat (le bouton SAC devient actif) et entre deux combats (pierres d'évolution).
- **Pokédex** : les Pokémon vus et obtenus, avec leur fiche.
- **Sauvegarde en ligne** sur le compte MyVault : la partie reprend sur n'importe quel appareil. C'est le serveur qui calcule l'expérience et les récompenses.

## Ce qu'on garde

- **Les duels entre amis**, joués avec **ses Pokémon de l'aventure** (équipe de 6, vrais niveaux, 6 contre 6).
- **L'entrée par Mon compte** : la ligne « L'Aventure MyVault ».
- **Le Combat libre** (les 151 au niveau 50 contre l'ordinateur), rangé dans un coin, accessible par un petit bouton.

## Décisions complémentaires (25 novembre 2026)

- **Évolutions par échange** (Kadabra, Machopeur, Gravalanch, Spectrum) : elles se font **par niveau**. Proposition : au niveau 36 pour les quatre, en Alakazam, Mackogneur, Grolem et Ectoplasma ; palier à ajuster à l'essai.
- **Soins** : les **Potions** sont gagnées en récompense de victoire et utilisables en combat ou entre deux combats. Quand le joueur **n'a plus aucun Pokémon apte à combattre**, toute l'équipe est **soignée gratuitement** (PV, statuts, PP), sans autre punition, et il peut retenter le combat.
- **Rythme** : **un dresseur boss tous les 5 combats**.

## Étapes prévues

1. **Données** ✅ : capacités apprises à chaque niveau, évolutions (niveau, pierre), courbes d'expérience, expérience donnée par chaque Pokémon, objets. Rien de visible. Détail plus bas.
2. **Sauvegarde, Professeur et starter** ✅ (à publier) : nouvelle table des Pokémon du joueur et de ses objets (migration, avec l'accord du propriétaire), accueil du Professeur avec son portrait, choix du starter, équipe et boîte PC.
3. **Suite de combats** : dresseurs adaptés au niveau de l'équipe, boss, combats à 6 contre 6, expérience, niveaux, nouvelles capacités, évolutions, récompenses, défaite sans punition.
4. **Sac** : Potions en combat, pierres d'évolution.
5. **Pokédex**.
6. **Duels avec ses Pokémon de l'aventure**.
7. **Combat libre** rangé dans un coin.

## Étape 1 · données et règles de progression

Les données viennent de PokeAPI, comme les combats (voir [COMBATS.md](COMBATS.md)). Les règles sont dans `dist/js/duel/progression.js`, partagé par le téléphone et le serveur, et testées par `scripts/test-progression.cjs`.

- **Un Pokémon de l'aventure** se sauvegarde ainsi : `{ species, level, exp, moves, hp, status, pp }`. Pas d'IV, d'EV ni de nature : les statistiques ne dépendent que de l'espèce et du niveau, comme dans les combats.
- **Nouveau Pokémon** (`createPokemon`) : en pleine forme, avec les 4 dernières capacités apprises jusqu'à son niveau. Le starter niveau 5 connaît donc 2 capacités (Salamèche : Griffe et Rugissement).
- **Expérience gagnée** (`expGain`) : formule de la 4ᵉ génération, expérience de base × niveau ÷ 7, × 1,5 contre un dresseur, partagée entre les participants, puis **× 2**. Un Rattata niveau 3 rapporte 64 points.
- **Niveaux** (`gainExp`) : les 6 courbes d'expérience du jeu, jusqu'au niveau 100. Chaque niveau gagné donne le gain de statistiques, et les PV montent d'autant que les PV max. Un Pokémon K.O. reste K.O.
- **Capacités** : apprises toutes seules s'il reste une place ; sinon le joueur choisit celle à oublier, ou renonce (`learnMove`).
- **Évolutions** : proposées après un niveau gagné, jamais faites d'office, pour pouvoir les annuler (`evolve`). Elles reviennent au niveau suivant si on les annule. Kadabra, Machopeur, Gravalanch et Spectrum évoluent au niveau 36. Après l'évolution, les PV perdus restent perdus, et les capacités que la nouvelle espèce apprend à ce niveau sont proposées.
- **Objets** (`useItem`) : Potion (+20 PV), Super Potion (+50), Hyper Potion (+200), Total Soin (statut), Rappel (relève un Pokémon K.O. avec la moitié de ses PV) et les 5 pierres (Feu, Eau, Foudre, Plante, Lune). Un objet sans effet est refusé et n'est pas consommé.
- **Soin gratuit** (`heal`) : PV, statut et PP au maximum, quand plus aucun Pokémon n'est apte.
- **Combat** : `toBattleEntry` passe un Pokémon blessé au moteur et `fromBattle` reprend ses PV, son statut et ses PP à la fin. Les autres effets du combat (statistiques modifiées, confusion, Morphing) disparaissent.
- **À régler à l'étape 3** : la force des dresseurs. Dans le test, une suite d'adversaires tirés au hasard au même niveau que l'équipe est trop difficile ; il faudra des équipes plus petites et un peu moins fortes au début.

## Étape 2 · sauvegarde, Professeur et starter

- **Entrée** : la ligne « 🧭 L'Aventure MyVault » de Mon compte ouvre `/aventure` (réservée aux comptes connectés). La ligne « Combats » reste à sa place pour l'instant.
- **Première visite** : le Professeur Kerlann se présente en 4 bulles (un appui sur la boîte crème fait avancer), avec ses expressions. Puis les trois starters sur l'arène : un appui fait entendre son cri et demande « Tu le choisis ? » (Oui / Non). Le Professeur offre ensuite **3 Potions** et explique l'équipe et le PC.
- **Accueil** : le Pokémon de tête sur l'arène, le petit portrait du Professeur, « Combat n° 1 », le bouton « Combattre · bientôt » (étape 3), les onglets **Équipe** et **Mon PC**, et une ligne Sac et Pokédex. Chaque Pokémon montre son niveau, ses PV et sa barre bleue d'expérience. Un appui ouvre sa fiche (capacités et PP) avec « Mettre en tête », « Envoyer au PC » ou « Mettre dans l'équipe ».
- **Sauvegarde** : table `myvault.adventures` (migration `013_adventures.sql`), une ligne par joueur avec la partie en JSON : `{ v, nextId, team, box, bag, dex: { seen, caught }, progress: { battle, wins } }`. Chaque Pokémon a un numéro (`id`) en plus des champs de l'étape 1. Seul le joueur lit et modifie sa ligne (sécurité par ligne) ; le propriétaire peut tout lire pour la sauvegarde ; la partie est supprimée avec le compte.
- **API** (`server/adventure.cjs`, `/api/aventure`) :
  - `GET` : la partie, avec les PV max et la part d'expérience calculés pour l'affichage, ou `{ started: false }` ;
  - `POST { action: "start", starter }` : une seule fois, Bulbizarre, Salamèche ou Carapuce au niveau 5 ;
  - `POST { action: "arrange", team, box, revision }` : ranger, en redonnant exactement les mêmes Pokémon (1 à 6 dans l'équipe). Le téléphone n'envoie que des numéros : il ne peut ni créer un Pokémon, ni changer un niveau, ni ajouter un objet. `revision` évite d'écraser une partie modifiée sur un autre appareil. Si toute l'équipe est K.O., elle est soignée gratuitement.
- **Tests** : `scripts/test-aventure.cjs` (41 contrôles, base comme chez alwaysdata) : starter, partie gardée et séparée entre comptes, rangements valables et tricheries refusées, version dépassée, soin gratuit, sécurité par ligne, lecture du propriétaire et suppression avec le compte. `scripts/test-auth.cjs` vérifie que `/aventure` renvoie vers la connexion sans compte.
- **Mise en ligne** : appliquer d'abord la migration 013 (workflow « migration-base », avec l'accord du propriétaire), puis publier le site. Dans l'autre ordre, la page s'ouvrirait mais afficherait une erreur à la place de la partie.
