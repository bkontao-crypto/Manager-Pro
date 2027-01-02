# Décisions 9, 11, 13 et 14 — 02/01/2027

- 9 : renouvellement de licence réservé à l'administrateur local (routes `/me/license/renewal-request` et `/license/renewal-request`, plus les boutons). L'assertion « pas de restriction de rôle » du test messagerie est retirée.
- 11 : suppression du réglage de tableau de bord par client (3 routes, onglet de la fiche client, test dédié). La table `client_dashboard_configs` est conservée (décision à prendre).
- 13 : suppression de `ext-fiscal-admin.js`. Les routes serveur fiscales sont conservées.
- 14 : suppression des fonctions sans appelant ; bouton « Ticket » ajouté dans la liste des ventes ; menu horizontal (jamais activable) retiré avec son style.
- Conservés : `smpHrModsReset` (utilisé par un test), `__mpScanHandler` (scan Android), `editBackupEmails` (voir ci-dessous).
- `editBackupEmails` non branché : `resolveBackupRecipients` lit `app_settings` avant `settings` ; la ligne `app_settings` existe toujours, donc l'adresse saisie ne serait jamais lue. À décider.
- Routes sans écran ajoutées aux exceptions de `links-audit` : fiscal (4) et `/messaging/send-document`.

Vérifié : `npm test`, tests static/unit/harness/ui-shell, `test/pointage.js`, `npm audit` (0), navigateur (administrateur, superviseur, Super Admin).
