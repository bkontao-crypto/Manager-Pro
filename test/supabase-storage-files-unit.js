'use strict';
// Vérifie le branchement du moteur stored_files vers l'adaptateur avec des doubles isolés.
const assert = require('assert');
const corePath = require.resolve('../src/core');
const storagePath = require.resolve('../src/supabase_storage');
const filesPath = require.resolve('../src/files');
const calls = [];
let row = null;
let removeCalls = [];
const originalBytes = Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0,0,0,0,0]);
let downloadedBytes = Buffer.from(originalBytes);
let downloadedHash = 'a'.repeat(64);
let writesEnabled = true;
const fakePool = { async query(sql, params = []) {
  calls.push({ sql, params });
  if (/^INSERT INTO stored_files/.test(sql)) {
    row = { id: params[0], key: params[1], mime: params[2], size: params[3], content: params[4], provider: params[5], sha: params[6] };
    return { rows: [], rowCount: 1 };
  }
  if (/^SELECT content,storage_key,storage_provider/.test(sql)) {
    return { rows: row && row.id === params[0] ? [{ content: row.content, storage_key: row.key, storage_provider: row.provider, file_size: row.size, sha256: row.sha }] : [] };
  }
  if (/^SELECT storage_key,storage_provider/.test(sql)) return { rows: row && row.id === params[0] ? [{ storage_key: row.key, storage_provider: row.provider }] : [] };
  if (/^SELECT mime_type/.test(sql)) return { rows: row ? [{ mime_type: row.mime }] : [] };
  if (/^DELETE FROM stored_files/.test(sql)) { row = null; return { rows: [], rowCount: 1 }; }
  throw new Error('SQL inattendu : ' + sql);
} };
const fakeStorage = {
  isEnabled: () => writesEnabled,
  isConfigured: () => true,
  upload: async (key, bytes) => ({ path: key, size: bytes.length, sha256: 'a'.repeat(64) }),
  download: async () => Buffer.from(downloadedBytes),
  sha256: () => downloadedHash,
  remove: async key => { removeCalls.push(key); }
};
const originalCore = require.cache[corePath], originalStorage = require.cache[storagePath];
require.cache[corePath] = { id: corePath, filename: corePath, loaded: true, exports: { pool: fakePool, HttpError: class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } } } };
require.cache[storagePath] = { id: storagePath, filename: storagePath, loaded: true, exports: fakeStorage };
delete require.cache[filesPath];
const files = require('../src/files');
(async () => {
  try {
    const ref = await files.save('station-1/photo', 'data:image/png;base64,' + originalBytes.toString('base64'));
    assert.match(ref, /^stored_files:[0-9a-f-]{36}\.png$/i);
    assert.strictEqual(row.provider, 'supabase');
    assert.strictEqual(row.content, null);
    assert.strictEqual(row.sha, 'a'.repeat(64));
    writesEnabled = false; // simulation d’un rollback des nouvelles écritures
    assert.deepStrictEqual(await files.read(ref), originalBytes);
    assert.strictEqual(await files.typeOf(ref), 'image/png');
    downloadedBytes = Buffer.from('wrong-size');
    await assert.rejects(() => files.read(ref), /taille différente/);
    downloadedBytes = Buffer.alloc(originalBytes.length, 1);
    downloadedHash = 'b'.repeat(64);
    await assert.rejects(() => files.read(ref), /SHA-256 différent/);
    const key = row.key;
    await files.remove(ref);
    assert.strictEqual(row, null);
    assert.deepStrictEqual(removeCalls, [key]);
    const legacyRef = await files.save('station-1/photo', 'data:image/png;base64,' + originalBytes.toString('base64'));
    assert.deepStrictEqual(row.content, originalBytes);
    assert.deepStrictEqual(await files.read(legacyRef), originalBytes);
    assert.ok(calls.some(c => /storage_provider,sha256/.test(c.sql)));
    console.log('11/11 tests branchement, intégrité et retour arrière réussis');
  } finally {
    delete require.cache[filesPath];
    if (originalCore) require.cache[corePath] = originalCore; else delete require.cache[corePath];
    if (originalStorage) require.cache[storagePath] = originalStorage; else delete require.cache[storagePath];
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
