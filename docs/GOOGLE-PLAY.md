# Publier MyVault sur Google Play

MyVault est une application web installable. Sur Android, on la publie sur
Google Play sous forme d'« activité web de confiance » (Trusted Web Activity) :
une petite appli Android qui affiche le site en plein écran, sans barre de
navigateur. Chaque mise à jour du site met l'appli à jour automatiquement.

Tout ce qui se trouve dans ce dossier est prêt ; les étapes marquées **(toi)**
demandent ton compte Google ou ton accord.

## Ce qui est déjà prêt

- Pages publiques demandées par Google :
  - politique de confidentialité : https://myvault.alwaysdata.net/confidentialite
  - suppression du compte : https://myvault.alwaysdata.net/supprimer-mon-compte
- Fichier d'installation (`dist/manifest.webmanifest`) : nom, couleurs,
  icônes normales et « maskable » (arrondies par Android), orientation.
- Mention « application non officielle » sur la page de connexion, dans les
  réglages et dans la politique de confidentialité.
- Liaison site ↔ appli (`/.well-known/assetlinks.json`), qui s'active dès que
  l'empreinte de la clé de l'appli est renseignée dans
  `server/android-app.json` (étape 5).
- Visuels de la fiche dans `store/google-play/` : 6 captures 1080 × 1920,
  bannière 1024 × 500, icône 512 × 512 (PNG 32 bits).
- Textes de la fiche et réponses aux questionnaires : plus bas.

## Étapes

### 1. Compte développeur (toi)

Sur https://play.google.com/console : créer un compte développeur
**personnel**, payer les 25 $ (une seule fois), vérifier ton identité.

