# Corrections « argent » — 2026-12-29

Constats faits sur une base de test, corrections demandées par le propriétaire (points 1 à 3).

1. **Annulation de quart** (`src/shift_cancel.js`) : la dépense « Salaires » d'un bulletin payé pendant le quart n'est plus supprimée (le paiement, lui, n'est pas annulé).
2. **Journal financier** (`src/operations.js`, `src/billing.js`) : une vente annulée (seule, avec son quart ou avec sa facture) est mise à zéro dans `financial_events`.
3. **Crédit carburant** (`src/fuelsales.js`, `src/shifts.js`) : refusé à un client archivé à la pompe ; refusé à un client archivé ou bloqué à la clôture du quart.

Test : `node test/money-fixes.js <login> <mot_de_passe>` (serveur de test démarré). Aucune migration, aucune donnée existante modifiée.

## Non traité
- Les ventes annulées **avant** cette correction restent comptées dans le journal financier (reprise des données à décider).
- Rectification de paie négative (trop-payé) : jamais retenue sur le bulletin suivant.
