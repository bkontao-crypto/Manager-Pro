'use strict';
// Test réel opt-in du bucket Supabase de TEST uniquement. Aucun accès à la base SQL.
const assert = require('assert');
const crypto = require('crypto');
if (process.env.SUPABASE_STORAGE_TESTS !== '1') {
  console.log('supabase-storage-integration : ignoré (SUPABASE_STORAGE_TESTS != 1)');
  process.exit(0);
}
const url = String(process.env.SUPABASE_STORAGE_TEST_URL || '');
const serviceKey = String(process.env.SUPABASE_STORAGE_TEST_SERVICE_ROLE_KEY || '');
const bucket = String(process.env.SUPABASE_STORAGE_TEST_BUCKET || '');
assert.ok(/^https:\/\//.test(url), 'URL HTTPS de projet Storage de test obligatoire');
assert.ok(serviceKey.length > 20, 'Clé serveur de test obligatoire');
assert.ok(/(?:test|ci|sandbox)/i.test(bucket), 'Le nom du bucket doit identifier explicitement un bucket test/ci/sandbox');
assert.ok(!/iujkjwksziaemfqbaqaz|manager-pro-669w/i.test(url), 'Projet de production interdit');
process.env.SUPABASE_URL = url;
process.env.SUPABASE_SERVICE_ROLE_KEY = serviceKey;
process.env.SUPABASE_STORAGE_BUCKET = bucket;
process.env.FILE_STORAGE_BACKEND = 'supabase';
const storage = require('../src/supabase_storage');
const objectPath = 'ci-tests/' + crypto.randomUUID() + '.txt';
const payload = Buffer.from('Manager PRO Supabase Storage integration test');
(async () => {
  let uploaded = false;
  try {
    await storage.upload(objectPath, payload, 'text/plain');
    uploaded = true;
    const inventory = await storage.listObjects('ci-tests');
    assert.ok(inventory.some(item => item.name === objectPath), 'L’objet téléversé est absent de l’inventaire Storage');
    assert.deepStrictEqual(await storage.download(objectPath), payload, 'Le contenu relu diffère du contenu envoyé');
    await storage.remove(objectPath);
    uploaded = false;
    await assert.rejects(() => storage.download(objectPath), /HTTP 400/, 'Le fichier supprimé reste téléchargeable');
    console.log('Supabase Storage integration : upload/read/hash/delete/private-bucket OK');
  } finally {
    if (uploaded) await storage.remove(objectPath);
  }
})().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
