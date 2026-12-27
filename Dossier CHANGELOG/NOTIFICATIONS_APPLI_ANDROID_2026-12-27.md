# Application Android : « Notifications non supportées par ce navigateur » (2026-12-27)
Cause : l'APK affiche le site dans une vue web sans notifications « navigateur ». L'application a ses propres notifications (`AlertsWorker`, réglages natifs).
Correction (`public/ext-push.js`) : dans l'application, l'entrée du menu s'appelle « Notifications du téléphone » et ouvre les réglages de l'application. Navigateur : inchangé. Aucun nouvel APK.
Vérifié : navigateur avec pont Android simulé ; pas testé sur un vrai téléphone.
Limites de l'APK (non modifiées) : contrôle toutes les 15 min environ ; alertes de stock, factures, fiscal et quart trop longtemps ouvert selon les droits ; pas les messages de la messagerie.
