# L'Aventure MyVault · fiche de cadrage

Cadrage validé par le propriétaire le 25 novembre 2026, à partir d'un questionnaire en 5 séries. Il remplace les pistes précédentes : écran « Espace Jeu » à 5 onglets, maquettes du 25 novembre (branche `maquettes/aventure`, gardées pour référence) et récompenses au choix.

Le moteur de combat, les 151 Pokémon, les sons et les duels décrits dans [COMBATS.md](COMBATS.md) sont réutilisés.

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
- Ses autres expressions (content, surpris, fier, inquiet, réfléchi) restent à créer à partir de ce même dessin.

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

1. **Données** : capacités apprises à chaque niveau, évolutions (niveau, pierre), courbes d'expérience, expérience donnée par chaque Pokémon, objets. Rien de visible.
2. **Sauvegarde, Professeur et starter** : nouvelle table des Pokémon du joueur et de ses objets (migration, avec l'accord du propriétaire), accueil du Professeur avec son portrait, choix du starter, équipe et boîte PC.
3. **Suite de combats** : dresseurs adaptés au niveau de l'équipe, boss, combats à 6 contre 6, expérience, niveaux, nouvelles capacités, évolutions, récompenses, défaite sans punition.
4. **Sac** : Potions en combat, pierres d'évolution.
5. **Pokédex**.
6. **Duels avec ses Pokémon de l'aventure**.
7. **Combat libre** rangé dans un coin.
