# Audit et nettoyage du code — novembre 2026

Branche `refactor/nettoyage-complet-myvault`, partie de `main` au commit `cd4d7cf` (« Renommage visible : MyVault devient DexVault »). Rien n'a été publié sur alwaysdata et la base de production n'a pas été touchée.

**En bref :** le site télécharge 3,3 Mo de moins quand on parcourt la liste des séries (−17 %, mesuré). Le scanner n'oublie plus d'éteindre la caméra. La page de connexion ne risque plus d'afficher d'anciens styles. Environ 740 lignes de code mort ont été retirées. L'apparence et les fonctionnalités restent identiques : 63 écrans ont été comparés pixel par pixel.

## 1. État du projet avant intervention

- **Code globalement sain.** Le nettoyage du 19 novembre avait déjà retiré beaucoup d'éléments. Le code ne contenait aucun `console.log` de débogage, aucun `TODO` oublié ni aucun `debugger`. Les dépendances (express, nodemailer, pg ; outils : prettier, PGlite) sont toutes utilisées, et `npm audit` ne signale aucune vulnérabilité.
- **Tests.** `npm test` passait (29 contrôles), ainsi que les 5 tests Python de `deployment/`.
- **Taille.** `dist/` pesait 58,3 Mo (1 181 fichiers suivis dans Git). Le JavaScript de `dist/js/` comptait 23 165 lignes, le CSS de `dist/css/` 15 695 lignes.
- **Formatage.** `npm run format:check` échouait sur 55 fichiers.

## 2. Problèmes détectés, par importance

