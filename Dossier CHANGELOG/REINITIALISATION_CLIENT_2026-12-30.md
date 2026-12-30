# Réinitialisation et restauration d'un client (2026-12-30)

Constat : la réinitialisation était refusée (409) dès que le client avait un journal protégé ; la restauration était bloquée par les quarts clôturés, les colonnes calculées et les listes JSON.

- `audit_logs`, `user_activity_log`, `qr_events` : jamais effacés ni réécrits.
- Restauration : quarts clôturés réinsérés puis reclôturés dans la même transaction ; stock et présences remis aux valeurs de la sauvegarde.
- Aucune migration, aucune règle de base modifiée.
- Test : `npm run test:client-reset` (base locale de test uniquement).

Les deux actions restent désactivées par défaut (`CLIENT_RESET_ENABLED`, `CLIENT_RESTORE_ENABLED`).
