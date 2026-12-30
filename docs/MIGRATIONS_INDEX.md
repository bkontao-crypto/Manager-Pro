# Index des migrations — Station Manager Pro v21
> Vérification du dépôt le 2026-12-27 : cet index est historique et sa ligne « dernière 093 » n'est plus à jour. Les migrations 135 et `136_fcm_tokens.sql` existent. Les migrations `140_supabase_storage.sql` et `141_stored_files_rls.sql` sont sur `feat/supabase-storage-test` et n'ont été appliquées qu'au projet de test isolé. Voir `docs/MIGRATIONS_RECONCILIATION_2026-12-27.md`.


Les migrations s’appliquent **dans l’ordre alphabétique des noms de fichiers** (`src/migrate.js`).  
Elles ne sont **jamais réécrites** une fois livrées. La plupart des fichiers sont idempotents (`IF NOT EXISTS`, `ON CONFLICT`, `ADD COLUMN IF NOT EXISTS`). Ce n'est pas le cas de `001_initial.sql` (`CREATE TABLE` simple) : il ne doit être exécuté qu'une fois, ce que garantit `schema_migrations` (vérifié le 2026-11-20 : second passage sur PostgreSQL 16, seul `001_initial.sql` échoue, les autres réussissent).

## Doublons de préfixe connus (ordre alphabétique réel)

| Préfixe | Fichiers (ordre d’exécution) |
|---------|------------------------------|
| 027 | `027_prompt_consolide_2026-10-07.sql` puis `027_purchase_operation_idempotency.sql` |
| 040 | `040_backup_log_operation_types.sql` puis `040_platform_report_export_preferences.sql` |
| 059 | `059_audited_client_reset_closed_shifts.sql` puis `059_restore_client_admin_fiscal_permission.sql` |

## Gaps (numéros absents, volontairement non réutilisés)

- 056
- 067, 068, 069

## Plage actuelle

- Première : `001_initial.sql`
- Dernière : `093_employees_updated_at.sql`

## Règle : un numéro = un fichier

- Chaque nouvelle migration prend le **numéro suivant, unique et strictement croissant** (après 093 : 094, 095…).
- Les doublons 027, 040 et 059 sont historiques : ils restent tels quels (déjà appliqués en production, jamais renommés). Aucun autre doublon n'est toléré.
- Les numéros absents (056, 067 à 069) ne sont pas réutilisés.
- Le test `npm run test:migration-numbering` (`test/migration-numbering-static.js`) refuse tout nouveau doublon, tout nom hors format `NNN_nom.sql` et tout numéro non croissant après 091.

## Sécurité du lanceur

- Table `schema_migrations` obligatoire.
- Si des données existent et que des migrations sont en attente → **sauvegarde obligatoire** avant application.
- `--no-backup` interdit dès que la base contient des données.
- Fail-closed si `schema_migrations` est vide alors que des tables métier existent.

Ne pas renommer les fichiers déjà appliqués en production. Pour clarifier un futur lot, utiliser des numéros strictement croissants et uniques (ex. 078, 079…).

- `079_comptabilite.sql` — Comptabilité OHADA : plan comptable, exercices, écritures manuelles, immobilisations, permissions `accounting.*` (non destructif, idempotent).
- `124_qr_codes_scan_pompes.sql` — Scan QR des pompes : tables `qr_codes` (un QR actif par compteur, jeton opaque), `qr_scans` (session de scan, 15 min, usage unique), `qr_events` (journal en ajout seul), permission `qr.manage` (ADMIN, GERANT). Additive et rejouable ; retour arrière : voir `docs/SCAN_QR_POMPES_TECHNIQUE.md`.
- `126_index_reports_ledger.sql` — Performance : index `reports (shift_id, kind)` et `customer_ledger (station_id, kind, occurred_at)` ; additif, idempotent, réversible par `DROP INDEX IF EXISTS` (audit `docs/audit/AUDIT_INDEX_SQL_2026-11-24.md`).


## Mise à jour 2026-12-29 — migration 139 (branche de test uniquement)

- Ajout de `142_storage_attachments.sql` pour permettre aux pièces jointes achats et justificatifs dépenses d'utiliser les références `stored_files`.
- Migration 139 additive : les anciens octets BYTEA restent intacts ; nouvelles références externes stockées dans `storage_ref`.
- Le test d'inventaire `test/supabase-storage-migration.js` a été mis à jour pour reconnaître 139 et vérifier ses deux contraintes de cohérence.
- Cette migration n'a été exécutée que sur des tables synthétiques PostgreSQL jetables via le workflow de test ; aucune base réelle n'a été modifiée.


## Mise à jour 2026-12-29 — migration 140 (branche de test uniquement)

- Ajout de `143_messaging_storage.sql` : conserve les anciennes pièces jointes référencées par `file_path`, ajoute `storage_ref` pour les nouveaux fichiers et étend les types MIME / taille de `stored_files` à la limite historique de messagerie (10 Mio).
- Les tables de messagerie ne sont modifiées qu'en test PostgreSQL jetable ; aucun schéma réel n'a été migré.
