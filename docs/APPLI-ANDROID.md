# Appli Android DexVault — plan (à valider)

> Statut : **plan proposé le 27 novembre 2026, rien n'est encore codé.** Le compte développeur Google Play est en cours de validation d'identité.

## L'idée en une phrase

L'appli Android sera une **fenêtre plein écran sur https://dexvault.fr**, sans barre d'adresse : c'est le même site, emballé pour le Play Store. Google appelle ça une « Trusted Web Activity » (TWA) et fournit l'outil officiel pour la fabriquer (Bubblewrap).

DexVault est déjà prêt pour ça : il a son fichier d'installation (`dist/manifest.webmanifest`), son mode hors ligne (`dist/sw.js`), ses notifications et sa caméra. **Aucune réécriture.**

### Ce que ça donne

- Toutes les fonctionnalités du site marchent dans l'appli : comptes, classeurs, scanner (caméra), notifications, collection hors ligne.
- **Une mise à jour du site arrive aussitôt dans l'appli.** On ne repasse par le Play Store que pour changer l'icône, le nom ou la partie Android elle-même.
- Le site et l'iPhone ne changent pas (à part les nouvelles pages ci-dessous).
- Si l'appli est refusée ou retirée du Play Store, le site continue de tourner normalement.

### Pourquoi pas une « vraie » appli réécrite

Ce serait des mois de travail, deux versions à maintenir et un risque de différences avec le site. La TWA réutilise 100 % du code existant.

## Ce que Google exige avant d'accepter l'appli

Points vérifiés dans le projet :

1. **Suppression de compte — déjà en place dans l'appli.** Page « Compte » → « Supprimer mon compte » (mot de passe + case à cocher, `POST /api/auth/delete-account`, voir `docs/AUTHENTIFICATION.md`). Google demande en plus une **adresse web publique** qui explique comment supprimer son compte, lisible sans avoir l'appli : elle sera ajoutée avec la politique de confidentialité (étape 1).
2. **Politique de confidentialité — bloquant.** Une page publique est obligatoire (adresse donnée au Play Store). Elle n'existe pas encore.
3. **Propriété intellectuelle (Pokémon).** Google refuse les applis qui utilisent des marques ou des images sans autorisation. Une appli de suivi de collection reste tolérée en général, à condition de ne pas se présenter comme officielle. La mention « projet de fan, non affilié » existe déjà sur `dist/presentation.html`. Les **Combats** et l'**Aventure** (sprites et cris de Pokémon, règles du jeu vidéo) sont les plus exposés à un refus ou à un retrait plus tard.

## Étapes proposées (une à la fois, chacune dans sa propre pull request)

### Étape 1 — Politique de confidentialité et page « Supprimer son compte » (prête, texte à valider)

- `dist/confidentialite.html`, servie sur `/confidentialite` : données gardées (compte, profil, collection, amis, notifications, parties en test, compteurs de sécurité), cookies strictement nécessaires, services utilisés (alwaysdata, TCGdex, Pokécardex, Google Fonts, Cardmarket, services de notifications), durées, droits, âge (13 ans et plus).
- `dist/supprimer-compte.html`, servie sur `/supprimer-compte` : le bouton existant pas à pas, ce qui est effacé, et une demande par e-mail si on ne peut plus se connecter (traitée sous 30 jours, à la main).
- Liens : pied de la présentation, sous la page de connexion, et Réglages → Confidentialité.
- Contact : `contact@dexvault.fr` (adresse créée chez alwaysdata).
- Tests : `scripts/test-auth.cjs` (pages publiques sans compte) et `scripts/check-project.cjs` (fichiers des pages).
- **À valider par le propriétaire** : relecture du texte, et confirmation que les e-mails du site partent bien par alwaysdata (la page l'affirme).

### Étape 2 — Lien de confiance site ↔ appli (prête)

- `server/android.cjs` : nom de l'appli (`fr.dexvault.app`) et empreintes SHA-256 des certificats de signature (`ANDROID_FINGERPRINTS`). Rien de secret.
- `server/app.cjs` sert `/.well-known/assetlinks.json` (route dédiée : `express.static` refuse les dossiers cachés). **Tant que la liste des empreintes est vide, l'adresse répond 404** : sans effet sur le site.
- À faire une fois l'appli créée : ajouter dans `ANDROID_FINGERPRINTS` l'empreinte de la clé d'envoi **et** celle de la clé Google Play (Play Console → Test et publication → Intégrité de l'appli → Signature de l'appli), puis publier le site **avant** d'envoyer l'appli aux testeurs. Sinon, une barre d'adresse s'affiche en haut de l'appli.
- Icône adaptative : `dist/assets/myvault-maskable-512.png` (source `myvault-maskable.svg`, même dessin réduit à 80 %), déclarée `maskable` dans `dist/manifest.webmanifest`. Le logo et son étoile restent entiers dans les ronds, gouttes et carrés d'Android.
- Test : `scripts/test-android.cjs` (format, empreintes invalides refusées, 404 sans appli, réponse directe sans redirection, icône 512 × 512).
- **Nouveau logo** (27 novembre 2026, choisi par le propriétaire) : trois cartes en éventail, à la place de la Poké Ball (dessin de Nintendo, risque de refus sur Google Play). Changé partout : icône de l'appli, onglet, écran d'accueil, page de connexion.
- **Reste à surveiller** : les illustrations d'en-tête de l'appli (`dist/img/entetes/`) contiennent des décors en forme de Poké Ball. Elles sont moins exposées que l'icône, mais Google pourrait les signaler.

### Étape 3 — Fabriquer l'appli

- Dossier `android/` avec la configuration Bubblewrap (nom, couleurs, icône, adresse).
- Clé de signature : créée **une seule fois sur le serveur alwaysdata** (comme les clés des notifications), en fichier privé, jamais sur GitHub. Google garde la clé finale (« signature d'appli par Google Play ») : si la nôtre est perdue, elle peut être remplacée via le support Google.
- Workflow manuel « Fabriquer l'appli Android » : il fabrique le fichier `.aab` à télécharger depuis GitHub Actions, puis à déposer dans la Play Console.

### Étape 4 — Fiche Play Store et test fermé

- Nom « DexVault », description courte et longue (sans « Pokémon » dans le nom ni l'icône, avec la mention « non affilié »), captures d'écran, image de présentation 1024 × 500.
- Questionnaires de la Play Console : classification du contenu, sécurité des données, public cible. Déclarer un public de 13 ans et plus (viser les enfants impose des règles bien plus strictes).
- **Test fermé : au moins 12 testeurs pendant 14 jours** (obligatoire pour un compte personnel), puis demande d'accès à la publication pour tous.

## Décisions du propriétaire (27 novembre 2026)

1. **Nom technique de l'appli : `fr.dexvault.app`.** Il ne pourra plus jamais changer. Il n'apparaît que dans l'adresse de la fiche Play Store et dans les réglages avancés d'Android.
2. **Combats et Aventure invisibles pour le moment.** Réservés aux testeurs (`server/dev-access.cjs`), leurs boutons sont cachés pour tous les autres comptes, sur le site comme dans l'appli (fait le 27 novembre 2026, voir `docs/COMBATS.md`).
3. **Adresse de contact** : une adresse sur dexvault.fr créée chez alwaysdata (par exemple `contact@dexvault.fr`), à confirmer par le propriétaire.

## Ce qui peut avancer pendant la validation du compte Google

Les étapes 1 à 3 ne dépendent pas du compte Google. Seule l'empreinte de la clé de Google (étape 2) s'ajoute une fois l'appli créée dans la Play Console.
