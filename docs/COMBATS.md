# Combats entre amis

Des duels Pokémon entre amis de MyVault, au rythme des combats sur console portable. On choisit en secret, puis les actions se jouent l'une après l'autre. Les maquettes iPhone validées (menu Attaque / Sac / Fuite / Pokémon, choix des capacités, équipe, attente, abandon, fin du duel) servent de référence pour l'écran.

**Contenu original.** Les règles (statistiques, types, formule de dégâts) sont des chiffres de quatrième génération, écrits à la main. Aucun fichier de jeu n'est repris : pas de musiques, bruitages, sprites, ROM ou émulateur. Les sons et le décor seront propres à MyVault.

## Feuille de route

| Étape               | Ce qui change sur le site                                                                                            | État    |
| ------------------- | -------------------------------------------------------------------------------------------------------------------- | ------- |
| 1. Moteur de combat | Rien de visible : règles et tests automatiques.                                                                      | Fait    |
| 2. Écran de combat  | Les maquettes à l'écran, avec un entraînement contre l'ordinateur.                                                   | À faire |
| 3. Sons             | Bruitages rétro originaux créés dans le navigateur, bouton pour couper le son.                                       | À faire |
| 4. Duel entre amis  | Invitation, attente du choix de l'autre, abandon, revanche, reprise après coupure réseau. Essai sur deux téléphones. | À faire |

Idée pour plus tard : composer son équipe à partir des cartes de sa collection.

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
- 200 combats tirés au hasard, qui doivent tous se terminer sans erreur.
