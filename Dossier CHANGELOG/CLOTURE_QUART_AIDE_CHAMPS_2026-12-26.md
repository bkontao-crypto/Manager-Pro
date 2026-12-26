# Clôture de quart : présentation modernisée et aide par champ — 2026-12-26

## Réalisé
- Assistant de clôture (`public/ext-close-wizard.js` / `.css`) : étapes numérotées (retour direct), phrase guide par étape, total saisi en direct aux remises, touche Entrée = champ suivant, nouvelle présentation.
- Bouton « ? » par champ et sur les montants calculés : bulle flottante, sans déplacement de la mise en page.
- Calculs, champs envoyés, serveur et comptage à l'aveugle inchangés.

## Tests
- Navigateur (1280 px, et 390 px en sombre) : bulle sans déplacement, Échap, total, clôture jusqu'au rapport.
- `node test/all.js` : tout passe sauf `test/ui.js`, déjà en échec avant ; tests statiques quart / hors ligne : OK.

## Non couvert
Écran de clôture simplifié des comptes sans vue de gestion (et relevé hors ligne) : inchangé. Téléphone réel et site Render non essayés connecté.
