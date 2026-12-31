# Correctif — notifications et discussions système centralisées

Date : 2026-12-31  
Branche : `fix/messaging-notification-deduplication`  
Base : `feat/supabase-storage-test`  
Statut : code poussé sur branche dédiée ; validation CI/runtime en attente.

## Modifications

- `src/messaging.js` : les notifications système réutilisent désormais une discussion existante du même client, du même type (`system_kind`) et de la même cohorte exacte de destinataires.
- Un verrou transactionnel PostgreSQL advisory sérialise la recherche/création afin d'éviter les discussions concurrentes en double.
- Les messages suivants sont ajoutés à la discussion existante ; aucun historique n'est supprimé.
- Les groupes de destinataires différents restent isolés : un utilisateur ajouté plus tard ne reçoit pas rétroactivement l'historique d'une autre cohorte.
- `sendSystemAlert` ne déclenche plus deux notifications temps réel pour le même message : l'émission est centralisée dans `createSystemConversation`.
- `public/ext-shell.js` : fermer un toast de message demande maintenant au serveur de marquer ce message comme lu. En cas d'échec de l'API, l'élément reste non lu et peut être reproposé.
- La réception temps réel ignore un message déjà vu ou actuellement affiché.
- Ajout du test statique `test/messaging-system-conversation-reuse-static.js` et de la commande `npm run test:messaging-system-conversation-reuse`.

## Limites et précautions

- Les anciennes discussions système déjà créées ne sont pas fusionnées ni supprimées par ce correctif. Les nouveaux messages réutilisent les discussions existantes correspondantes ; l'historique ancien est conservé.
- La réutilisation est faite par client + type + titre + cohorte exacte de destinataires. Cette règle évite de mélanger les droits d'accès entre groupes de destinataires.
- Les tests statiques sont ajoutés mais n'ont pas encore été exécutés dans cet environnement. Une validation CI, un test PostgreSQL jetable de concurrence et une vérification navigateur restent nécessaires.
- Aucune migration SQL n'est ajoutée.
- Aucune base réelle, aucun stockage Supabase, aucune donnée client, aucun déploiement Render et aucune branche `main` ne sont modifiés.

## À faire avant fusion

1. Exécuter le nouveau test statique et les tests messagerie existants.
2. Vérifier `npm test` et la CI complète ; distinguer les échecs préexistants de ceux introduits par cette branche.
3. Tester avec PostgreSQL jetable deux notifications simultanées de même type et mêmes destinataires : une seule discussion doit être créée.
4. Tester deux cohortes distinctes : aucune fuite d'historique entre destinataires.
5. Tester fermeture du toast, lecture depuis la messagerie, rechargement et reconnexion.
6. Vérifier les alertes et messages dans navigateur mobile et ordinateur.
7. Faire vérifier le résultat avant toute fusion.
