# Réparation après la fusion de la phase 3 (2026-12-08)

- Signalement : texte « phase-3-universalite main » visible à l'actualisation.
- Cause : la fusion `f06a17d` (PR #42) a laissé des restes de conflit dans `public/index.html` et `public/sw.js`.
- Effets : `bundle-core.js` et `bundle-app.js` chargés deux fois ; `sw.js` en erreur de syntaxe ; référence à `ext-loader.js` (supprimé par la PR #36) revenue.
- Correction : restes retirés, `npm run build`. Les sources ne sont pas modifiées.
- Tests : `test:assets` OK ; page chargée dans Chromium (API simulée) : avant, texte parasite, service worker absent, erreur « addSup already declared » ; après, aucun des trois.
- Tests statiques et unitaires : comparaison avec `36273be` ; seuls nouveaux échecs : `ext-shell-i18n-static`, `screens-i18n-static` (module `jsdom` absent, non exécutés). Les autres échecs existaient avant.
- Non vérifié : site réel, écrans connectés, traductions.
- À éviter : valider une résolution de conflit sans `npm run build` puis `npm run test:assets`.
