# Correctif — Déclencheurs « modification » et « approbation » des règles de notification

Environnement : PostgreSQL 18, Node.js, localhost.
Branche : `feat/declencheurs-regles` (basée sur `main`, après fusion des demandes n° 46 et n° 47).

## Ajout
Nouveau module `src/rule_events.js`, branché sur le journal d'activité (`activity_log.js`) : après chaque écriture réussie, il déclenche les règles actives correspondantes. Il ne bloque jamais l'opération métier.

| Événement dans l'application | Déclencheur de la règle | Rapport |
|---|---|---|
| Validation électronique d'un rapport financier : statut « Préparé » | création | selon le type (ventes, caisses, dépenses, stocks, personnel, créances, autres = situation financière) |
| … statut « Vérifié » ou « Contesté » (motif joint, 200 caractères max.) | modification | idem |
| … statut « Approuvé » | approbation | idem |
| Facture client émise | création | Facturation clients |
| Facture payée, annulée ou modifiée | modification | Facturation clients |
| Nouvelle dépense | création | Dépenses |
| Vente réaffectée dans un quart | modification | Quarts de service |

La clôture de quart (création, rapport « Quarts de service ») fonctionnait déjà.

## Aussi corrigé
- Une règle liée à une station ne se déclenche plus pour les événements d'une autre station (`fireNotificationRules` accepte `stationId`). Une règle sans station reste valable pour tout le compte.

## À vérifier chez vous (non testé sur PostgreSQL)
- Le test `test/rule-events-unit.js` utilise des bouchons.
- Créer une règle « Sur approbation » sur le rapport « Ventes », puis approuver le rapport « Ventes et encaissements » dans Finance : la notification doit arriver avec le contenu du rapport.
- Le Super Admin ne déclenche rien (comptes clients uniquement).

## Reste à faire
- Pièces jointes : l'option « joindre les rapports » est toujours sans effet.
- Rapports sans événement associé : fin de journée, journal d'audit, synthèse du personnel (hors validation financière), alertes opérationnelles. Ils restent utilisables en envoi planifié.
- Envoi hebdomadaire : toujours fixé au lundi.
