# Correctif — Règles de notification : pièces jointes

Environnement : PostgreSQL 18, Node.js, localhost.
Branche : `feat/pieces-jointes-regles` (basée sur `feat/declencheurs-regles`).

## Ajout
L'option « joindre les rapports » d'une règle de notification est maintenant prise en compte :
- l'e-mail contient **un fichier texte par rapport** (`ventes_2026-12-10.txt`, etc.), encodé en UTF-8, avec le contenu complet du rapport (jusqu'à 200 000 caractères) ;
- le corps de l'e-mail ne répète plus le contenu : il indique que le détail est joint ;
- le message interne de l'application garde le texte du rapport (tronqué à 2 500 caractères par rapport) ;
- un rapport en erreur n'est pas joint ; si aucun rapport n'est disponible, le texte reste dans le corps de l'e-mail ;
- sans l'option, rien ne change.

`report_content.js` expose `buildRuleReportParts` (une entrée par rapport) et `joinParts`.

## À vérifier chez vous (non testé avec un vrai serveur SMTP)
- Cocher l'option sur une règle, utiliser « Tester », et ouvrir l'e-mail reçu : les fichiers `.txt` doivent s'ouvrir avec les accents corrects.
- Les pièces jointes ne concernent que l'e-mail : l'option est sans effet sur le canal Application.

## Reste à faire
- Formats PDF ou Excel pour les pièces jointes (le module de documents existe, mais n'est pas encore utilisé ici).
- Rapports sans événement associé : fin de journée, journal d'audit, alertes opérationnelles.
- Envoi hebdomadaire : toujours fixé au lundi.
