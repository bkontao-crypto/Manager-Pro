# Créances & dettes : l'employé ne voit que ses ventes à crédit — 2026-12-08

Décision du propriétaire. S'applique aux comptes sans droit de gestion (report.view, finance.view, cash.manage) : les cinq onglets.
- `src/debts_own.js` (nouveau), `src/treasury.js`, `public/ext-treasury.js` (+ fichiers générés).
- Règle d'imputation : les règlements soldent d'abord les dettes les plus anciennes.
- Historique : règlements de ses ventes/factures et ceux qu'il a encaissés. Relances envoyées : les siennes.
- Testé : `test/debts-own-unit.js` ; requêtes sur PostgreSQL 16 jetable (2 vendeurs). Non testé : compte réel, PostgreSQL 18.
- Non traité : écran Facturation, fiches clients et autres écrans montrant factures ou soldes.
