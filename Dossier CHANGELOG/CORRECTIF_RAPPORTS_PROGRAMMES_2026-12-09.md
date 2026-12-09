# Correctif — Rapports programmés (`src/scheduled_reports.js`)

Environnement : PostgreSQL 18, Node.js, localhost.

## Corrigé
1. **Digest direction quotidien vide** : le préréglage enregistrait `direction_digest` / `alerts_summary`, types inconnus de `buildDigest`. Le préréglage utilise maintenant `financial_summary`, `stock_summary`, `operational_alerts`, et les anciennes programmations déjà en base sont converties à l'envoi (`normalizeReportTypes`).
2. **Période financière** : plus de « mois précédent » systématique. Quotidien = aujourd'hui, hebdomadaire = 7 derniers jours, date unique = 30 derniers jours, mensuel = mois précédent (`reportWindow`).
3. **Doublons chaque minute** : si l'application réussit et l'e-mail échoue, l'échéance avance quand même et l'erreur est notée dans `last_error`. Si aucun canal n'aboutit, nouvelle tentative dans 15 minutes (au lieu de chaque minute).
4. **Messagerie** : une seule conversation par programmation (réutilisée), et tous les destinataires, y compris le premier, reçoivent le message comme non lu.

## À vérifier chez vous (non testé sur PostgreSQL)
- Le test `test/scheduled-reports-unit.js` utilise des bouchons : aucune vraie base n'a servi.
- Réutilisation de la conversation : si une conversation est supprimée, vérifier qu'un nouvel envoi en recrée une.
- Insertion de `message_states` pour le premier destinataire : vérifier l'affichage du compteur de non lus.

## Reste à faire (hors de ce correctif)
- Règles de notification : joindre le vrai contenu des rapports choisis ; brancher les déclencheurs « modification » et « approbation ».
- Alertes : confirmer l'anti-doublon de `sendSystemAlert` et les types d'alertes non scannés.
