# Feuille de route MyVault V2

## Validé

- Étape 1 : fichiers répartis par domaine, code formaté, adaptateur de stockage et documentation. Tests automatiques réussis ; création, ajout depuis le catalogue, déplacement et rechargement vérifiés dans le navigateur PC.

- Étape 2 : règles de référence définies dans [REGLES-COLLECTION.md](REGLES-COLLECTION.md). Leur implémentation reste à faire.
- Hébergement alwaysdata : dernière version transférée par Evan et vérifiée sur https://myvault.alwaysdata.net/.
- Structure PostgreSQL : schéma, contraintes, isolation par compte et import du catalogue préparés ; tests locaux avec PGlite. Voir [database/README.md](../database/README.md). L'application utilise encore son stockage local.
- Installation alwaysdata le 17 novembre 2026 : base `myvault_v2`, PostgreSQL 17.12, migration 1 et catalogue importés ; 12 tables, 187 extensions, 20 226 cartes et 6 tables personnelles avec RLS forcée vérifiés sur le serveur. [Compte rendu](INSTALLATION-DATABASE.md).

- Nettoyage du 19 novembre 2026 : ancien import des sauvegardes du navigateur retiré, fichier des logos simplifié, sources du catalogue rangées dans `catalogue/` (et retirées des fichiers publics), fichiers propres à ChatGPT retirés. Nouvel outil de publication réutilisable (`deployment/publier.py`) avec sauvegarde, retour arrière et test sur faux serveur.

- Relevé du 19 novembre 2026 : le site en ligne contenait une version plus récente que GitHub (envoyée à la main). GitHub reprend désormais exactement le code du site, avec le ménage et l'acceptation des Zarbi « ! » et « ? ».

- Illustrateurs (19 novembre 2026) : 391 illustrateurs en grille par ordre alphabétique, avec les cartes de chacun et un lien depuis la fiche d'une carte.

- Présentation des cartes (19 novembre 2026) : deux modes, Galerie et Mosaïque, au lieu de trois ; cartes manquantes en grisé, choix retenu sur l'appareil.

- Valeur de la collection (19 novembre 2026) : Statistiques affiche la valeur estimée (cote Cardmarket ou valeur saisie), le total dépensé, la plus-value, les cartes les plus chères et la valeur par extension. À venir : tendance des prix dans la fiche, valeur des classeurs, tri par prix.

- Finances et souhaits (20 novembre 2026) : valeur de chaque classeur, tri par prix Cardmarket, gestion des listes de souhaits (renommer, supprimer, retirer une carte).

- Profil et page Compte réorganisée (21 novembre 2026) : pseudo unique, avatar choisi parmi ses cartes, réglage « Qui peut voir ma collection ? » (privé par défaut), rubrique Amis « Bientôt ». Migration 007. Prochaines étapes : amis (demandes, blocage), puis collections des amis en lecture seule.

- Amis (21 novembre 2026) : ajout par pseudo exact ou lien d'invitation, demandes reçues/envoyées, retrait, blocage. Migration 008. Collection d'un ami en lecture seule (migration 009) ; l'onglet Échanges a été retiré à la demande du propriétaire..

- Pseudo à l'inscription (21 novembre 2026) : le pseudo choisi en créant son compte est directement le @pseudo unique ; fenêtre « Choisis ton pseudo » pour les comptes plus anciens.

- Recherche tolérante (21 novembre 2026) : mots dans n'importe quel ordre, tirets ignorés, et résultats approchants en cas de faute de frappe.

- Notifications sur le téléphone (21 novembre 2026) : demandes d'amis et acceptations, même appli fermée ; migration 010 et clés créées sur le serveur.

- Badges à niveaux (21 novembre 2026) : huit familles bronze/argent/or/diamant calculées depuis la collection, visibles des amis qui voient la collection, fêtées au déblocage.

- Badges v2 (22 novembre 2026) : médailles dessinées, plein écran pour or/diamant/secrets, badges par extension, badges secrets, vitrine de 3 badges (migration 011), rappel sur l'accueil.

- Scanner : confirmation sur observations consécutives, choix manuel en cas de contradiction image/numéro, versions documentées du catalogue et protection contre une réponse OCR tardive. À valider sur des cartes physiques.

- Filtres de cartes : panneau harmonisé, recherche dans les souhaits et préférences de filtres/tri conservées sur l'appareil par type de liste. Les classeurs conservent leurs commandes dédiées.

