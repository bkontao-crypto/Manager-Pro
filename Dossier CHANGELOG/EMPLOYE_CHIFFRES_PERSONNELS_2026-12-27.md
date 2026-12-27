# Compte employé : uniquement ses chiffres (2026-12-27)
Compte sans droit de gestion : ventes, dettes clients et écarts limités à ce qui lui est lié ; la liste des clients de la station reste visible (sans soldes).
Corrigé : dettes clients d'un autre employé (`/hr/employees/:id/customer-debts`), fiche produit et son PDF (ventes de toute la station, clients, vendeurs), vue stocks (mouvements de vente).
Non modifié : `/pumps` donne toujours les index des pompes.
Vérifié en local : deux employés, lectures GET parcourues avec le compte de l'un à la recherche des montants de l'autre ; tests identiques à `main` (échecs `ui.js`, `station-refs.js` et 7 tests statiques déjà présents).