Choisis aussi l'**adresse e-mail de contact** que tu veux rendre publique
(elle s'affiche sur la fiche Google Play). Donne-la-moi : je l'ajoute aussi
dans la politique de confidentialité, qui pour l'instant renvoie vers le
contact de la fiche.

### 2. Fabriquer l'appli Android avec PWABuilder (toi, 5 minutes)

1. Ouvrir https://www.pwabuilder.com, saisir `https://myvault.alwaysdata.net`,
   puis **Package for stores** → **Android** → **Generate Package**
   (bouton « Options » / « All settings » pour régler les champs ci-dessous).
2. Réglages à saisir :

   | Champ | Valeur |
   | --- | --- |
   | Package ID | `net.alwaysdata.myvault.twa` |
   | App name | `MyVault` |
   | Launcher name | `MyVault` |
   | App version / version code | `1.0.0` / `1` |
   | Host | `myvault.alwaysdata.net` |
   | Start URL | `/` |
   | Theme color / Background | `#080a18` / `#060e16` |
   | Nav color | `#060e16` |
   | Display mode | `standalone` |
   | Notification delegation | **activé** (les notifications d'amis passent par l'appli) |
   | Location delegation | désactivé |
   | Google Play billing | désactivé |
   | Signing key | **Create new** (nom, organisation : ce que tu veux ; garde le mot de passe) |

3. Télécharger le fichier zip. Il contient :
   - `*.aab` : le paquet à envoyer sur Google Play ;
   - `signing.keystore` et `signing-key-info.txt` : **ta clé de signature et
     ses mots de passe. À garder précieusement, hors de GitHub** (clé USB,
     gestionnaire de mots de passe). Sans elle, impossible de publier une mise
     à jour de l'appli ;
   - `assetlinks.json` : la liaison site ↔ appli (voir étape 5).

### 3. Créer l'appli dans la Play Console (toi)

« Créer une application » : nom `MyVault – Collection de cartes`, langue par
défaut **français**, type **Application**, **Gratuite**. Puis remplir la fiche
et les questionnaires avec les réponses ci-dessous.

Dans **Configuration de l'appli → Intégrité de l'appli**, garder
**« Signature d'application Play »** (Google conserve la clé finale ; ta clé
du zip sert de clé d'importation).

### 4. Test fermé obligatoire (toi)

Pour un compte personnel récent, Google exige un **test fermé avec au moins
12 testeurs pendant 14 jours** avant la mise en production :
**Test → Test fermé** → créer une liste d'adresses Gmail de 12 testeurs →
importer le fichier `.aab` → envoyer le lien d'invitation aux testeurs. Ils
installent l'appli depuis le lien et la gardent 14 jours.

### 5. Activer la liaison site ↔ appli (moi)

Dans la Play Console : **Intégrité de l'appli → Signature d'application** →
copier les deux empreintes **SHA-256** (clé de signature de l'appli et clé
d'importation). Elles sont publiques : me les envoyer. Je les ajoute dans
`server/android-app.json` et je publie. Sans cette étape, l'appli affiche une
barre d'adresse en haut de l'écran.

Vérification : https://myvault.alwaysdata.net/.well-known/assetlinks.json doit
afficher le nom `net.alwaysdata.myvault.twa` et les empreintes.

### 6. Production (toi)

Après les 14 jours de test : **Production → Créer une version** avec le même
`.aab`, puis envoyer en examen. L'examen prend de quelques jours à une
semaine.

## Textes de la fiche

**Nom de l'appli** (30 caractères max) : `MyVault – Collection de cartes`

**Description courte** (80 max) :
`Range ta collection de cartes : classeurs, souhaits, valeur, scanner et amis.`

**Description complète** :

```
MyVault, c'est ta collection de cartes à collectionner, bien rangée et toujours dans ta poche.

📒 DES CLASSEURS COMME LES VRAIS
Crée tes classeurs de 9 ou 12 cases, range tes cartes page par page, réserve la place des cartes qui te manquent et personnalise la couverture.

🔎 TOUT LE CATALOGUE EN FRANÇAIS
Plus de 20 000 cartes, toutes les extensions, les raretés et les illustrateurs. La recherche tolère les fautes de frappe.

📷 UN SCANNER QUI RECONNAÎT TES CARTES
Présente une carte devant l'appareil photo : MyVault la reconnaît directement sur ton téléphone, sans envoyer de photo.

💶 LA VALEUR DE TA COLLECTION
Cote de chaque carte, valeur totale et courbe d'évolution jour après jour. Ajoute tes prix d'achat pour suivre ta plus-value.

❤️ SOUHAITS ET DOUBLES
Tes listes de souhaits, des suggestions de cartes pour compléter tes extensions, et tes doubles à vendre ou échanger.

👥 TES AMIS
Ajoute tes amis avec leur pseudo, découvre leurs classeurs et leurs extensions, et sois prévenu quand quelqu'un t'ajoute. Ta collection reste privée tant que tu ne choisis pas de la montrer.

☁️ SAUVEGARDÉE ET SYNCHRONISÉE
Ta collection est sauvegardée en ligne et disponible sur tous tes appareils. Pas de publicité, pas de traceurs.

MyVault est une application de fan, non officielle. Elle n'est ni affiliée, ni approuvée, ni soutenue par Nintendo, Creatures Inc., GAME FREAK inc. ou The Pokémon Company. Les noms et images des cartes appartiennent à leurs propriétaires respectifs.
```

**Catégorie** : Divertissement. **Tags** : collection, cartes, classeur.
**Site web** : https://myvault.alwaysdata.net
**Politique de confidentialité** : https://myvault.alwaysdata.net/confidentialite

**Visuels** (`store/google-play/`) : icône `icone-512.png`, bannière
`banniere-1024x500.jpg`, captures `capture-1.jpg` à `capture-6.jpg` (dans cet
ordre).

## Réponses aux questionnaires

**Accès à l'appli** : « Toutes les fonctionnalités nécessitent un compte ».
Créer **un compte de démonstration** avec quelques cartes et classeurs, et
donner son adresse et son mot de passe à Google (champ prévu pour les
examinateurs). Ne pas utiliser ton compte personnel.

**Annonces** : l'appli ne contient **pas** de publicité.

**Classification du contenu** (questionnaire IARC) : catégorie « Utilitaire,
productivité, communication ou autre » ; pas de violence, sexualité, langage
grossier, drogue, jeux d'argent. « Les utilisateurs peuvent-ils interagir ? » :
**oui** (amis, profils visibles des amis ; **pas** de messagerie ni de
partage de photos). Pas de partage de position. Pas d'achats numériques.

**Public cible** : **13 ans et plus** (13-15, 16-17, 18 et plus). L'appli
n'est pas conçue pour les enfants de moins de 13 ans.

**Sécurité des données** :

| Question | Réponse |
| --- | --- |
| Données collectées ou partagées ? | Collectées : oui. Partagées avec des tiers : **non** |
| Chiffrées en transit ? | Oui (HTTPS) |
| Suppression possible ? | Oui, dans l'appli et sur https://myvault.alwaysdata.net/supprimer-mon-compte |
| Informations personnelles | **Adresse e-mail** (gestion du compte, obligatoire) ; **Nom** = pseudo et nom affiché (fonctionnalités de l'appli, gestion du compte, obligatoire) |
| Activité dans l'appli | **Autres contenus générés par l'utilisateur** = la collection, les classeurs, les souhaits (fonctionnalités, obligatoire) |
| Identifiants de l'appareil ou autres | **Oui**, si l'utilisateur active les notifications (abonnement aux notifications ; fonctionnalités, facultatif) |
| Position, contacts, photos, fichiers, santé, finances, messages, navigation | **Non** (le scanner analyse l'image sur le téléphone, rien n'est envoyé) |
| Données traitées de façon éphémère | Non |

**Appli d'actualités / gouvernementale / financière / santé** : non.

## Après la publication

- Une nouvelle version de l'appli Android n'est nécessaire que si l'on change
  son nom, son icône ou ses réglages Android : le contenu suit le site.
- Les notifications fonctionnent dans l'appli (délégation activée à l'étape 2).
- Risque à connaître : Google peut refuser ou retirer une appli si les ayants
  droit de Pokémon se plaignent. La mention « non officielle », l'icône sans
  élément Pokémon et des captures centrées sur l'appli limitent ce risque.
