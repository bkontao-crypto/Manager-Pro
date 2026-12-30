# Règlement depuis la fiche client et factures — 2026-12-29

Décision du propriétaire : un paiement reçu depuis la fiche client solde aussi les factures ouvertes du client, de la plus ancienne à la plus récente.

- `src/invoice_settle.js` (nouveau) : met à jour le montant payé et l'état des factures, avec une mention sur la facture. Aucune seconde écriture d'argent.
- Paiement rattaché à une vente précise : seules les factures de cette vente sont soldées.
- `src/billing.js` : le paiement depuis la facture relit le montant payé après verrouillage (pas d'écrasement en cas de paiements simultanés).
- Test : `node test/money-fixes.js`. Aucune migration, aucune donnée existante modifiée : les factures déjà restées « impayées » avant cette date ne sont pas reprises.
