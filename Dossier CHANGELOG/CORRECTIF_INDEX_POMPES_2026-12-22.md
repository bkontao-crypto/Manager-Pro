# Correction d'index et index initial des pompes (2026-12-22)

- Correction d'index : échouait avec « Référence invalide » (`counter_events.performed_by` pointait vers les employés). Migration 129 : pointe vers les utilisateurs.
- Création de pompe : champ « index initial » pour chaque compteur ; aussi à l'ajout d'un 2e compteur via « Modifier ».
- Vérifié : PostgreSQL 16 local, navigateur 390 px (création puis correction). 8 tests statiques échouent à l'identique avant et après. Non essayé en production.
