# Suppression de la fenêtre « Actualisation en cours » — 2026-12-08

Demande du propriétaire (capture de la page d'accueil) : effacer cette fenêtre.
Cause lue dans le code : `ext-loader.js` s'affichait dès qu'une session était mémorisée et attendait un écran applicatif absent de l'accueil public.
Changement : `public/ext-loader.js` supprimé ; retiré de `index.html`, `app.css`, `scripts/build-bundle.js`, `test/qr-static.js` ; fichiers générés reconstruits.
Conservé : le message « Chargement en cours… » des pages internes (`.sk-wait`, après 6 s).
Non vérifié : site en ligne et téléphone réel.
