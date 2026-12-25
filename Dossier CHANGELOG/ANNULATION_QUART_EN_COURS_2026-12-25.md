# Annulation du quart en cours (2026-12-25)

Demande : l'administrateur et le gérant peuvent annuler le quart en cours. Décision propriétaire : « tout annuler ».

- Droit `shift.cancel` (migration 131) : ADMIN et GERANT modèles ; rôles personnalisés non inclus.
- `POST /api/shifts/:id/cancel` (motif obligatoire) ; bouton « Annuler le quart » sur le quart en cours.
- Annulés : ventes (stock, caisse, comptes, crédit client), dépenses du quart, ajustement de caisse d'ouverture ;
  index des compteurs rétablis ; écarts signalés clos. Le quart reste dans l'historique (« Annulé »).
- Conservés : dépôts, avances, règlements et autres mouvements saisis à part ; points de fidélité (comme l'annulation d'une vente).
- Refusé si une facture est liée au quart (l'annuler d'abord) ou si la période est verrouillée.

Tests (PostgreSQL 16 local) : `test/shift-cancel.js` OK ; `npm test` : seul `test/ui.js` échoue (3 vérifications, comme avant) ;
tests statiques : mêmes échecs qu'avant la modification.
Non vérifié : bouton dans un navigateur, compte gérant, refus pour facture, site en ligne.
Retour arrière : revert du commit (la migration n'ajoute qu'un droit).
