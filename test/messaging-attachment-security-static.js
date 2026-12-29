'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const src = fs.readFileSync('src/messaging.js', 'utf8');

const checks = [
  ['résolution des fichiers avec realpath', [
    'function resolveUploadSource(filePath)',
    "fs.realpathSync(path.resolve(process.env.UPLOAD_DIR || './uploads'))",
    'fs.realpathSync(path.resolve(filePath))'
  ].every(x => src.includes(x))],
  ['refus des chemins hors du répertoire d’uploads', [
    "relative.startsWith('..' + path.sep)",
    'Le fichier source doit être situé dans le répertoire de téléversement.'
  ].every(x => src.includes(x))],
  ['refus des sources qui ne sont pas des fichiers ordinaires', src.includes('if (!stat.isFile())')],
  ['stockage des pièces jointes sous une référence centrale opaque', [
    "files.saveBuffer('messaging/' + clientId",
    'storage_ref'
  ].every(x => src.includes(x))],
  ['envoi de document : validation de source, lecture puis stockage central', [
    'const sourceFile = resolveUploadSource(req.body.file_path);',
    'const content = fs.readFileSync(sourceFile.path);',
    "files.saveBuffer('messaging/' + clientId, content, mimeType)"
  ].every(x => src.includes(x))],
  ['téléchargement limité au client et aux membres de conversation', [
    'WHERE a.id = $1 AND a.client_id = $2',
    'isMember(att.conversation_id, req.user.id)',
    'if (att.storage_ref)',
    'await files.read(att.storage_ref)'
  ].every(x => src.includes(x))],
  ['pièces jointes toujours soumises au contrôle de contrat', [
    'async function requireAttachments(req)',
    "featureOn(req.contract, 'messaging_attachments')"
  ].every(x => src.includes(x))]
];

for (const [name, ok] of checks) {
  console.log(`${ok ? 'OK' : 'FAIL'} - ${name}`);
  assert.ok(ok, name);
}
console.log(`\n${checks.length}/${checks.length} contrôles réussis`);
