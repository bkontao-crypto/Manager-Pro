# Fiche compte client (Super Admin) : nouvelle présentation — 2026-12-22

Branche `fiche-client-nouvelle-presentation` (non fusionnée dans `main`).

## Réalisé
- En-tête : couverture, logo de la station, nom, identifiants, badge de licence avec jauge (jours restants sur 30), boutons.
- Huit onglets à icônes ; « Config Dashboard » s'appelle « Configuration ».
- « Bandeau par défaut » et « Publicité personnalisée » : deux lignes à interrupteur qui montrent l'état et ouvrent le réglage (elles ne modifient rien au clic).
- Cinq cartes de chiffres ; tableau « Informations administratives » avec recherche, export PDF, paramètres (contrat).
- Modules déclarés et boutons de contrat conservés sous le tableau.
- Serveur : `GET /admin/clients` renvoie `created_at`, `active_users_count`, `stations_new_month` ; nouvelle route `GET /admin/clients/:id/logo` (Super Admin). Aucune migration.

## Vérifications (PostgreSQL 16 local)
- `npm test` : 9 fichiers sur 10 ; `test/ui.js` : 3 échecs (ventes carburant), déjà signalés avant ce changement.
- Tests statiques et unitaires : mêmes 7 échecs qu'avant ce changement, aucun nouveau. Deux contrôles de libellés adaptés.
- Navigateur (1472 et 390 px), Super Admin : pas de débordement ni d'erreur JavaScript.
- Compte client : 403 sur la liste des comptes et sur le logo.
- Non vérifié : site en production, mode sombre, Android.

## Droits du contrat en français simple (même branche)
- Un seul dictionnaire : `public/droits-labels.js` (codes techniques inchangés, affichage seul).
- Utilisé par : fiche Super Admin (« Ce que le contrat permet »), colonne « Modules » des licences, export PDF de situation, page « Abonnement » de l'administrateur du compte client (nouveau bloc « Ce que votre abonnement permet »).
- Une fonction n'est listée que si elle est activée et qu'aucun de ses codes n'est coupé.
- Vérifié : tous les codes par défaut ont un libellé ; écrans Super Admin (1472 px) et client (390 px) ; PDF ; `npm test` 9/10 (mêmes 3 échecs `ui.js`) ; aucun nouvel échec des tests statiques. La colonne « Modules » des licences n'a pas été vue à l'écran.
