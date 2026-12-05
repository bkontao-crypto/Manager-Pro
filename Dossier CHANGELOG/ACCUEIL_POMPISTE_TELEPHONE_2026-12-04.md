# Accueil pompiste sur téléphone — 2026-12-04

## Objet
Un compte sans permission de gestion, ouvert sur un écran de 720 px de large ou moins, voit désormais un accueil pompiste à la place du tableau de bord web. Sur ordinateur, l'écran web habituel est conservé. Les comptes gestionnaires gardent leur écran sur téléphone.

## Règle de détection
- Largeur d'écran ≤ 720 px (`matchMedia`).
- Compte non superadmin.
- Aucune permission de gestion : `report.view`, `finance.view`, `user.manage`, `settings.edit`, `audit.view`, `hr.view`, `cash.manage`, `stock.adjust`, `purchase.manage`.

## Contenu de l'accueil
- Bonjour, nom du pompiste, station, état du quart (« Quart ouvert depuis HH:MM » ou « Aucun quart ouvert »).
- Recette (somme des pompes du quart), Dettes (crédit du quart), Index Pompe 1 (dernier index de la pompe n° 1).
- Six actions : Vente (`addS`), Scan (`openScanSale`), Client (vue clients), Dette (vue clients), Anomalie (déclaration sur le quart ouvert), Profil (`moi`).
- « Rendu monnaie » et « Litres → FCFA » ne sont pas inclus (fonctionnalités inexistantes).

## Fichiers modifiés
- `public/ext-pompiste-home.js` — nouveau : détection, vue `pompiste`, styles, calculs.
- `public/app.js` — `defaultView()` renvoie `pompiste` sur téléphone ; démarrage après connexion ouvre `pompiste` dans ce cas.
- `public/index.html` — chargement de `ext-pompiste-home.js?v=1`.
- `public/sw.js` — régénéré (`npm run build:sw`).

## Vérifications
- Navigateur simulé (Chromium, API mockée) :
  - Pompiste, 390 px → accueil, aucune erreur de page.
  - Pompiste, 1280 px → quarts (écran web), aucune erreur.
  - Gestionnaire, 390 px → tableau de bord, aucune erreur.
- Suite de tests : 226 réussis ; aucun nouvel échec par rapport à la référence (`base_only.txt`).
- Non vérifié : sur un vrai téléphone, avec un vrai compte pompiste (cache à vider).

## Limites
- Les chiffres viennent de `GET /shifts/current` ; sans quart ouvert, ils valent 0.
- Le bouton « ⚡ » existant peut recouvrir la tuile Profil tant que la page n'est pas défilée.
- Pas de barre de navigation propre au pompiste : la barre existante (Quarts, Ventes, Employés) reste.

## Ajustements (2026-12-04, soir)
- `public/app.js` : l'accueil pompiste mobile passe avant l'écran « Premiers pas ».
- `public/ext-pompiste-home.js` : bouton flottant ⚡ masqué tant que l'accueil pompiste est affiché.
- `public/index.html`, `public/sw.js` : version du script `?v=2`, cache régénéré.
- Vérifié en simulation seulement ; non testé sur téléphone réel.
- Calculatrice : tuile pleine largeur sur l'accueil pompiste ; `public/ext-calc.js` expose `window.smpOpenCalc` ; script en `?v=3`.

## Mise à jour d'après la maquette (2026-12-05)
- `public/ext-pompiste-home.js` (`?v=4`) : nouvelle présentation (carte du quart, onglets de pompe, compteurs, tuiles, journal des ventes), alimentée par `GET /shifts/current` et `GET /sales`.
- `public/app.js` : onglet « Accueil » dans la barre du bas pour le pompiste sur téléphone.
- `public/index.html`, `public/sw.js` : version du script et cache régénérés.
- Non repris, faute de donnée ou de droit : écart de caisse en cours de quart, modification d'index depuis l'accueil, mode nuit, pastille de synchronisation, onglet Rapports.
- Vérifié en simulation seulement ; non testé sur téléphone réel.
