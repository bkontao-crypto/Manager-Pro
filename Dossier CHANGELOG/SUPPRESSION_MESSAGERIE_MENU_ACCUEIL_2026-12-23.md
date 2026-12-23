# Suppression dans la messagerie et menu de l'accueil sur téléphone — 2026-12-23

- Demande : l'icône « Supprimer » ne fonctionne pas ; sur téléphone, les onglets de l'accueil public dans un menu à droite.
- Messagerie : panne non reproduite en local (ordinateur et téléphone simulé). La confirmation native du navigateur, seule étape pouvant échouer sans message, est remplacée par la fenêtre de l'application (message, discussion, sélection).
- Accueil : un en-tête personnalisé sans menu ☰ réglé reçoit un menu à droite sous 600 px (affichage seul, contenu enregistré inchangé). Le panneau s'ouvre sur le côté droit.
- Fichiers : `public/ext-messaging.js`, `public/home-core.js`, fichiers générés par `npm run build`.
- Tests : `npm test` sur PostgreSQL 16 local, 9 fichiers sur 10 ; `test/ui.js` échoue (3 vérifications), comme sans ces changements. `messaging-bell-opens-unread-static` échoue aussi sans ces changements. Contraste, budget, fichiers générés : OK. Essais Chrome : suppression d'un message et d'une discussion, menu à 390 et 320 px (accueil d'origine et accueil personnalisé simulé).
- Non vérifié : l'accueil réellement enregistré sur le site, un vrai téléphone, l'application Android.
- Branche : `fix/supprimer-messagerie-menu-accueil` (base `1b76c7b`). Fusion et déploiement : à constater sur GitHub et Render.
- Retour arrière : revert du commit de fusion.
