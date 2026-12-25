# Pompes sans employé masquées (2026-12-25)

- Quart en cours, clôture (aussi hors ligne) et rapport : une pompe sans employé et sans vente n est plus affichée ; son index final reste égal à l initial.
- Exceptions : pompe sans employé mais avec une vente (affichée) ; aucune pompe attribuée sur le quart (toutes affichées).
- Testé dans Chrome à 390 px (PostgreSQL 16 local). Aucune migration.
- Ouverture de quart : au moins un employé affecté est obligatoire (écran et serveur). Un employé peut tenir 1 ou 2 pompes (règle inchangée, confirmée par le propriétaire).
