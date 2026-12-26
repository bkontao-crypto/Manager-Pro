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

## Ajout : vente du gérant sur une pompe non attribuée (2026-12-26)
Décision du propriétaire. Règle « toute vente a un employé » levée pour ce seul cas.
- Pompe sans responsable + compte gestionnaire : vente enregistrée sur le compte connecté, `employee_id` vide, affichée « Non attribué (compte) » (migration 133).
- Inchangé : pompiste, vente par QR, vente de produits, quart à un seul employé sans pompe attribuée.
- Clôture : étape « Gérant et autres espèces » ; bilan et rapport listent les ventes non attribuées.
- Hors classements et commissions par employé.
- À savoir : en quart à un seul employé, tout l'écart reste porté sur lui (règle inchangée).
- Essayé : vente à l'écran et clôture à 390 px ; `npm test` (seul `ui.js`, 3 échecs connus) ; mêmes 7 échecs statiques que `main`.
- Non essayé : quart à un employé avec pompe non attribuée, compte pompiste, Android, hors ligne.
