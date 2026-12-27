# Comptabilité : le stock de départ n'est plus un gain (2026-12-27)
Accord du propriétaire (option 1). Avant : le stock saisi à la création d'un produit (« Stock initial ») ou importé (« Import Excel ») passait en variation de stock, donc en charge négative et bénéfice faux.
Après : écriture d'ouverture 311 / 101 à sa date (journal AN), hors résultat. Concerne seulement ce premier mouvement du produit ; les ajouts manuels, achats et inventaires comptent comme avant. Aucune donnée modifiée : les écritures sont recalculées à l'affichage, donc les périodes passées changent aussi.
Fichiers : `src/accounting.js`, `src/accounting_engine.js`, `test/accounting-unit.js`.
Vérifié en local : test unitaire ; saisie + import = variation 0 ; ajout manuel toujours compté. Échecs de tests identiques à `main`.
