# Bibliothèques Excel : versions corrigées imposées — 2026-12-28

- `package.json` > `overrides` : sous `exceljs` 4.4.0, `unzipper` ^0.12.5 et `uuid` ^11.1.1 (plus aucune alerte `npm audit`).
- Ces versions ne sont pas celles prévues par `exceljs` : retirer l'override quand `exceljs` publiera une version à jour.
- Test ajouté : `test/excel.js` (modèles, imports, exports, mise en forme conditionnelle, lecture en continu), inclus dans `npm test`.
- Constat antérieur à ce changement, non corrigé : un fichier non Excel envoyé à l'import renvoie une erreur 500 au lieu d'un message clair.
