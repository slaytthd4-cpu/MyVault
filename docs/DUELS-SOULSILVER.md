# Duels MyVault · Feuille de route SoulSilver

**Premier combat à livrer.** Depuis son iPhone, un joueur invite l’autre dans MyVault. Chacun choisit deux Pokémon parmi les six que l’arène propose déjà. Ils jouent un combat simple jusqu’au dernier K.O., peuvent abandonner pendant un tour et peuvent demander une revanche. Le décor reste celui de MyVault. Le jeu DS sert de référence pour les règles et pour le rythme de chaque action.

## Point de départ avant la refonte

| Dans la version de départ | Conséquence pour la refonte |
| --- | --- |
| Six espèces, équipes de deux, portraits de face et de dos, entraînement et duel entre deux comptes autorisés. | On peut tester un match entier avec les personnages, les invitations et le terrain existants. |
| Chaque Pokémon commence avec 60 PV. Les dégâts sont fixes et quelques relations de types sont écrites à la main. Abri laisse passer une partie des dégâts. | Dans cette version, Charge touche même Ectoplasma. Les types, les statistiques et les effets doivent déterminer l’issue du coup. |
| Une action prend effet dès que le joueur actif la choisit. Le remplaçant entre automatiquement après un K.O. | L’ordre de choix, l’ordre d’exécution et le remplacement doivent être définis séparément. |
| Les huit bruitages d’attaque sont déjà associés à des actions. Le multijoueur transmet le dernier message et la dernière action. | Pour un tour à plusieurs événements, chaque téléphone doit recevoir toute la séquence et jouer le bon son au bon moment. |

[Équipes](../server/duel/roster.js) · [Règles actuelles](../server/duel/battle.js) · [Duel privé](../server/duel/match.cjs) · [Tests existants](../scripts/test-duel.cjs)

## 1. Fixer le déroulement d’un tour

- [x] Règle confirmée avec Evan le 24 novembre 2026. Chaque joueur choisit en secret. Une fois les deux choix reçus, le jeu départage les actions et les présente l’une après l’autre. Le second joueur a donc déjà choisi sa réponse quand la première attaque apparaît.
- [x] Vérifier le premier tour dans les tests automatiques. Les PV restent identiques après le premier choix. Quand le second choix arrive, Vive-Attaque d’Évoli passe avant Éclair de Pikachu même si Évoli est plus lent. Si Pikachu tombe K.O., son attaque est annulée.

## 2. Donner aux six Pokémon leurs règles de quatrième génération

- [ ] Préparer une équipe de test avec un niveau commun proposé de 50. Renseigner types simples ou doubles, six statistiques et jusqu’à quatre capacités apprises par chaque espèce dans SoulSilver. Fixer natures, IV et EV du jeu d’essai pour obtenir des PV et une Vitesse reproductibles.
- [ ] Renseigner pour chaque capacité sa catégorie physique, spéciale ou de statut, son type, sa puissance, sa précision, ses PP, sa priorité et son effet. Commencer avec les capacités nécessaires au premier duel.
- [ ] Implémenter dans le moteur commun la précision, les dégâts et les arrondis de quatrième génération, le bonus du même type, les résistances, immunités, coups critiques et la variation des dégâts. Prévoir un tirage contrôlable dans les tests.
- [ ] Vérifier trois cas concrets avant d’élargir la liste : Charge échoue contre Ectoplasma, Éclair est super efficace contre Carapuce et Abri réussi bloque Charge. Vérifier la dépense de PP et Lutte quand toutes les capacités sont épuisées.

## 3. Faire jouer un match complet par le même moteur

- [x] Résoudre les deux choix en un seul tour pour les six combattants actuels. Un changement volontaire passe avant une attaque ordinaire. La priorité, puis la Vitesse de base et un tirage en cas d’égalité départagent les capacités. Le Pokémon mis K.O. perd son action. Avec deux combattants par équipe, son unique remplaçant entre en fin de tour.
- [ ] Intégrer la Vitesse modifiée par les statistiques et les statuts, puis les effets de fin de tour.
- [x] Consigner chaque action avec le message, les PV et les Pokémon en jeu à cet instant. Le serveur décide du résultat en duel privé. L’entraînement utilise la même résolution. La lecture associe à chaque action son bruitage et son état de l’arène.
- [ ] Découper chaque attaque en annonce, animation, baisse progressive des PV et message d’effet.
- [ ] Faire choisir le remplaçant après un K.O. et distinguer ce choix d’un changement volontaire qui consomme l’action. Terminer le combat dès que l’équipe est épuisée. Tester les deux perspectives et la revanche.
- [ ] Valider la première rencontre de bout en bout en entraînement avant de brancher les deux téléphones.

## 4. Retrouver la lecture du combat sur DS

- [ ] En portrait, placer la scène en haut et les commandes à portée du pouce en bas. Garder le joueur de dos, l’adversaire de face, le décor MyVault et les jauges de PV. Afficher le niveau, les PV chiffrés du joueur et la jauge de l’adversaire.
- [ ] Depuis « Attaque », présenter les capacités avec type et PP. Depuis « Pokémon », montrer l’équipe et les remplaçants disponibles. Garder « Abandonner le combat » accessible pendant l’attente, avec confirmation.
- [ ] Jouer un événement à la fois : « Évoli utilise Vive-Attaque ! », mouvement du sprite et bruitage, baisse progressive de la jauge, puis message suivant. Un K.O. interrompt la riposte. Vérifier aussi le son coupé et l’affichage avec animations réduites.

