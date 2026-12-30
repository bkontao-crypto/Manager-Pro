'use strict';
const assert = require('assert');
const fs = require('fs');
const adapter = fs.readFileSync('src/supabase_storage.js', 'utf8');
const files = fs.readFileSync('src/files.js', 'utf8');
const messaging = fs.readFileSync('src/messaging.js', 'utf8');
const publicFiles = fs.readdirSync('public').filter(name => /\.(?:js|html)$/i.test(name));
const publicText = publicFiles.map(name => fs.readFileSync(require('path').join('public', name), 'utf8')).join('\n');
const checks = [
  ['aucune clé de service codée en dur', !/(service_role|sb_secret_[A-Za-z0-9_-]{12,})/.test(adapter)],
  ['clé serveur non référencée dans les fichiers frontend', !publicText.includes('SUPABASE_SERVICE_ROLE_KEY')],
  ['le moteur n’active Storage que par un choix explicite', /FILE_STORAGE_BACKEND/.test(adapter) && /=== 'supabase'/.test(adapter)],
  ['bucket explicitement configuré', /SUPABASE_STORAGE_BUCKET/.test(adapter)],
  ['URL HTTPS exigée hors localhost', /SUPABASE_URL doit utiliser HTTPS/.test(adapter)],
  ['téléchargement utilise le chemin authentifié', adapter.includes("authenticated/'")],
  ['le bucket distant doit être privé', adapter.includes('bucket.public !== false')],
  ['lecture des objets indépendante du drapeau d’écriture', files.includes('storage.isConfigured()')],
  ['messagerie conserve le contrôle d’appartenance', /isMember\(/.test(messaging)],
  ['messagerie conserve l’isolation client', /client_id/.test(messaging)],
  ['lecture vérifie le hash des objets Supabase', files.includes('storage.sha256(bytes) !== row.sha256')]
];
let failed = 0;
for (const [name, ok] of checks) { console.log((ok ? 'OK' : 'FAIL') + ' - ' + name); if (!ok) failed++; }
console.log((checks.length - failed) + '/' + checks.length + ' contrôles réussis');
if (failed) process.exit(1);
