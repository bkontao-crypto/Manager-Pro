# Fonds de départ par employé et responsable de dépense (2026-12-24)

- Ouverture de quart : montant initial facultatif par employé ; leur somme devient la caisse initiale. La caisse globale n'est pas écrasée.
- Clôture : espèces attendues = fonds reçu + ventes en espèces - dépenses payées sur sa recette.
- Dépense : liste = employés actifs (avec ou sans compte) + comptes du client. « Un autre que vous », sauf gérant / administrateur.
- Provenance : employé du quart -> sa recette ; sinon (ou gérant qui se désigne) -> caisse du gérant = caisse - fonds encore confiés.
- Messagerie : affectation au quart, dépense à son nom, écart de clôture (même si l'employé clôture lui-même). Sans compte : historique seulement.
- Migration 130. Android inchangé.

Tests (PostgreSQL 16 local) : test/smoke.js réussi ; scénario de bout en bout (18 contrôles) réussi ; ouverture et dépense essayées dans Chrome à 390 px.
