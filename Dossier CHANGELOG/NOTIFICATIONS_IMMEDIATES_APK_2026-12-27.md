# Notifications immédiates dans l'APK Android — 2026-12-27

Demande du propriétaire : les messages arrivent tout de suite sur le téléphone, application fermée.

## Réalisé
- Migration `136_fcm_tokens.sql` (nouvelle table, aucune donnée existante touchée).
- `src/fcm.js` : réglages publics et inscription du téléphone (compte connecté, sans station), envoi Firebase HTTP v1, purge des jetons périmés.
- `src/realtime.js` : chaque message est envoyé aux téléphones des destinataires (jamais à l'expéditeur, jamais pour une suppression).
  Texte identique aux notifications navigateur : message privé = texte générique.
- APK 1.2.0 (versionCode 3) : Firebase Messaging, canal « Messages », désinscription à la déconnexion ou si les notifications sont coupées.

## Activation (propriétaire)
1. console.firebase.google.com : créer un projet (offre gratuite), ajouter une application Android `com.managepro.app.debug`.
2. Télécharger `google-services.json` ; Paramètres > Comptes de service > Générer une nouvelle clé privée.
3. Render > Environment : `FCM_GOOGLE_SERVICES` = contenu du 1er fichier, `FCM_SERVICE_ACCOUNT` = contenu de la clé (SECRET : jamais dans le dépôt ni dans une discussion).
Aucune recompilation nécessaire après activation.

## Vérifications
- `node test/fcm-unit.js` : réglages, signature, envoi, purge, anti-rafale, destinataires.
- Routes testées en local : compte de station et Super Admin ; 401 sans connexion.
- `test/all.js` : mêmes 4 échecs qu'avant (ui, client-permanent-delete, station-refs et gaps-space, ces deux derniers par limite de connexion).

## Non vérifié
- Envoi réel par Google et réception sur un téléphone.

## Retour arrière
Retirer les deux variables sur Render désactive l'envoi ; sinon annuler la fusion (la table peut rester, inutilisée).
