# L'Expédition

Page privée `/expedition` : le propriétaire joue à son jeu DS dans DexVault et ses badges lui rapportent des Flocons. Réservée aux comptes de `server/dev-access.cjs`, comme les combats. **Ne pas l'ouvrir aux autres joueurs.**

## Le jeu reste sur l'appareil

- Le joueur choisit son fichier `.nds` (ou un `.zip` qui le contient) à chaque ouverture. Il n'est ni envoyé au serveur, ni gardé dans GitHub.
- L'émulateur est EmulatorJS avec melonDS (`dist/vendor/emulatorjs`, licence GPL 3), sans jeu ni BIOS.
- La partie est enregistrée dans le navigateur de l'appareil. Effacer les données du site l'efface : garder une copie avec le menu de l'émulateur.

## Récompenses

| Action          | Flocons |
| --------------- | ------- |
| Nouveau badge   | +100    |
| Booster virtuel | −100    |
| Vrai booster    | −1 000  |

- Toutes les 10 secondes, `dist/js/expedition/save.js` lit la sauvegarde de Platine (copie la plus récente, contrôle vérifié). Seul le numéro des badges part vers `/api/expedition`.
- Le serveur (`server/expedition.cjs`, migration 020) paie chaque badge une seule fois.
- Les cartes d'un booster virtuel ne s'ajoutent pas à la collection.
- **À faire** : le boss (+200 et un booster virtuel). Avec les 8 badges seuls, on gagne 800 Flocons : le vrai booster attend le boss.

## Sécurité

La règle de sécurité du navigateur n'est assouplie (`blob:` et `unsafe-eval`, demandés par l'émulateur) que pour cette page.

## Avant de vendre le code

Retirer la page et `dist/vendor/emulatorjs`, ou respecter la licence GPL 3.

## Mise en ligne (accord du propriétaire à chaque étape)

1. Fusionner la pull request. 2. Appliquer la migration `020_expedition.sql`. 3. Publier.

Test : `scripts/test-expedition.cjs`.