- Nettoyage complet (novembre 2026) : 105 sélecteurs CSS et 4 fonctions inutilisés retirés, logos d'extension allégés de 3,25 Mo sans changement d'image, caméra du scanner éteinte même si on le ferme pendant son démarrage, styles de la page de connexion alignés sur l'appli, tests de sécurité et de transactions ajoutés à `npm test`. Aucune modification visuelle (63 écrans comparés). Voir [AUDIT-NETTOYAGE.md](AUDIT-NETTOYAGE.md).

- Vitesse (novembre 2026) : fichiers du site compressés par le serveur (Brotli ou gzip), catalogue en Brotli. Mesuré en 4G simulée : appli 1 251 Ko → 697 Ko et ouverture 2,08 s → 1,76 s en gzip ; en Brotli (HTTPS, dexvault.fr), calcul : code, styles et catalogue 1 167 Ko → 408 Ko.

- Performance interne : tri du catalogue, mémoire de la recherche approchante, mutualisation et parallélisme limité des cotes, suppression des actualisations simultanées de collection. Tests de régression ; aucune modification visuelle ni du format de sauvegarde.

## En cours

- Comptes : serveur Node.js 22 activé chez alwaysdata, connexion PostgreSQL réussie, rôle limité vérifié et formulaires accessibles en production. Tests locaux réussis ; premier parcours réel d'inscription/connexion/déconnexion à terminer avec Evan. Voir [AUTHENTIFICATION.md](AUTHENTIFICATION.md).

## À faire

- Mode Communauté : plan en cinq briques validé le 4 décembre 2026, voir [COMMUNAUTE.md](COMMUNAUTE.md). Brique 1 (fil d'actu des amis, réactions, « Coucou ! » ; migration 014) prête et testée en local, à essayer puis à publier avec l'accord du propriétaire. Suivantes : profils publics, défis/XP/classement, messagerie, place de marché.

- L'Aventure MyVault : fiche de cadrage validée le 25 novembre 2026, voir [AVENTURE.md](AVENTURE.md). Étape 1 (données et règles de progression) faite. Étape 2 (sauvegarde, Professeur Kerlann, starter, équipe et PC ; migration 013) prête, à publier avec l'accord du propriétaire.

- Combats entre amis : moteur de règles de quatrième génération et écran d'entraînement contre l'ordinateur faits, testés et en ligne (étapes 1 et 2 sur 5, validées sur iPhone). Cris d'origine des Pokémon en ligne ; bruitages rétro et musique de combat en licence libre CC0 prêts (étape 3). Décisions validées (151 Pokémon, équipes de 3, duels en direct entre amis, cris PokeAPI). Duel entre amis (étape 4, migration 012) prêt, à essayer sur deux téléphones. 151 premiers Pokémon (étape 5) prêts : données de 4ᵉ génération générées depuis PokeAPI, moteur étendu. Voir [COMBATS.md](COMBATS.md).

- Développer l'API de collection : transactions, révisions, idempotence, ajouts multiples et conversion des réservations. Tester la concurrence sur le serveur réel.
- Étape 3 : appliquer les règles aux parcours et harmoniser le traitement des échecs de sauvegarde.
- Étape 4 : vérifier le parcours réel des comptes et configurer l'envoi d'e-mails, puis développer la sauvegarde des collections en ligne. Prévoir une migration explicite des collections locales.
- Étape 5 : reconnaissance photo (scanner) — première version en ligne (caméra en direct, reconnaissance sur l’appareil), à ajuster avec les retours sur de vraies cartes.
- Vérifier le scan encore non résolu de Taupiqueur holographique et la couverture des variantes du catalogue.

## Déjà en place — à préserver

- Catalogue français, logos, blocs par série et tri par numéro.
- Identité DexVault : thème clair blanc, bleu et rouge par défaut (style Pokémon Center) et thème sombre bleu nuit ; l'ancien thème sombre turquoise de MyVault n'est plus la référence.
- Classeurs de 9 ou 12 cases, réservations, sélection multiple et échanges entre pages.
- Souhaits et sauvegarde en ligne par compte.

## Critères de validation de l'étape 1

- Tous les scripts et styles référencés existent et se chargent dans le bon ordre.
- Les tests du catalogue, des classeurs et de l'adaptateur de stockage passent.
- Le parcours principal est vérifié sur PC. Les règles CSS mobile sont inchangées ; une nouvelle vérification sur téléphone reste à faire.
- Aucune modification volontaire du catalogue, des scans ou du design.
