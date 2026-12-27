'use strict';
// Vérifie les garde-fous historiques avant de développer l'adaptateur Supabase Storage.
const assert = require('assert');
const fs = require('fs');
const files = fs.readFileSync('src/files.js', 'utf8');
const messaging = fs.readFileSync('src/messaging.js', 'utf8');
const purchase = fs.readFileSync('src/purchase_orders.js', 'utf8');
const extras = fs.readFileSync('src/manager_extras.js', 'utf8');
const report = fs.readFileSync('src/usage_report.js', 'utf8');
const checks = [
  ['référence historique stored_files conservée', /stored_files:/.test(files)],
  ['lecture PostgreSQL historique encore présente', /SELECT content FROM stored_files/.test(files)],
  ['hachage crypto déjà disponible pour intégrité', /require\(['"]crypto['"]\)/.test(files)],
  ['messagerie continue à vérifier le contrat des pièces jointes', /requireAttachments/.test(messaging) && /messaging_attachments/.test(messaging)],
  ['achats restent limités à la station courante', /station_id = \$2/.test(purchase)],
  ['justificatifs dépenses restent dans le module dédié', /expense_receipts/.test(extras)),
  ['rapports PDF restent réservés au Superadmin', /needPrincipal/.test(report)],
];
let failed = 0;
for (const [name, ok] of checks) { console.log((ok ? 'OK' : 'FAIL') + ' - ' + name); if (!ok) failed++; }
console.log(`${checks.length - failed}/${checks.length} contrôles réussis`);
if (failed) process.exit(1);
