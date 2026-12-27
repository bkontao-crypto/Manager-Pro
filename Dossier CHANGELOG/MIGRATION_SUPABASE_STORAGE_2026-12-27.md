# Préparation — Supabase Storage (2026-12-27)

Statut : **en cours — branche de test uniquement**.

## Autorisation et limites

Le propriétaire autorise la préparation du code sur une nouvelle branche de test. Sont exclus : toute modification de `main`, toute migration sur la base Supabase réelle, toute modification de données réelles et tout déploiement en production.

Branche créée : `feat/supabase-storage-test`, à partir du commit `b1bdb56c067727851372823b8f5441e3d62bf5a5` de `main` après resynchronisation de l'état distant.

## Préparation engagée

- Dossier de planification et tests contractuels.
- Couverture prévue : statique, unitaire, intégration, sécurité, compatibilité/migration.
- Aucun code de production ni fichier SQL de migration ajouté à cette étape.

## Constats à traiter

- L'API actuelle `src/files.js` stocke les octets dans `stored_files.content` et lit aussi les chemins historiques sous `UPLOAD_DIR`.
- Messagerie, achats, justificatifs de dépenses et rapports ont des circuits de stockage distincts et des limites/types spécifiques.
- Les règles d'accès existantes (JWT/permissions, client, station, membre de conversation et contrat) doivent être conservées.
- L'inventaire runtime du disque Render et des sauvegardes reste nécessaire.
- Les documents de numérotation sont incohérents (093 / 103 / 135). Aucun nouveau numéro ne doit être choisi avant réconciliation.

## Résultats des tests

À compléter après création et exécution réelle des tests. Aucun test n'est déclaré réussi à ce stade.
