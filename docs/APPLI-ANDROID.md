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

Trois points **bloquants**, vérifiés dans le projet :

1. **Suppression de compte.** Toute appli qui permet de créer un compte doit permettre de le supprimer, dans l'appli **et** depuis une page web. DexVault ne le fait pas encore (`docs/AUTHENTIFICATION.md`, « limites de cette version »). Dans la base, plusieurs tables bloquent volontairement la suppression d'un compte (`ON DELETE RESTRICT` dans les migrations 1 et 3) et le compte du site n'a pas le droit d'effacer : il faut une **migration** (opération sur la base de production, avec accord du propriétaire).
2. **Politique de confidentialité.** Une page publique est obligatoire (adresse donnée au Play Store). Elle n'existe pas encore.
3. **Propriété intellectuelle (Pokémon).** Google refuse les applis qui utilisent des marques ou des images sans autorisation. Une appli de suivi de collection reste tolérée en général, à condition de ne pas se présenter comme officielle. La mention « projet de fan, non affilié » existe déjà sur `dist/presentation.html`. Les **Combats** et l'**Aventure** (sprites et cris de Pokémon, règles du jeu vidéo) sont les plus exposés à un refus ou à un retrait plus tard.

## Étapes proposées (une à la fois, chacune dans sa propre pull request)

### Étape 1 — Supprimer son compte

- Bouton « Supprimer mon compte » dans ⚙ → Compte, avec le mot de passe à retaper et un message clair (« tout sera effacé, c'est définitif »).
- Efface : compte, sessions, collection, classeurs, souhaits, profil, amis, notifications, duels, aventure, historique de valeur.
- Page publique `/supprimer-compte` qui explique comment faire (exigée par Google).
- Migration de la base pour autoriser cette suppression, uniquement pour son propre compte.
- Tests : suppression complète, impossible pour le compte d'un autre, CSRF et session vérifiés.

### Étape 2 — Politique de confidentialité

- Page publique `/confidentialite`, en français simple : données gardées (e-mail, pseudo, collection, abonnement aux notifications, cookie de session), hébergement alwaysdata en France, aucune publicité, aucune revente, suppression possible à tout moment.
- Lien depuis la présentation, la page de connexion et les réglages.
- **Texte relu et validé par le propriétaire** (avec une adresse de contact).

### Étape 3 — Lien de confiance site ↔ appli

- Fichier `/.well-known/assetlinks.json` servi par le serveur. Il prouve à Android que l'appli et dexvault.fr appartiennent à la même personne ; sans lui, une barre d'adresse apparaît en haut de l'appli. Le serveur refuse aujourd'hui les dossiers commençant par un point (`dotfiles: "deny"` dans `server/app.cjs`) : il faut une route dédiée. Le fichier contient le nom de l'appli et l'empreinte de sa clé de signature : **rien de secret**.
- Icône « adaptative » dédiée (avec des marges), pour qu'Android ne coupe pas le logo dans les ronds ou les carrés arrondis.
- Test automatique de ce fichier.

### Étape 4 — Fabriquer l'appli

- Dossier `android/` avec la configuration Bubblewrap (nom, couleurs, icône, adresse).
- Clé de signature : créée **une seule fois sur le serveur alwaysdata** (comme les clés des notifications), en fichier privé, jamais sur GitHub. Google garde la clé finale (« signature d'appli par Google Play ») : si la nôtre est perdue, elle peut être remplacée via le support Google.
- Workflow manuel « Fabriquer l'appli Android » : il fabrique le fichier `.aab` à télécharger depuis GitHub Actions, puis à déposer dans la Play Console.

### Étape 5 — Fiche Play Store et test fermé

- Nom « DexVault », description courte et longue (sans « Pokémon » dans le nom ni l'icône, avec la mention « non affilié »), captures d'écran, image de présentation 1024 × 500.
- Questionnaires de la Play Console : classification du contenu, sécurité des données, public cible. Déclarer un public de 13 ans et plus (viser les enfants impose des règles bien plus strictes).
- **Test fermé : au moins 12 testeurs pendant 14 jours** (obligatoire pour un compte personnel), puis demande d'accès à la publication pour tous.

## Décisions à prendre par le propriétaire

1. **Nom technique de l'appli** : `fr.dexvault.app` proposé. **Il ne pourra plus jamais changer.**
2. **Combats et Aventure dans l'appli Android** : les garder (plus de risque de refus), ou les cacher dans l'appli seulement (le site les garde) ?
3. **Suppression de compte** : d'accord pour l'ajouter, avec une migration de la base de production ?
4. **Contact** affiché dans la politique de confidentialité et sur le Play Store (une adresse dédiée, par exemple `contact@dexvault.fr`, plutôt qu'une adresse perso).

## Ce qui peut avancer pendant la validation du compte Google

Les étapes 1 à 4 ne dépendent pas du compte Google. Seule l'empreinte de la clé de Google (étape 3) s'ajoute une fois l'appli créée dans la Play Console.
