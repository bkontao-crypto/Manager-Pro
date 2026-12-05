# Employé : uniquement ses propres chiffres (2026-12-05)
Branche `feat/employe-chiffres-personnels` — **non fusionnée, non déployée**.

Décision du propriétaire : un compte sans droit de gestion (report.view, finance.view, cash.manage) ne voit que ses quarts, ses ventes et ses dettes, même s'il peut ouvrir ou clôturer. À la clôture il saisit compteurs et caisse comptée, sans rapport global.

Modifié : src/shifts.js, src/shift_own_scope.js (nouveau), src/finance.js (PDF, e-mail et WhatsApp du rapport global réservés aux gestionnaires), public/app.js, public/ext-pompiste-home.js (« Mes ventes »). Deux tests de partage adaptés.

Vérifié : syntaxe, test/shift-own-scope-unit.js, tests statiques, rendu simulé de l'accueil pompiste.
Non vérifié : 3 tests de quart (module zod absent), tests avec base de données, parcours réel connecté.

À tester avant fusion : comptes pompiste, pompiste avec ouverture/clôture, gérant ; aperçu et clôture (en ligne et hors ligne) ; liste, détail, ventes et « Mon rapport ».

## Complément 2026-12-05 (option 1 choisie par le propriétaire)
Écrans fermés à qui peut seulement ouvrir/clôturer (serveur + menus) :
- Ma journée (`/my-day`, lecture) : gestionnaires seulement (`needManager`, src/core.js). L'enregistrement de l'objectif (`PUT /my-day/target`) aussi (décision du propriétaire).
- Fin de journée (`/reports/eod.pdf`, `/reports/eod-period`), rapprochement (`/reports/reconciliation`), risque des quarts (`/risk/shifts`), lancement de réconciliation (`/reconcile/run`) : `shift.close` retiré.
- Historiques pompes (`/pumps/history`) et compteurs (`/pumps/counter-history`) : `shift.open` retiré.
- Export « Quarts » : report.view / finance.view seulement. Exports « Ventes » et « Ventes par produit » : un vendeur sans droit de gestion n'exporte que ses propres ventes (avant : toutes les ventes de la station).
- Liste des caisses (`/cash/registers`) : solde masqué hors gestionnaires (avant : visible par qui peut ouvrir un quart).
- Menus : Ma journée, Risque des quarts, Fin de journée n'apparaissent plus pour un simple clôturant.
Non changé (vérifié) : vues multistations (déjà réservées : user.manage, report.view, finance.view) ; cuves (liste et jaugeages gardés pour la saisie de clôture ; réconciliation des cuves déjà report.view) ; `/pumps/status` (nécessaire aux écrans du pompiste) ; export « Pompes et compteurs » (index actuels seulement).

Rapport individuel détaillé rendu à l'employé :
- `GET /shifts/:id/my-report` (texte du rapport individuel existant : ventes, litres, caisse, écart, anomalies) et `GET /shifts/:id/my-report.pdf` (PDF individuel existant). Uniquement la fiche employé du compte connecté, sur un quart où il figure.
- Écran « Rapport de quart » d'un employé : son rapport + bouton « Mon rapport en PDF ». Accueil pompiste : bouton « Mon rapport » à côté de « Mes ventes ».
- Quarts clôturés avant la séparation par employé : message « non disponible » (sauf employé seul sur le quart, comme pour l'envoi WhatsApp existant).

Tests lancés (2026-12-05, `npm ci` fait, zod présent) : `test:shift-report-share` 12/12 + 9/9, `test:shift-attribution` 16/16 + 16/16 + 9/9 (dont 3 nouveaux contrôles rapport individuel / refus) + 8/8, `test:employee-own-figures` (nouveau, 13/13 statiques), `test:sw-coherence`, `test:tanks-routes`, `test:export-by`, `test:station-views`, `test:station-scope-*`, `test:offline-close`, `test:links-audit`, `test:repo-hygiene` : tous OK. Les 3 tests de quart qui échouaient (simulation de `core` sans `hasManagerView`) sont corrigés.
`npm test` (base PostgreSQL 16 locale jetable ; Render = 18) : 5/9 fichiers OK ; échecs hr-finance, licenses, security, ui **identiques sur `main` 7e6da42** dans les mêmes conditions (même lignes en échec) : préexistants, sans lien avec cette branche.
Non vérifié : parcours réel connecté (pompiste, pompiste avec ouverture/clôture, gérant ; clôture hors ligne).

