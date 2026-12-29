'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { exportObjects, safeRelativeKey, verifyDatabaseInventory } = require('../src/supabase_storage_backup');

(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'manager-pro-storage-export-'));
  try {
    const payloads = new Map([
      ['ci/run-a/docs/nested.txt', Buffer.from('nested payload')],
      ['ci/run-a/photo.bin', Buffer.from([0, 1, 2, 255])]
    ]);
    const resultDir = path.join(root, 'valid-export');
    const result = await exportObjects(resultDir, {
      prefix: 'ci/run-a',
      listObjects: async prefix => {
        assert.strictEqual(prefix, 'ci/run-a');
        return [
          { name: 'ci/run-a/photo.bin', size: 4, updated_at: '2026-12-29T00:00:00Z' },
          { name: 'ci/run-a/docs/nested.txt', size: 14, updated_at: null }
        ];
      },
      download: async key => payloads.get(key)
    });
    assert.strictEqual(result.object_count, 2);
    assert.strictEqual(result.total_bytes, 18);
    assert.deepStrictEqual(fs.readFileSync(path.join(resultDir, 'photo.bin')), payloads.get('ci/run-a/photo.bin'));
    assert.deepStrictEqual(fs.readFileSync(path.join(resultDir, 'docs', 'nested.txt')), payloads.get('ci/run-a/docs/nested.txt'));
    const manifest = JSON.parse(fs.readFileSync(path.join(resultDir, 'MANIFEST.storage.json'), 'utf8'));
    assert.strictEqual(manifest.format, 'manager-pro-supabase-storage-backup');
    assert.strictEqual(manifest.object_count, 2);
    assert.strictEqual(manifest.objects[0].key, 'docs/nested.txt');
    assert.strictEqual(manifest.objects[0].sha256, crypto.createHash('sha256').update(payloads.get('ci/run-a/docs/nested.txt')).digest('hex'));
    assert.ok(!JSON.stringify(manifest).includes('service_role'));
    const databaseRows = [
      { storage_key: 'ci/run-a/docs/nested.txt', file_size: 14, sha256: manifest.objects.find(x => x.key === 'docs/nested.txt').sha256 },
      { storage_key: 'ci/run-a/photo.bin', file_size: 4, sha256: manifest.objects.find(x => x.key === 'photo.bin').sha256 }
    ];
    assert.deepStrictEqual(verifyDatabaseInventory(manifest, databaseRows), { stored_files: 2, storage_objects: 2 });
    assert.throws(() => verifyDatabaseInventory(manifest, databaseRows.slice(0, 1)), /Objet Supabase sans ligne stored_files/);
    assert.throws(() => verifyDatabaseInventory(manifest, [...databaseRows, { storage_key: 'ci/run-a/missing.bin', file_size: 1, sha256: 'a'.repeat(64) }]), /absent du manifeste/);
    assert.throws(() => verifyDatabaseInventory(manifest, databaseRows.map(row => row.storage_key.endsWith('photo.bin') ? { ...row, file_size: 99 } : row)), /Taille PostgreSQL/);
    assert.throws(() => verifyDatabaseInventory(manifest, databaseRows.map(row => row.storage_key.endsWith('photo.bin') ? { ...row, sha256: '0'.repeat(64) } : row)), /SHA-256 PostgreSQL/);
    assert.throws(() => verifyDatabaseInventory(manifest, databaseRows.map(row => row.storage_key.endsWith('photo.bin') ? { ...row, storage_key: 'ci/other/photo.bin' } : row)), /hors du préfixe/);
    await assert.rejects(() => exportObjects(resultDir, { listObjects: async () => [], download: async () => Buffer.alloc(0) }), /nouveau et inexistant/);

    const mismatch = path.join(root, 'mismatch');
    await assert.rejects(() => exportObjects(mismatch, {
      prefix: 'ci/x',
      listObjects: async () => [{ name: 'ci/x/a.bin', size: 9 }],
      download: async () => Buffer.from('short')
    }), /Taille téléchargée/);
    assert.strictEqual(fs.existsSync(mismatch), false);

    const traversal = path.join(root, 'traversal');
    await assert.rejects(() => exportObjects(traversal, {
      prefix: 'ci/x',
      listObjects: async () => [{ name: 'ci/x/../outside.txt', size: 1 }],
      download: async () => Buffer.from('x')
    }), /Clé Storage invalide/);
    assert.strictEqual(fs.existsSync(traversal), false);

    const duplicate = path.join(root, 'duplicate');
    await assert.rejects(() => exportObjects(duplicate, {
      prefix: 'ci/x',
      listObjects: async () => [{ name: 'ci/x/a', size: 1 }, { name: 'ci/x/a', size: 1 }],
      download: async () => Buffer.from('x')
    }), /Doublon/);
    assert.strictEqual(fs.existsSync(duplicate), false);

    const limit = path.join(root, 'limit');
    await assert.rejects(() => exportObjects(limit, {
      prefix: 'ci/x',
      maxTotalBytes: 2,
      listObjects: async () => [{ name: 'ci/x/a', size: 3 }],
      download: async () => Buffer.from('abc')
    }), /limite totale/);
    assert.strictEqual(fs.existsSync(limit), false);

    assert.throws(() => safeRelativeKey('ci/x/../../escape', 'ci/x'), /invalide/);
    assert.throws(() => safeRelativeKey('ci/y/file', 'ci/x'), /hors du préfixe/);
    console.log('Export Supabase Storage : export et cohérence PostgreSQL, scénarios négatifs réussis');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
