# Facture de carburant : compteur et personne qui a servi (2026-12-30)

## Problème
Facture de carburant validée sans quart ouvert : le stock baissait, pas l'index du compteur. Au quart suivant, les mêmes litres sortaient une seconde fois et un faux manquant était imputé à l'employé (30 L : 24 000 F dans l'essai).

## Changements
- Validation : choix de la pompe, puis du compteur (obligatoire hors quart si la pompe en a plusieurs pour ce carburant).
- Validation : « Qui a servi ? » (employés actifs et comptes sans fiche employé, gérant compris). Affiché sur la facture, le PDF et le journal d'audit. Ne change pas l'employé responsable de la caisse ni du quart.
- Hors quart : l'index du compteur choisi avance des litres facturés.
- Annulation de la facture : l'index est rétabli, sauf si le compteur a été relevé ou corrigé depuis (signalé dans les notes).
- Annulation d'un quart : les litres facturés hors quart restent au compteur.
- Migration 139 : deux colonnes ajoutées à `invoices` (`counter_advance`, `served_by`). Aucune donnée modifiée.

## Limite
Les factures hors quart validées avant cette correction ne sont pas reprises.

## Vérifications
17 tests d'intégration et 232 tests statiques/unitaires ; essai de l'écran dans un navigateur (format téléphone).
