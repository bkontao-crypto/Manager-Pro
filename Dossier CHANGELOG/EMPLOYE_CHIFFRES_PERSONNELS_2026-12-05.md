# Employé : uniquement ses propres chiffres (2026-12-05)
Branche `feat/employe-chiffres-personnels` — **non fusionnée, non déployée**.

Décision du propriétaire : un compte sans droit de gestion (report.view, finance.view, cash.manage) ne voit que ses quarts, ses ventes et ses dettes, même s'il peut ouvrir ou clôturer. À la clôture il saisit compteurs et caisse comptée, sans rapport global.

Modifié : src/shifts.js, src/shift_own_scope.js (nouveau), src/finance.js (PDF, e-mail et WhatsApp du rapport global réservés aux gestionnaires), public/app.js, public/ext-pompiste-home.js (« Mes ventes »). Deux tests de partage adaptés.

Vérifié : syntaxe, test/shift-own-scope-unit.js, tests statiques, rendu simulé de l'accueil pompiste.
Non vérifié : 3 tests de quart (module zod absent), tests avec base de données, parcours réel connecté.

À tester avant fusion : comptes pompiste, pompiste avec ouverture/clôture, gérant ; aperçu et clôture (en ligne et hors ligne) ; liste, détail, ventes et « Mon rapport ».
À contrôler ensuite (non traité) : /my-day, /reports/eod*, /reports/reconciliation, /risk/shifts, vues multistations, export des quarts, historiques compteurs/pompes/cuves.
