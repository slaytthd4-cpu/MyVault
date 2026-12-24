# L'Expédition

Page privée `/expedition` (Mon compte → L'Expédition) : le propriétaire joue à son jeu DS, non modifié, dans DexVault. Réservée aux comptes de `server/dev-access.cjs`, comme les combats. **Ne pas l'ouvrir aux autres joueurs.**

- Le joueur choisit son fichier `.nds` (ou un `.zip` qui le contient) à chaque ouverture. Il n'est ni envoyé au serveur, ni gardé dans GitHub.
- L'émulateur est EmulatorJS avec DeSmuME 2015 (`dist/vendor/emulatorjs`, licence GPL 3), sans jeu ni BIOS.
- Ne pas revenir au moteur melonDS d'EmulatorJS 4.2.3 : Platine y affiche « Erreur de communication » dès qu'une sauvegarde existe, et la partie ne peut pas être reprise.
- La première sauvegarde du jeu dure environ 30 secondes : attendre le message de fin, puis une dizaine de secondes, avant de fermer.
- La partie est enregistrée dans le navigateur de l'appareil, sous le code du jeu. Effacer les données du site l'efface : garder une copie avec le menu de l'émulateur.
- La règle de sécurité du navigateur n'est assouplie (`blob:` et `unsafe-eval`, demandés par l'émulateur) que pour cette page.
- Rien dans la base de données. **Pas de récompenses pour l'instant** : elles utiliseront les Éclats, la monnaie prévue par le propriétaire.

**Avant de vendre le code** : retirer la page et `dist/vendor/emulatorjs`, ou respecter la licence GPL 3.

Test : `scripts/test-expedition.cjs`.
