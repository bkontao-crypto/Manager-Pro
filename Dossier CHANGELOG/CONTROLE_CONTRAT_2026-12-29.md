# Contrôle du contrat (2026-12-29)
- Modules et onglets non inclus : contournables avec des majuscules ou un « / » final (`src/server.js`). Corrigé.
- Factures : même défaut de casse sur le contrôle de propriété (`src/billing.js`). Corrigé (lu dans le code, non couvert par le test).
- `POST /settings/reset/:key` applique désormais les mêmes droits que la modification (`src/admin.js`).
- Test ajouté : `test/contract-guard.js`, inclus dans `npm test` (14 suites réussies sur base locale).
