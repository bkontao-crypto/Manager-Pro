# Règles de paie propres à chaque station (2026-12-29)
- Faille : un client pouvait confirmer, activer ou désactiver des règles communes à tous (rubriques, ITS, INPS, AMO, charges).
- Décision du propriétaire : copie propre à la station à la première modification.
- Migration `138_regles_paie_par_station.sql`, module `src/payroll_scope.js`, `src/hr.js`.
- Test `test/payroll-isolation.js`, inclus dans `npm test` (16 suites réussies sur base locale).
- Non corrigé automatiquement : les règles communes déjà modifiées en production (requête de lecture seule fournie au propriétaire).
