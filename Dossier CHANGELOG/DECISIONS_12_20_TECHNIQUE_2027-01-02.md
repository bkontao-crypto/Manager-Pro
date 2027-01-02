# Décisions 12, 15, 16, 20 et e-mails de sauvegarde — 02/01/2027

Accord du propriétaire le 02/01/2027.

- 8 : pompiste inchangé (noms et dettes).
- 12 : « Mon tableau de bord » et « Config. Dashboard » supprimés, avec leurs routes, le réglage `dashboard_config` et l'option `view_moidash`.
- 15 : bouton « Relier un compte existant » (`GET /employees/unlinked-accounts`, `POST /employees/:id/link-account`, droit `user.manage`, même station et même client). Le rôle du compte n'est pas modifié.
- 16 : tableau de bord : « Argent encaissé » (hors crédit) et « Ventes à crédit » (`credit_amount`).
- 20 : migration 151 (tables `license_settings`, `client_dashboard_configs`, `dashboard_widget_prefs`) ; routes fiscales d'administration et `/messaging/send-document` supprimées. `email_alert_dedupe` est conservée : elle est utilisée (alertes de quart), contrairement à ce qu'indiquait la liste.
- E-mails de sauvegarde : réglage de plateforme réservé au Super Admin (`/admin/backup-emails`) ; le réglage par station est retiré.

Vérifié en local : `npm test`, tests static/unit/harness/ui-shell, `pointage.js`, `npm audit` (0), navigateur et API (liaison, refus, e-mails). Non vérifié : envoi réel d'un e-mail.
`test/gaps-ui-dom.js` échouait déjà sur `main` (hors `npm test`), non corrigé.
