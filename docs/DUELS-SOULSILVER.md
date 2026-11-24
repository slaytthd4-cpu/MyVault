# Duels MyVault · Feuille de route SoulSilver

**Premier combat à livrer.** Depuis son iPhone, un joueur invite l’autre dans MyVault. Chacun choisit deux Pokémon parmi les six que l’arène propose déjà. Ils jouent un combat simple jusqu’au dernier K.O., peuvent abandonner pendant un tour et peuvent demander une revanche. Le décor reste celui de MyVault. Le jeu DS sert de référence pour les règles et pour le rythme de chaque action.

## Point de départ

| Dans le code actuel | Conséquence pour la refonte |
| --- | --- |
| Six espèces, équipes de deux, portraits de face et de dos, entraînement et duel entre deux comptes autorisés. | On peut tester un match entier avec les personnages, les invitations et le terrain existants. |
| Chaque Pokémon commence avec 60 PV. Les dégâts sont fixes et quelques relations de types sont écrites à la main. Abri laisse passer une partie des dégâts. | Un coup de Charge peut actuellement toucher Ectoplasma. Les types, les statistiques et les effets doivent déterminer l’issue du coup. |
| Une action prend effet dès que le joueur actif la choisit. Le remplaçant entre automatiquement après un K.O. | L’ordre de choix, l’ordre d’exécution et le remplacement doivent être définis séparément. |
| Les huit bruitages d’attaque sont déjà associés à des actions. Le multijoueur transmet le dernier message et la dernière action. | Pour un tour à plusieurs événements, chaque téléphone doit recevoir toute la séquence et jouer le bon son au bon moment. |

[Équipes](../server/duel/roster.js) · [Règles actuelles](../server/duel/battle.js) · [Duel privé](../server/duel/match.cjs) · [Tests existants](../scripts/test-duel.cjs)

## 1. Fixer le déroulement d’un tour

- [ ] Confirmer la règle pour MyVault avant de changer le multijoueur. **Référence SoulSilver proposée** : les deux joueurs choisissent en secret. Une fois les choix reçus, le jeu départage les actions et les montre l’une après l’autre. **Variante déjà jouable dans MyVault** : le premier choisit et agit, puis le second choisit en connaissant le résultat. Cette décision change la stratégie, même si les animations se ressemblent.
- [ ] Écrire le premier test du mode retenu. Avec la règle DS, les PV restent identiques après le premier choix. Quand le second choix arrive, Vive-Attaque d’Évoli passe avant Éclair de Pikachu même si Évoli est plus lent. Si Pikachu tombe K.O., son attaque est annulée. Avec la variante actuelle, vérifier que Pikachu peut choisir après avoir vu le résultat de Vive-Attaque, s’il est encore en jeu.

## 2. Donner aux six Pokémon leurs règles de quatrième génération

- [ ] Préparer une équipe de test avec un niveau commun proposé de 50. Renseigner types simples ou doubles, six statistiques et jusqu’à quatre capacités apprises par chaque espèce dans SoulSilver. Fixer natures, IV et EV du jeu d’essai pour obtenir des PV et une Vitesse reproductibles.
- [ ] Renseigner pour chaque capacité sa catégorie physique, spéciale ou de statut, son type, sa puissance, sa précision, ses PP, sa priorité et son effet. Commencer avec les capacités nécessaires au premier duel.
- [ ] Implémenter dans le moteur commun la précision, les dégâts et les arrondis de quatrième génération, le bonus du même type, les résistances, immunités, coups critiques et la variation des dégâts. Prévoir un tirage contrôlable dans les tests.
- [ ] Vérifier trois cas concrets avant d’élargir la liste : Charge échoue contre Ectoplasma, Éclair est super efficace contre Carapuce et Abri réussi bloque Charge. Vérifier la dépense de PP et Lutte quand toutes les capacités sont épuisées.

## 3. Faire jouer un match complet par le même moteur

- [ ] Traiter les phases dans l’ordre retenu : choix, résolution, effets de fin de tour, éventuel remplacement et tour suivant. En règle DS, départager par priorité puis par Vitesse effective, avec tirage en cas d’égalité, et traiter un changement volontaire avant une attaque ordinaire.
- [ ] Consigner les événements dans l’ordre : attaque annoncée, réussite ou échec, variation de PV, effet, K.O., remplacement et résultat. Le serveur décide du résultat en duel privé. L’entraînement utilise la même résolution.
- [ ] Faire choisir le remplaçant après un K.O. et distinguer ce choix d’un changement volontaire qui consomme l’action. Terminer le combat dès que l’équipe est épuisée. Tester les deux perspectives et la revanche.
- [ ] Valider la première rencontre de bout en bout en entraînement avant de brancher les deux téléphones.

## 4. Retrouver la lecture du combat sur DS

- [ ] En portrait, placer la scène en haut et les commandes à portée du pouce en bas. Garder le joueur de dos, l’adversaire de face, le décor MyVault et les jauges de PV. Afficher le niveau, les PV chiffrés du joueur et la jauge de l’adversaire.
- [ ] Depuis « Attaque », présenter les capacités avec type et PP. Depuis « Pokémon », montrer l’équipe et les remplaçants disponibles. Garder « Abandonner le combat » accessible pendant l’attente, avec confirmation.
- [ ] Jouer un événement à la fois : « Évoli utilise Vive-Attaque ! », mouvement du sprite et bruitage, baisse progressive de la jauge, puis message suivant. Un K.O. interrompt la riposte. Vérifier aussi le son coupé et l’affichage avec animations réduites.

## 5. Valider sur les deux comptes privés

- [ ] Conserver l’invitation intégrée et l’accès limité aux deux comptes. En règle DS, masquer le choix adverse jusqu’à la résolution. Un double appui ou une requête renvoyée après une coupure doit compter une seule fois.
- [ ] Numéroter les événements. Après un passage en veille ou une reconnexion, reprendre à l’événement utile et afficher les mêmes PV, Pokémon actif et résultat sur les deux téléphones.
- [ ] Versionner les règles des parties. Laisser les duels déjà lancés finir avec leurs règles, puis démarrer les revanches avec la nouvelle version. Prévoir le retour à la version précédente avant la mise en ligne.
- [ ] Faire la recette sur deux téléphones : invitation acceptée depuis MyVault, tour normal, attaque prioritaire, immunité, K.O., remplacement, reprise après coupure, abandon pendant l’attente et revanche. Lancer aussi `npm test`.

## Après le premier combat validé

- [ ] Compléter les effets nécessaires aux six espèces : statuts, modifications de statistiques, talents et objets tenus, avec un match de référence pour chaque nouvelle interaction.
- [ ] Étendre progressivement aux équipes de six, à de nouvelles espèces et à leurs capacités. Tester les interactions plus complexes, notamment météo, attaques sur plusieurs tours et effets en fin de tour.

**Suivi.** Cocher une tâche mécanique quand son scénario passe en entraînement et en duel privé. Pour l’interface, la vérifier en portrait sur téléphone. Le premier jalon est un tour qu’on peut rejouer et comparer sur les deux écrans.

[Manuel Nintendo SoulSilver](https://csassets.nintendo.com/noaext/image/private/t_KA_PDF/DS_Pokemon_SoulSilver) · [Déroulement d’un combat](https://bulbapedia.bulbagarden.net/wiki/Pok%C3%A9mon_battle) · [Priorités en quatrième génération](https://www.smogon.com/resources/competitive/dp/move_priority)
