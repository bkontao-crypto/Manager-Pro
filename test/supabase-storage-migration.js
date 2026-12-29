'use strict';
// Inventaire non destructif : ce test n'applique aucune migration.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'migrations');
const names = fs.readdirSync(dir).filter(n => n.endsWith('.sql')).sort();
assert.ok(names.length, 'Aucun fichier de migration trouvé');
const invalid = names.filter(n => !/^\d{3}_[a-z0-9_.-]+\.sql$/i.test(n));
assert.deepStrictEqual(invalid, [], 'Noms de migration non conformes : ' + invalid.join(', '));
const nums = names.map(n => Number(n.slice(0, 3)));
const counts = new Map();
for (const n of nums) counts.set(n, (counts.get(n) || 0) + 1);
const duplicates = [...counts].filter(([, count]) => count > 1).map(([n]) => String(n).padStart(3, '0'));
assert.deepStrictEqual(duplicates.sort(), ['027', '040', '059'], 'Les doublons historiques ont changé : ' + duplicates.join(', '));
assert.ok(fs.existsSync(path.join(dir, '135_pointage_presences.sql')), 'Migration 135 absente');
assert.ok(fs.existsSync(path.join(dir, '136_fcm_tokens.sql')), 'Migration 136 FCM déjà fusionnée absente');
assert.ok(!fs.existsSync(path.join(dir, '136_supabase_storage.sql')), 'Conflit : la migration Storage ne doit pas réutiliser le numéro 136');
const storageMigration = path.join(dir, '137_supabase_storage.sql');
const rlsMigration = path.join(dir, '138_stored_files_rls.sql');
assert.ok(fs.existsSync(storageMigration), 'Migration 137 de préparation absente');
const sql = fs.readFileSync(storageMigration, 'utf8');
for (const token of ['ALTER COLUMN content DROP NOT NULL', "DEFAULT 'postgres'", 'storage_provider', 'sha256', 'stored_files_storage_location_check']) {
  assert.ok(sql.includes(token), 'Élément de migration manquant : ' + token);
}
assert.ok(fs.existsSync(rlsMigration), 'Migration 138 de protection RLS absente');
const rlsSql = fs.readFileSync(rlsMigration, 'utf8');
for (const token of ['ENABLE ROW LEVEL SECURITY', 'REVOKE ALL PRIVILEGES', 'anon, authenticated']) {
  assert.ok(rlsSql.includes(token), 'Élément de sécurité RLS manquant : ' + token);
}
assert.ok(fs.existsSync(path.join(dir, '139_storage_attachments.sql')), 'Migration 139 des pièces jointes absente');
const attachmentsSql = fs.readFileSync(path.join(dir, '139_storage_attachments.sql'), 'utf8');
for (const token of ['purchase_attachments_storage_location_check', 'expense_receipts_storage_location_check', 'ALTER COLUMN data DROP NOT NULL']) {
  assert.ok(attachmentsSql.includes(token), 'Élément de migration 139 manquant : ' + token);
}
assert.ok(fs.existsSync(path.join(dir, '140_messaging_storage.sql')), 'Migration 140 de la messagerie absente');
const messagingSql = fs.readFileSync(path.join(dir, '140_messaging_storage.sql'), 'utf8');
for (const token of ['message_attachments_storage_location_check', '10485760', 'ALTER COLUMN file_path DROP NOT NULL']) {
  assert.ok(messagingSql.includes(token), 'Élément de migration 140 manquant : ' + token);
}
assert.ok(fs.existsSync(path.join(dir, '141_storage_deletion_outbox.sql')), 'Migration 141 de file de suppression Storage absente');
const outboxSql = fs.readFileSync(path.join(dir, '141_storage_deletion_outbox.sql'), 'utf8');
for (const token of ['storage_deletion_outbox', 'project_url', 'last_error', 'REVOKE ALL ON TABLE', 'REVOKE ALL ON SEQUENCE']) {
  assert.ok(outboxSql.includes(token), 'Élément de sécurité migration 141 manquant : ' + token);
}
assert.ok(fs.existsSync(path.join(dir, '142_storage_migration_journal.sql')), 'Migration 142 du journal de migration absente');
assert.ok(!names.some(n => Number(n.slice(0, 3)) > 142), 'Un numéro supérieur à 142 est présent : réconcilier avant de continuer');
console.log('Inventaire migrations : ' + names.length + ' fichiers ; migrations 137 à 142 présentes.');
console.log('Aucune migration exécutée sur une base.');
