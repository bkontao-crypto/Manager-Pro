# Clôture de quart par étapes et rapport de fin de quart (2026-12-25)

Branche `feat/assistant-cloture` (depuis `f016c7f`), proposée en PR, non fusionnée.

- Clôture en fenêtre, une étape à la fois, retour possible : remise de chaque employé, caisse hors remises, index, dépenses, produits, stock, bilan.
- Comptage à l'aveugle : attendu affiché au bilan seulement (verrou d'écran, pas un contrôle serveur).
- Rapport final : écarts par employé et global, encaissements, dépenses, produits, stocks disponibles, comparaison et progrès (5 quarts).
- Produits : champs Type, Marque, Format (migration 132). Route `GET /shifts/:id/close-data`.
- Aucun calcul de caisse, stock ou écart modifié.

## Vérifications
- `npm test` : tout passe sauf `ui.js` (3 échecs connus, identiques sans les changements).
- Tests statiques/unitaires : mêmes 7 échecs qu'à l'origine. Mock complété dans `test/shift-close-attribution-unit.js`.
- Navigateur 390 px : quart à 2 employés et à 1 employé clôturés, formulaire produit.
- Non essayé : Android, hors ligne, compte pompiste, ordinateur, production.
- Non fait : nouvelles sections dans le PDF, les e-mails et WhatsApp.