| #   | Importance | Problème                                                                                                                                                                                                                                                                                                                                                                    | Suite donnée                                                                        |
| --- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 1   | Haute      | **Scanner : la caméra restait allumée.** Il suffisait de fermer le scanner pendant le démarrage de la caméra, par exemple quand l'iPhone affiche encore la demande d'autorisation. Reproduit dans un navigateur : la caméra restait « live ».                                                                                                                               | Corrigé                                                                             |
| 2   | Haute      | **Page de connexion : anciens numéros `?v=`.** Elle demandait `palette.css?v=35`, `theme.css?v=36` et `comptes.css?v=99`, alors que l'appli en est à 101, 45 et 114. Ces fichiers sont gardés un an par le téléphone : un navigateur pouvait donc afficher la connexion avec d'anciens styles. Le service worker supprimait aussi l'une des deux versions à chaque passage. | Corrigé                                                                             |
| 3   | Haute      | **Logos d'extension trop lourds.** `SVP.png` et `MEP.png` pesaient 1,6 Mo chacun, dont 1,5 Mo de métadonnées d'édition invisibles (pour environ 100 Ko d'image).                                                                                                                                                                                                            | Corrigé                                                                             |
| 4   | Haute      | **`npm run format` abîmait des fichiers.** Il reformatait la bibliothèque du scanner (`dist/vendor/tesseract`, copiée telle quelle) et les thèmes générés. Résultat : `npm test` échouait ensuite.                                                                                                                                                                          | Corrigé                                                                             |
| 5   | Moyenne    | **Base de données : erreur masquée.** Quand une transaction échouait et que l'annulation échouait aussi (connexion coupée), l'erreur d'origine était perdue. La connexion abîmée retournait en plus dans le pool.                                                                                                                                                           | Corrigé                                                                             |
| 6   | Moyenne    | **Un test de sécurité jamais lancé.** `scripts/test-securite.cjs` (règle CSP, aucun code en ligne dans les pages) n'était lancé ni par `npm test` ni par la CI.                                                                                                                                                                                                             | Corrigé                                                                             |
| 7   | Moyenne    | **Fichiers JS et CSS envoyés sans compression.** Vérifié sur https://dexvault.fr : aucun `Content-Encoding`. Les 74 fichiers JS/CSS de l'appli pèsent 806 Ko, contre 241 Ko une fois compressés. Seuls les fichiers de données (catalogue…) sont compressés.                                                                                                                | **Non fait** : à valider (voir §10)                                                 |
| 8   | Moyenne    | **CSS mort.** 105 sélecteurs ne s'appliquaient à aucun élément (anciens écrans) et 2 variables CSS n'étaient jamais lues.                                                                                                                                                                                                                                                   | Corrigé                                                                             |
| 9   | Basse      | **JavaScript mort.** 4 fonctions n'étaient jamais appelées, et deux formateurs de prix faisaient exactement la même chose.                                                                                                                                                                                                                                                  | Corrigé                                                                             |
| 10  | Basse      | **Images orphelines.** 9 images de classeur n'étaient plus jamais affichées.                                                                                                                                                                                                                                                                                                | Corrigé                                                                             |
| 11  | Basse      | **Documentation inexacte.** Contenu de `dist/data/`, rôle de `style.css`, durée et nom de l'introduction.                                                                                                                                                                                                                                                                   | Corrigé                                                                             |
| 12  | Basse      | **Formatage hétérogène** sur 48 fichiers.                                                                                                                                                                                                                                                                                                                                   | Corrigé, sauf `server/collection.html`                                              |
| 13  | Basse      | **Superpositions de styles.** 92 sélecteurs sont redéfinis dans le même fichier et 50 dans plusieurs fichiers. C'est la méthode « Retouches » de `theme.css` : une règle plus loin corrige la précédente.                                                                                                                                                                   | Non fusionné : risque visuel (§10)                                                  |
| 14  | Basse      | **Générateurs introuvables.** `catalog/rarities.js` et `catalog/types.js` indiquent avoir été générés par `scripts/build-card-filters.py` et `scripts/build-filter-types.py`, qui n'existent plus dans le dépôt.                                                                                                                                                            | Signalé (§9)                                                                        |
| 15  | Info       | **Sprites de combat lourds.** Les sprites animés pèsent 10,4 Mo (GIF), mais ils ne sont chargés que dans les combats.                                                                                                                                                                                                                                                       | Non touché (outil de compression indisponible, réservé aux combats et à L'Aventure) |

**Sécurité, vérifiée sans anomalie :** toutes les routes `/api` qui touchent un compte exigent une session ; les écritures passent par la vérification d'origine et un jeton CSRF signé ; les cookies sont `__Host-`, `HttpOnly` et `SameSite` ; la CSP est stricte ; les mots de passe sont hachés avec scrypt, avec limite de débit ; la base utilise un rôle limité et la sécurité par ligne ; les requêtes ont un délai maximal de 10 s et la connexion TLS à PostgreSQL est vérifiée ; les erreurs sont journalisées sans données personnelles. Aucun écouteur d'événement n'est posé en double et aucune fuite mémoire n'a été trouvée : les écouteurs sur `window`/`document` sont posés une seule fois, et la visite guidée retire les siens.

## 3. Fichiers supprimés

| Fichier                                                                                                   | Justification                                                                                                                                                                                                                            |
| --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dist/assets/binder-{bulbasaur,charizard,darkrai,eevee,gengar,mewtwo,pikachu,squirtle}.webp` (8 fichiers) | Les 16 icônes Pokémon des classeurs utilisent les sprites animés `binder-anim-<id>.gif` (`binderIconSrc`, `collection/lists-view.js`). Tous ces Pokémon sont dans la liste animée : les anciennes images fixes ne sont jamais demandées. |
| `dist/assets/binder-cover.webp`                                                                           | Référencé nulle part (code, styles, pages, tests, documentation).                                                                                                                                                                        |

Ont été vérifiés et **gardés** :

- `dist/css/style.css` : aucune page ne le charge, mais la publication le relit pour vérifier la mise en ligne.
- Les 6 portraits du Professeur Kerlann et tous les sons et sprites de combat : réservés à L'Aventure ou construits dynamiquement (`cries/${dex}.mp3`…).
- Les icônes `binder-*-ball.webp`, toujours utilisées.

## 4. Fichiers modifiés

Neuf commits, un par catégorie, plus un pour la documentation :

1. `.prettierignore` (nouveau) : protège `dist/vendor/`, `dist/data/` et les thèmes générés.
2. `dist/assets/set-logos/*.png` (180 logos) et `dist/assets/myvault-512.png` : retrait des seuls blocs de texte (`tEXt`, `zTXt`, `iTXt`) et recompression maximale des données d'image. Les blocs de couleur sont gardés et chaque image a été comparée pixel par pixel avant d'être écrite. Les portraits de L'Aventure ne sont pas touchés.
3. Retrait des 9 images listées au §3.
4. JavaScript :
   - `collection/celebrate.js` (`addWithCelebration`), `collection/collection.js` (`savedCopyDetails`, `copyCurrency`), `core/friends.js` (`friendCount`) et `core/duel-invites.js` (`DuelInvites.withFriend`) : fonctions inutilisées retirées ;
   - `cards/detail.js`, `cards/gallery.js` et `cards/grid.js` utilisent désormais le formateur commun `euros`.
5. CSS : retrait des sélecteurs morts dans `badges`, `base`, `catalogue`, `catalogue-details`, `classeurs`, `classeurs-actions`, `comptes`, `doubles`, `palette`, `theme`, `valeur` et `combat`. Les thèmes `clair-auto`/`sombre-auto` ont été régénérés. Les `?v=` sont alignés entre `dist/index.html` et `server/collection.html`.
6. `dist/js/scanner/scanner.js` : la caméra est rendue si le scanner a été fermé pendant son démarrage.
7. `server/database.cjs` : l'erreur d'origine est gardée et la connexion abîmée fermée si l'annulation échoue.
8. `package.json` (champ `scripts` seulement, les dépendances sont inchangées) et `scripts/test-transaction.cjs` (nouveau).
9. Formatage Prettier de 48 fichiers. Le comportement est identique, vérifié automatiquement (§7).
10. Documentation : `README.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md` et ce rapport.

Les `?v=` ont été augmentés dans `server/collection.html`, `server/combat.html`, `server/aventure.html` et `dist/index.html` pour chaque fichier dont le contenu change. Ils ne l'ont pas été pour le formatage seul : une ancienne copie donne exactement le même résultat.

## 5. Lignes ajoutées et supprimées

| Périmètre                                                 | Ajoutées | Supprimées |
| --------------------------------------------------------- | -------- | ---------- |
| Nettoyage, corrections et tests (commits 1 à 8)           | 120      | 741        |
| dont CSS mort (commit 5)                                  | 22       | 676        |
| dont JavaScript mort (commit 4)                           | 12       | 59         |
| Formatage seul (commit 9, sans effet sur le comportement) | 2 438    | 598        |

Le CSS passe de 15 695 à 15 452 lignes, après formatage. Le formatage ajoute des lignes parce que Prettier coupe les lignes trop longues.

## 6. Dépendances et espace disque

- **Dépendances supprimées : aucune.** Toutes sont utilisées et `npm audit` ne signale aucune vulnérabilité. `package.json` garde le même champ `dependencies`, comme l'exige `deployment/publier.py`.
- **`dist/` (fichiers publiés) :** 58 314 537 → 54 881 406 octets, soit **−3,43 Mo (−5,9 %)**.
- **Logos d'extension :** 18,25 Mo → 14,96 Mo (−3,25 Mo). Par exemple, `SVP.png` passe de 1 648 618 à 118 040 octets et `MEP.png` de 1 621 230 à 91 195 octets.
- **CSS publié :** 345 876 → 333 772 octets (−12 Ko). Le JavaScript publié prend 0,8 Ko de plus (formatage), mais il contient 59 lignes de code de moins.
- **Fichiers suivis :** 1 181 → 1 174 (9 supprimés, 2 ajoutés).

## 7. Gains de performance réellement mesurés

Mesures faites avec Chromium (Playwright) sur l'aperçu local (`npm run dev`), cache vide, en comparant l'ancienne et la nouvelle version :

| Mesure                                                                                 | Avant              | Après              | Écart                           |
| -------------------------------------------------------------------------------------- | ------------------ | ------------------ | ------------------------------- |
| Téléchargé en ouvrant l'appli puis en parcourant toute la liste des séries (177 logos) | 20 043 Ko          | 16 709 Ko          | **−3 334 Ko (−17 %)**           |
| dont logos d'extension                                                                 | 18 588 Ko          | 15 265 Ko          | −3 323 Ko                       |
| CSS téléchargé à l'ouverture de l'appli                                                | 334 Ko             | 322 Ko             | −12 Ko                          |
| Temps jusqu'au catalogue prêt (local, 3 essais)                                        | 352 / 358 / 374 ms | 340 / 374 / 379 ms | **pas de différence mesurable** |

Les trois essais ont donné exactement les mêmes volumes. Le service worker était désactivé pour cette mesure, sans quoi les images servies par lui ne sont pas comptées. Le temps de chargement local varie de ±50 ms d'un essai à l'autre : aucun gain de vitesse n'est donc annoncé. Sur un téléphone en 4G, 3,3 Mo de moins devraient se sentir, mais **cela n'a pas été mesuré** sur un vrai téléphone.

## 8. Résultats des tests

| Vérification                                                                                                                                                                                                                 | Avant                                     | Après                                                       |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | ----------------------------------------------------------- |
| `npm test`                                                                                                                                                                                                                   | 29 contrôles réussis                      | 31 réussis (+ sécurité, + transactions)                     |
| Tests Python (`test-publier`, `test-sauvegarde`, `test-surveillance`, `test-configurer-notifications`, `test-changer-adresse`)                                                                                               | réussis                                   | réussis                                                     |
| `npm run format:check`                                                                                                                                                                                                       | 55 fichiers à reformater                  | 1 (`server/collection.html`, volontairement)                |
| Comportement du JavaScript reformaté                                                                                                                                                                                         | —                                         | arbre syntaxique identique (40 fichiers)                    |
| CSS reformaté                                                                                                                                                                                                                | —                                         | mêmes sélecteurs, propriétés et valeurs, dans le même ordre |
| Parcours navigateur (22 contrôles)                                                                                                                                                                                           | 21 / 22 (scanner : caméra restée allumée) | **22 / 22**                                                 |
| Captures comparées pixel par pixel (63 écrans : téléphone iPhone 13 et ordinateur 1280 px, clair et sombre, de la connexion à la fiche, aux classeurs, aux souhaits, aux statistiques, au compte, aux badges, aux réglages…) | référence                                 | aucune différence visible                                   |

Le parcours navigateur vérifie :

- l'inscription, la connexion sur un second appareil et la déconnexion ;
- la synchronisation (enregistrement, relecture, autre appareil) ;
- l'ajout d'une carte, le retrait d'un exemplaire, la création d'un classeur et l'ajout aux souhaits, retrouvés après rechargement ;
- la recherche approchante ;
- le scanner avec une caméra simulée : ouverture, fermeture, et fermeture pendant le démarrage ;
- le geste « glisser du bord gauche » ;
- le menu du bas sur téléphone ;
- les thèmes clair et sombre ;
- le service worker, le manifeste de la PWA et le mode hors ligne.

Les seules différences de captures relevées se retrouvent aussi entre deux exécutions de **l'ancienne** version : l'image du GIF animé de Pikachu, des écarts de 1 à 2 niveaux de couleur sur 255 dans les fonds flous, et le texte d'un champ actif sur l'inscription.

**Non testé :**

- vrais iPhone et Android : l'émulation utilise Chromium, pas Safari ;
- reconnaissance de vraies cartes devant une vraie caméra ;
- notifications sur un téléphone ;
- envoi d'e-mails ;
- serveur alwaysdata et base de production.

## 9. Risques résiduels

- **Fichiers servis en direct.** Les sélecteurs CSS retirés ont été recherchés dans tout le code, y compris les classes construites dynamiquement. Une classe qui viendrait uniquement des données (par exemple du catalogue) aurait échappé à la recherche ; aucune n'a été trouvée.
- **Logos remplacés.** Les logos ne portent pas de `?v=` : les téléphones les retéléchargent une fois (nouvelle empreinte du fichier), puis les gardent.
- **Générateurs perdus.** Les fichiers générés `catalog/rarities.js` et `catalog/types.js` ne peuvent plus être régénérés, car leurs outils ne sont plus dans le dépôt (problème 14). Une nouvelle rareté devra être ajoutée à la main ou le générateur réécrit.
- **Formatage de `server/collection.html`.** Il n'est pas reformaté, donc `format:check` signale encore ce fichier.
- **Ancienne appli en cache.** Une appli restée ouverte depuis très longtemps sur un appareil pourrait encore demander une des 9 images supprimées : l'icône du classeur serait alors absente jusqu'au rechargement.

## 10. Recommandations pour la suite

1. **Compression des fichiers JS/CSS par le serveur.** C'est le plus gros gain restant : environ 565 Ko de moins à la première ouverture (806 Ko → 241 Ko, calculé sur les fichiers actuels). Il faut l'étendre à toutes les pages, comme pour `catalog.json` (`server/http/catalogue.cjs`). Cela modifie la façon dont le serveur répond à chaque requête : à faire dans une branche dédiée, avec ton accord, et à tester après publication.
2. **Sprites animés des combats.** 10,4 Mo de GIF pourraient être recompressés (gifsicle) ou convertis en WebP animé, avec vérification image par image.
3. **Fusion des retouches de `theme.css`.** Rassembler progressivement les règles qui se corrigent l'une l'autre, écran par écran, avec la même comparaison de captures.
4. **Générateurs des raretés et des types.** Remettre leurs outils dans `catalogue/`, ou réécrire `rarities.js`/`types.js` comme données JSON documentées.
5. **Tests navigateur dans la CI.** Garder le parcours navigateur et la comparaison de captures utilisés pour cet audit et les ajouter à la CI, afin de détecter automatiquement un changement visuel involontaire.
6. **Sorties console de Tesseract.** La lecture de numéro écrit « Estimating resolution… » dans la console. C'est sans gravité, mais on peut la faire taire via les options du worker.