## 5. Valider sur les deux comptes privés

- [x] Garder l’invitation intégrée et l’accès limité aux deux comptes. Masquer les choix en attente et refuser un second envoi pour le même tour. Les tests simulent une requête en double et une requête en retard.
- [x] Associer chaque action au numéro du tour et à sa position dans la séquence. Conserver la position de lecture dans l’onglet pour reprendre après un rechargement.
- [ ] Vérifier la reprise sur iPhone et Android après verrouillage de l’écran et perte réelle du réseau.
- [x] Versionner les règles des parties. Les duels déjà lancés finissent avec leurs règles et les revanches démarrent avec les choix secrets.
- [ ] Préparer et vérifier le retour à la version précédente avant la mise en ligne.
- [ ] Faire la recette sur deux téléphones : invitation acceptée depuis MyVault, tour normal, attaque prioritaire, immunité, K.O., remplacement, reprise après coupure, abandon pendant l’attente et revanche. Lancer aussi `npm test`.

## Après le premier combat validé

- [ ] Compléter les effets nécessaires aux six espèces : statuts, modifications de statistiques, talents et objets tenus, avec un match de référence pour chaque nouvelle interaction.
- [ ] Étendre progressivement aux équipes de six, à de nouvelles espèces et à leurs capacités. Tester les interactions plus complexes, notamment météo, attaques sur plusieurs tours et effets en fin de tour.

**Suivi.** Cocher une tâche mécanique quand son scénario passe en entraînement et en duel privé. Pour l’interface, la vérifier en portrait sur téléphone. Le premier jalon couvre le choix et l’ordre des actions. La recette sur deux téléphones physiques et les règles complètes de dégâts, de capacités et de statistiques restent à faire.

[Manuel Nintendo SoulSilver](https://csassets.nintendo.com/noaext/image/private/t_KA_PDF/DS_Pokemon_SoulSilver) · [Déroulement d’un combat](https://bulbapedia.bulbagarden.net/wiki/Pok%C3%A9mon_battle) · [Priorités en quatrième génération](https://www.smogon.com/resources/competitive/dp/move_priority)

## Entraînement sur la cartouche SoulSilver

Depuis l’arène privée, « SoulSilver sur DS » ouvre un combat contre le Rattata de Joey avec un Évoli niveau 5. La sélection d’un fichier .nds se fait dans le navigateur. Le joueur peut utiliser l’écran tactile inférieur, les boutons A et B, couper le son ou recommencer. L’accès à la page, au noyau et au correctif est réservé aux deux comptes pilotes via le même contrôle serveur que l’arène.

Le prototype utilise SoulSilver USA en anglais (128 Mio, SHA-1 `f8dc38ea20c17541a43b58c5e6d18c1732c7e582`). MyVault applique le correctif BPS en mémoire puis exécute la cartouche avec DeSmuME. Les invitations de « Duel à deux » utilisent toujours le moteur MyVault. Le noyau web embarqué a sa communication Wi-Fi DS désactivée. Un duel natif sur deux appareils demande une liaison entre deux consoles émulées.

### Reproduire le correctif

Avec les dépendances de compilation de pret/pokeheartgold et Floating IPS, utiliser une copie de travail dédiée. Les commandes suivantes supposent que les trois dépôts sont voisins et se lancent depuis MyVault.

```sh
git -C ../pokeheartgold checkout 8946577385ef0e3b1a29f2f56c03db20fd675cb0
make -C ../pokeheartgold soulsilver
cp ../pokeheartgold/build/soulsilver.us/pokesoulsilver.us.nds /tmp/myvault-original.nds
python3 scripts/soulsilver/preparer.py ../pokeheartgold
make -C ../pokeheartgold GAME_VERSION=SOULSILVER rom
../Flips/flips --create --bps --exact /tmp/myvault-original.nds ../pokeheartgold/build/soulsilver.us/pokesoulsilver.us.nds /tmp/myvault-duel.bps
```

Floating IPS a été utilisé à la révision `ff216a75df0987047a67d7923567dc4482ce07ac`. L’empreinte SHA-256 du résultat jouable est `4a4f70d76350ee342bdd1ed8c69408c3987ceb15ccb1014f04473174ba83aa59`. Le serveur distribue le correctif et le lecteur. Les ROM de compilation restent locales.

### Lecteur et licences

Le dossier privé `server/duel/ds/vendor` contient les fichiers du lecteur EmulatorJS 4.2.3 et du noyau DeSmuME 2.0.2 issus de la distribution 4.2.3. Le JavaScript du noyau accepte le refus optionnel du verrouillage de veille par le navigateur. Le WebAssembly est compressé en gzip pour le transfert. L’archive source de la distribution du noyau (`desmume-wasm.data`) porte le SHA-256 `a9fddaa4bd742e558dfe5095fa4eaf074493b591a7bc18c5f7c65d64b9fa7572`. Les licences accompagnent les fichiers du lecteur.

[Décompilation de SoulSilver](https://github.com/pret/pokeheartgold/tree/8946577385ef0e3b1a29f2f56c03db20fd675cb0) · [Floating IPS](https://github.com/Alcaro/Flips) · [Sources du lecteur EmulatorJS](https://github.com/EmulatorJS/EmulatorJS/tree/v4.2.3) · [Sources de DeSmuME](https://github.com/EmulatorJS/desmume) · [Construction des noyaux](https://github.com/EmulatorJS/build)
