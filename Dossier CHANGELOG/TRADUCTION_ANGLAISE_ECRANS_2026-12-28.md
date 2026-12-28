# Traduction anglaise des écrans — 2026-12-28

## Fait
- `public/i18n-en.json` : 10 323 correspondances français → anglais (textes des écrans et messages du serveur).
- `public/i18n-auto.js` : quand la langue est EN, traduit l'affichage (textes, infobulles, champs d'aide, alert/confirm, fenêtres d'impression). Ne change ni les valeurs saisies ni les données envoyées.
- Ajouté à `index.html`, `espace-client.html`, `build-bundle.js` ; `sw.js` régénéré.

## Vérifié
- Chromium : page de connexion en anglais ; page d'essai (valeurs conservées, retour au français) ; aucune erreur JavaScript.
- Tests statiques et unitaires : mêmes 25 échecs avant et après (dépendances absentes), aucun nouveau.

## Non vérifié / non couvert
- Écrans après connexion (pas de serveur ni de base ici), téléphone, application Android.
- PDF générés par le serveur ou dessinés par l'application, courriels, notifications, images.
- Relecture humaine des traductions.
- Un nom saisi identique à un libellé (ex. « Matin ») s'affiche traduit ; `data-no-tr` permet d'exclure une zone.
- Tout nouveau texte français doit être ajouté à `i18n-en.json`.
