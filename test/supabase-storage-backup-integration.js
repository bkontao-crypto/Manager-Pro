'use strict';
// Test HTTP réel opt-in : export puis restauration dans deux préfixes synthétiques du bucket de test.
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

if (process.env.SUPABASE_STORAGE_TESTS !== '1') {
  console.log('supabase-storage-backup-integration : ignoré (SUPABASE_STORAGE_TESTS != 1)');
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
const { exportObjects } = require('../src/supabase_storage_backup');
const { restoreObjects } = require('../src/supabase_storage_restore');
const runId = crypto.randomUUID();
const sourcePrefix = 'ci-backup-source-' + runId;
const targetPrefix = 'ci-backup-restore-' + runId;
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'manager-pro-storage-backup-ci-'));
const fixtures = [
  { key: 'note.txt', type: 'text/plain', bytes: Buffer.from('Manager PRO backup/restore integration') },
  { key: 'nested/sample.bin', type: 'application/octet-stream', bytes: Buffer.from([0, 3, 7, 11, 255]) }
];

async function cleanup(prefix) {
  const objects = await storage.listObjects(prefix);
  for (const item of objects) await storage.remove(item.name);
  const remaining = await storage.listObjects(prefix);
  if (remaining.length) throw new Error('Nettoyage incomplet du préfixe synthétique ' + prefix);
}

(async () => {
  try {
    for (const item of fixtures) {
      await storage.upload(sourcePrefix + '/' + item.key, item.bytes, item.type);
    }
    const exported = await exportObjects(path.join(tempRoot, 'export'), { prefix: sourcePrefix });
    assert.strictEqual(exported.object_count, fixtures.length);
    const restored = await restoreObjects(path.join(tempRoot, 'export'), { targetPrefix });
    assert.strictEqual(restored.object_count, fixtures.length);
    assert.strictEqual(restored.restored, fixtures.length);
    assert.strictEqual(restored.skipped, 0);

    const sourceInventory = await storage.listObjects(sourcePrefix);
    const targetInventory = await storage.listObjects(targetPrefix);
    assert.strictEqual(sourceInventory.length, fixtures.length);
    assert.strictEqual(targetInventory.length, fixtures.length);
    for (const fixture of fixtures) {
      const targetKey = targetPrefix + '/' + fixture.key;
      const bytes = await storage.download(targetKey);
      assert.deepStrictEqual(bytes, fixture.bytes);
      assert.strictEqual(storage.sha256(bytes), storage.sha256(fixture.bytes));
    }

    const resumed = await restoreObjects(path.join(tempRoot, 'export'), { targetPrefix });
    assert.strictEqual(resumed.restored, 0);
    assert.strictEqual(resumed.skipped, fixtures.length);
    console.log('Supabase Storage backup integration : export/restore/hash/resume/cleanup OK');
  } finally {
    try { await cleanup(targetPrefix); } finally {
      try { await cleanup(sourcePrefix); } finally {
        fs.rmSync(tempRoot, { recursive: true, force: true });
      }
    }
  }
})().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
