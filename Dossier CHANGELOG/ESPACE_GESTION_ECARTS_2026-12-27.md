# Espace « Gestion des écarts » (2026-12-27)
Nouvel écran dans Ressources humaines > Pilotage RH.
- Responsable RH (`hr.view` ou `hr.gaps`) : tous les écarts de la station ; filtres entre deux dates, employé (dont « non attribués »), type, état ; totaux généraux et par employé ; attribuer, justifier, décider, ouvrir la fiche.
- Tout autre compte : « Mes écarts », ses écarts seulement (identité tirée du compte par le serveur) ; mêmes filtres sauf employé ; justifier.
- Route `GET /api/hr/gaps/space` (lecture seule). Aucune migration, aucune règle de calcul ni de décision modifiée. Stock totalisé en quantité par produit, jamais additionné à l'argent. Date = clôture du quart.
- `ext-core.js` : après justification ou attribution, l'écran courant est rafraîchi.
Vérifié en local : `test/gaps-space.js` (isolation, filtres, totaux) ; contrôle navigateur gérant et pompiste, 1280 et 390 px, sans erreur.
Échecs identiques sur `main` : `ui.js`, `client-permanent-delete.js` (variable non activée), 8 contrôles statiques. Dans `test/all.js`, les deux derniers tests tombent sur la limite de connexions ; réussis seuls.
