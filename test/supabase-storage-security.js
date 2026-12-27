'use strict';
// Garde-fous statiques de sécurité ; les tests HTTP d'autorisation seront ajoutés avec l'adaptateur.
const assert = require('assert');
const fs = require('fs');
const source = fs.readFileSync('src/files.js', 'utf8');
const messaging = fs.readFileSync('src/messaging.js', 'utf8');
const checks = [
  ['aucune clé Supabase privilégiée codée en dur', !/(service_role|sb_secret_[A-Za-z0-9_-]{12,})/.test(source)],
  ['les secrets ne doivent pas être exposés au frontend', !/public\/(?:app|ext)[^\n]*SUPABASE_SERVICE_ROLE_KEY/.test(source)],
  ['la messagerie garde la validation d'appartenance', /isMember\(/.test(messaging)],
  ['la messagerie garde la séparation client', /client_id/.test(messaging)],
  ['aucun bucket public ne doit être configuré par défaut', !/public\s*:\s*true/.test(source)],
];
let failed = 0;
for (const [name, ok] of checks) { console.log((ok ? 'OK' : 'FAIL') + ' - ' + name); if (!ok) failed++; }
console.log(`${checks.length - failed}/${checks.length} contrôles réussis`);
if (failed) process.exit(1);
