'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const storage = require('../src/supabase_storage');
const { restoreObjects } = require('../src/supabase_storage_restore');

function makeBackup(root) {
  fs.mkdirSync(path.join(root, 'nested'), { recursive: true });
  const data = new Map([
    ['a.txt', Buffer.from('alpha restore')],
    ['nested/b.bin', Buffer.from([0, 9, 8, 255])]
  ]);
  for (const [key, bytes] of data) fs.writeFileSync(path.join(root, ...key.split('/')), bytes);
  const objects = [...data].map(([key, bytes]) => ({
    key, size: bytes.length, content_type: key.endsWith('.txt') ? 'text/plain' : 'application/octet-stream',
    sha256: storage.sha256(bytes), updated_at: null
  }));
  fs.writeFileSync(path.join(root, 'MANIFEST.storage.json'), JSON.stringify({
    format: 'manager-pro-supabase-storage-backup', version: 1, created_at: new Date().toISOString(),
    prefix: 'ci-source-unique', object_count: objects.length,
    total_bytes: objects.reduce((sum, item) => sum + item.size, 0), objects
  }, null, 2));
  return data;
}

(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'manager-pro-storage-restore-'));
  try {
    const backupDir = path.join(root, 'backup');
    const data = makeBackup(backupDir);
    const destination = new Map();
    const uploadedTypes = [];
    const deps = {
      listObjects: async prefix => [...destination].filter(([key]) => key.startsWith(prefix + '/')).map(([name, bytes]) => ({
        name, size: bytes.length, content_type: name.endsWith('.txt') ? 'text/plain' : 'application/octet-stream'
      })),
      download: async key => destination.get(key),
      upload: async (key, bytes, contentType) => {
        if (destination.has(key)) throw new Error('already exists');
        destination.set(key, Buffer.from(bytes));
        uploadedTypes.push(contentType);
        return { size: bytes.length, sha256: storage.sha256(bytes) };
      }
    };
    const first = await restoreObjects(backupDir, { ...deps, targetPrefix: 'ci-restore-unique' });
    assert.deepStrictEqual({ count: first.object_count, restored: first.restored, skipped: first.skipped }, { count: 2, restored: 2, skipped: 0 });
    assert.deepStrictEqual(uploadedTypes.sort(), ['application/octet-stream', 'text/plain']);
    const second = await restoreObjects(backupDir, { ...deps, targetPrefix: 'ci-restore-unique' });
    assert.deepStrictEqual({ count: second.object_count, restored: second.restored, skipped: second.skipped }, { count: 2, restored: 0, skipped: 2 });

    await assert.rejects(() => restoreObjects(backupDir, { ...deps, targetPrefix: 'ci-source-unique' }), /distinct/);
    await assert.rejects(() => restoreObjects(backupDir, { ...deps, targetPrefix: '/bad-prefix' }), /invalide/);

    const tamperedDir = path.join(root, 'tampered');
    fs.cpSync(backupDir, tamperedDir, { recursive: true });
    fs.writeFileSync(path.join(tamperedDir, 'a.txt'), 'tampered');
    await assert.rejects(() => restoreObjects(tamperedDir, { ...deps, targetPrefix: 'ci-tampered' }), /SHA-256/);

    const unexpectedDir = path.join(root, 'unexpected');
    fs.cpSync(backupDir, unexpectedDir, { recursive: true });
    fs.writeFileSync(path.join(unexpectedDir, 'extra.txt'), 'extra');
    await assert.rejects(() => restoreObjects(unexpectedDir, { ...deps, targetPrefix: 'ci-unexpected' }), /exactement au manifeste/);

    const conflictMap = new Map([['ci-conflict-unique/a.txt', Buffer.from('different')]]);
    const conflictDeps = {
      listObjects: async prefix => [...conflictMap].filter(([key]) => key.startsWith(prefix + '/')).map(([name, bytes]) => ({ name, size: bytes.length })),
      download: async key => conflictMap.get(key),
      upload: async (key, bytes) => { conflictMap.set(key, Buffer.from(bytes)); return { size: bytes.length, sha256: storage.sha256(bytes) }; }
    };
    await assert.rejects(() => restoreObjects(backupDir, { ...conflictDeps, targetPrefix: 'ci-conflict-unique' }), /contenu différent/);

    const extraMap = new Map([['ci-extra-unique/unexpected.txt', Buffer.from('extra')]]);
    const extraDeps = {
      listObjects: async prefix => [...extraMap].filter(([key]) => key.startsWith(prefix + '/')).map(([name, bytes]) => ({ name, size: bytes.length })),
      download: async key => extraMap.get(key),
      upload: async (key, bytes) => { extraMap.set(key, Buffer.from(bytes)); return { size: bytes.length, sha256: storage.sha256(bytes) }; }
    };
    await assert.rejects(() => restoreObjects(backupDir, { ...extraDeps, targetPrefix: 'ci-extra-unique' }), /Objet supplémentaire/);
    assert.strictEqual(data.size, 2);
    console.log('Restauration Supabase Storage : 7 scénarios réussis');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
