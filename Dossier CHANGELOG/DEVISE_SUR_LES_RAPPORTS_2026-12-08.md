# Devise de la station sur les montants des rapports — 2026-12-08

Demande du propriétaire (capture d'une facture sans devise).
- `src/money_format.js` (nouveau) : reconnaît les montants d'après le libellé ; quantités, litres, nombres et % exclus.
- `src/docs.js` : PDF (tableaux, indicateurs, fiches) = devise après le montant ; Excel = format d'affichage, la cellule reste un nombre.
- Test : `test/money-format-unit.js`. Facture d'essai rendue et relue.
Non couvert : CSV, aperçus à l'écran, textes libres. Non vérifié : chaque rapport un par un, site en ligne. Un libellé inhabituel peut rester sans devise.
