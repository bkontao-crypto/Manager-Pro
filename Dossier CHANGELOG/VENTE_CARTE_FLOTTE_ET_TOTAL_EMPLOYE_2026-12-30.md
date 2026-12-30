# Vente : carte flotte ; Quart : total par employé — 2026-12-30

- `public/ext-sale-shift.js` : PIN et kilométrage visibles seulement si « ＋ Carte flotte » est touché et un numéro saisi. Une valeur arrivée dans le champ caché (remplissage automatique ou saisie rétablie) est ignorée ; elle bloquait aussi les modes de paiement.
- `public/ext-quart-view.js` : le total de la carte pompe = carburant + produits vendus par l'employé (affichage seul).
- Vérifié (navigateur, local) : champs carte aux 4 états ; total 30 000 + 10 500 = 40 500 (données simulées à l'écran).
- Non vérifié : sur le site avec les données réelles.
- Retour arrière : annuler la fusion.
