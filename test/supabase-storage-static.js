'use strict';
const assert = require('assert');
const fs = require('fs');
const files = fs.readFileSync('src/files.js', 'utf8');
const messaging = fs.readFileSync('src/messaging.js', 'utf8');
const purchase = fs.readFileSync('src/purchase_orders.js', 'utf8');
const extras = fs.readFileSync('src/manager_extras.js', 'utf8');
const report = fs.readFileSync('src/usage_report.js', 'utf8');
const adapter = fs.readFileSync('src/supabase_storage.js', 'utf8');
const migration = fs.readFileSync('migrations/136_supabase_storage.sql', 'utf8');
const checks = [
  ['références historiques stored_files conservées', files.includes('stored_files:')],
  ['lecture PostgreSQL historique conservée', files.includes('SELECT content FROM stored_files WHERE id=$1')],
  ['validation UUID historique conservée', files.includes('/^[0-9a-f-]{36}$/i')],
  ['signature réelle PNG/JPEG/WebP/PDF conservée', files.includes('function sniff') && files.includes('%PDF-') && files.includes('WEBP')],
  ['limite historique de 2 Mio conservée', files.includes('2 * 1024 * 1024')],
  ['chemins historiques confinés à UPLOAD_DIR', files.includes('p.startsWith(root + path.sep)')],
  ['contrôle contractuel des pièces jointes messagerie conservé', messaging.includes('requireAttachments') && messaging.includes('messaging_attachments')],
  ['contrôle de membre de conversation conservé', messaging.includes('function isMember') && messaging.includes('conversation_members')],
  ['isolation client de la messagerie conservée', messaging.includes('client_id')],
  ['circuit des pièces jointes achats conservé', purchase.includes('purchase_attachments')],
  ['circuit des justificatifs dépenses conservé', extras.includes('expense_receipts')],
  ['rapport d’utilisation réservé au Superadmin', report.includes('needPrincipal')],
  ['clé de service lue uniquement depuis la configuration serveur', adapter.includes('SUPABASE_SERVICE_ROLE_KEY')],
  ['téléchargement via route authentifiée du bucket', adapter.includes("authenticated/'")],
  ['protection contre la traversée de répertoire', adapter.includes("part === '..'")],\n  ['vérification du caractère privé du bucket distant', adapter.includes('bucket.public !== false')],\n  ['lecture et suppression préservent les objets même si les nouvelles écritures sont coupées', files.includes('storage.isConfigured()')],
  ['intégrité de taille et SHA-256 vérifiée à la lecture', files.includes('storage.sha256(bytes) !== row.sha256') && files.includes('bytes.length !== Number(row.file_size)')],
  ['migration conserve les anciennes données PostgreSQL', migration.includes("DEFAULT 'postgres'") && migration.includes('ALTER COLUMN content DROP NOT NULL')],
  ['migration impose la cohérence emplacement/contenu', migration.includes('stored_files_storage_location_check')]
];
let failed = 0;
for (const [name, ok] of checks) { console.log((ok ? 'OK' : 'FAIL') + ' - ' + name); if (!ok) failed++; }
console.log((checks.length - failed) + '/' + checks.length + ' contrôles réussis');
if (failed) process.exit(1);
