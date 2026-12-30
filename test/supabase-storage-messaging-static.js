'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const api = fs.readFileSync('src/messaging.js', 'utf8');
const files = fs.readFileSync('src/files.js', 'utf8');
const migration = fs.readFileSync('migrations/143_messaging_storage.sql', 'utf8');
for (const [label, source, tokens] of [
  ['moteur fichiers', files, ['async function saveBuffer(dir, buffer, mimeType', 'const MESSAGING_MAX = 10 * 1024 * 1024', 'MESSAGING_TYPES', 'module.exports = { save, saveBuffer, read, remove, typeOf }']],
  ['routes messagerie', api, ["files.saveBuffer('messaging/", 'storage_ref', 'if (att.storage_ref)', 'await files.read(att.storage_ref)', 'await isMember(att.conversation_id, req.user.id)', 'await requireAttachments(req)', 'await files.remove(storageRef).catch']],
  ['migration SQL', migration, ['message_attachments_storage_location_check', '10485760', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']]
]) {
  for (const token of tokens) {
    assert.ok(source.includes(token), label + ' : élément manquant : ' + token);
  }
}
console.log('Supabase Storage messagerie : 13 contrôles statiques réussis.');
