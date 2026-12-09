# Correctif — Règles de notification : contenu réel des rapports

Environnement : PostgreSQL 18, Node.js, localhost.
Branche : `fix/regles-notification` (basée sur `fix/rapports-programmes`).

## Corrigé
1. **Le message contient maintenant les rapports choisis**, et plus seulement leurs noms. Nouveau module `src/report_content.js`, un constructeur par rapport du catalogue : digest direction, fin de journée, rapprochement de caisse, ventes, stocks, dépenses, situation financière, alertes opérationnelles, synthèse stocks, synthèse personnel, quarts, facturation clients, journal d'audit.
2. **Un rapport en erreur n'empêche pas les autres** : il est remplacé par une ligne « momentanément indisponible ». Taille limitée (2 500 caractères par rapport, 9 000 au total).
3. **Période selon la périodicité** : quotidien/événement = aujourd'hui, hebdomadaire = 7 jours, trimestriel/semestriel/annuel = période précédente complète (`reportWindow` étendu).
4. **Déclenchement par événement** : seul le rapport qui a déclenché l'événement est envoyé (et non tous ceux de la règle).
5. **Droits** : créer ou modifier une règle exige le droit de consulter les données du rapport (finance, stock, RH), comme pour les rapports programmés.
6. L'ancienne synthèse générique (ventes du jour, quarts ouverts, stock bas) n'est plus ajoutée à chaque envoi planifié : elle correspond au rapport « Digest direction ».

## À vérifier chez vous (non testé sur PostgreSQL)
- Le test `test/notification-rules-content-unit.js` utilise des bouchons : les requêtes SQL n'ont pas été exécutées sur une vraie base.
- Utiliser le bouton « Tester » d'une règle pour chaque rapport et vérifier chiffres et noms de colonnes.
- Droits : un administrateur sans `report.view` ni droit finance/stock/RH ne pourra plus choisir les rapports correspondants.

## Reste à faire
- Pièces jointes : l'option « joindre les rapports » est toujours enregistrée mais sans effet.
- Déclencheurs « modification » et « approbation » : jamais appelés (seule la clôture de quart déclenche aujourd'hui).
- Rapprochement : limité aux écarts de caisse et anomalies ; le détail pompes/compteurs reste dans l'écran Rapports.
- Envoi hebdomadaire : toujours fixé au lundi.
