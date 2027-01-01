# Rappel de saisie des ventes — 2027-01-01

Demande du propriétaire : rappel quotidien programmable, reçu même application fermée. Choix validé : seulement si aucune vente n'est enregistrée ce jour-là dans la station.

## Réalisé
- Règles de notification : déclencheur « Rappel de saisie des ventes » (message, heure, jours, station ou toutes, destinataires).
- Vente comptée : ligne de vente non annulée du jour, ou carburant relevé aux compteurs d'un quart clôturé ce jour. Jour et heure en UTC (heure de Bamako).
- Chaque destinataire n'est averti que pour ses stations. Les e-mails ajoutés à la main reçoivent la liste complète.
- Migration `149_rappel_saisie_ventes.sql` (colonne `weekdays`, nouveau déclencheur). Aucune règle créée automatiquement.

## Vérifié
- `npm test` : 16 suites existantes réussies ; `test/sales-reminder.js` (ajouté à la suite) réussi.
- Formulaire essayé dans Chromium : enregistrement correct.

## Non vérifié
- Réception réelle sur un téléphone, application fermée.

## Retour arrière
Désactiver les règles, puis annuler la fusion (la colonne et la contrainte peuvent rester ; supprimer les règles `sales_reminder` n'est pas nécessaire : l'ancien code les ignore).

## Mise en ligne
PR #139 fusionnée (`307eab4`), Render `live` le 2027-01-01 à 03:49 UTC, migration 149 appliquée (vérifiée dans Supabase).
