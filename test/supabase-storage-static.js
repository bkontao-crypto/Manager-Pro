'use strict';
// Garde-fous de compatibilité à préserver pendant la future migration vers Storage.
const assert = require('assert');
const fs = require('fs');
const files = fs.readFileSync('src/files.js', 'utf8');
const messaging = fs.readFileSync('src/messaging.js', 'utf8');
const purchase = fs.readFileSync('src/purchase_orders.js', 'utf8');
const extras = fs.readFileSync('src/manager_extras.js', 'utf8');
const report = fs.readFileSync('src/usage_report.js', 'utf8');
const adapter = fs.readFileSync('src/supabase_storage.js', 'utf8');
const checks = [
  ['références historiques stockées sous stored_files conservées', /stored_files:/.test(files)],
  ['lecture du contenu PostgreSQL historique conservée', /SELECT content FROM stored_files WHERE id=\$1/.test(files)],
  ['identifiants historiques UUID validés', /\[0-9a-f-\]\{36\}/i.test(files)],
  ['contrôle de signature réelle des fichiers conservé', /function sniff\(/.test(files) && /%PDF-/.test(files) && /WEBP/.test(files)],
  ['limite historique de 2 Mio conservée', /MAX\s*=\s*2\s*\*\s*1024\s*\*\s*1024/.test(files)],
  ['chemins historiques confinés au répertoire uploads', /p\.startsWith\(root\s*\+\s*path\.sep\)/.test(files)],
  ['contrôle contractuel des pièces jointes messagerie conservé', /async function requireAttachments/.test(messaging) && /messaging_attachments/.test(messaging)],
  ['contrôle d’appartenance aux conversations conservé', /async function isMember/.test(messaging) && /conversation_members/.test(messaging)],
  ['isolation client de la messagerie conservée', /client_id/.test(messaging)],
  ['pièces jointes des achats conservées dans leur circuit métier', /purchase_attachments/.test(purchase)],
  ['justificatifs de dépenses conservés dans leur circuit métier', /expense_receipts/.test(extras)],
  ['rapport d’utilisation toujours réservé au Superadmin', /needPrincipal/.test(report)],
  ['adaptateur serveur utilise une clé de service depuis l’environnement', /SUPABASE_SERVICE_ROLE_KEY/.test(adapter) && !/service_role\\s*[:=]\\s*['\"][^'\"]+['\"]/.test(adapter)],
  ['téléchargement passe par la route authentifiée du bucket privé', /authenticated\\//.test(adapter)],
  ['chemin Storage refuse la traversée de répertoire', /part === '\.\.'/ .test(adapter)],
];
let failed = 0;
for (const [name, ok] of checks) { console.log((ok ? 'OK' : 'FAIL') + ' - ' + name); if (!ok) failed++; }
console.log(`${checks.length - failed}/${checks.length} contrôles réussis`);
if (failed) process.exit(1);
