# Bibliothèques Excel : versions corrigées imposées — 2026-12-28

- `package.json` > `overrides` : sous `exceljs` 4.4.0, `unzipper` ^0.12.5 et `uuid` ^11.1.1 (plus aucune alerte `npm audit`).
- Ces versions ne sont pas celles prévues par `exceljs` : retirer l'override quand `exceljs` publiera une version à jour.
- Test ajouté : `test/excel.js` (modèles, imports, exports, mise en forme conditionnelle, lecture en continu), inclus dans `npm test`.
- Import : un fichier non Excel renvoyait une erreur 500 ; il est désormais refusé avec un message clair (400).
