'use strict';
// Tests unitaires isolés de src/files.js : aucune DB, aucun réseau, aucun vrai stockage.
const assert = require('assert');
const path = require('path');
const corePath = require.resolve('../src/core');
const calls = [];
let stored = null;
const fakePool = {
  async query(sql, params = []) {
    calls.push({ sql, params });
    if (/^INSERT INTO stored_files/.test(sql)) { stored = { id: params[0], mime: params[2], bytes: Buffer.from(params[4]) }; return { rows: [], rowCount: 1 }; }
    if (/^SELECT content FROM stored_files/.test(sql)) return { rows: stored && stored.id === params[0] ? [{ content: stored.bytes }] : [] };
    if (/^SELECT mime_type FROM stored_files/.test(sql)) return { rows: stored && stored.id === params[0] ? [{ mime_type: stored.mime }] : [] };
    if (/^DELETE FROM stored_files/.test(sql)) { if (stored && stored.id === params[0]) stored = null; return { rows: [], rowCount: 1 }; }
    throw new Error('Requête inattendue dans le test : ' + sql);
  }
};
const originalCore = require.cache[corePath];
require.cache[corePath] = { id: corePath, filename: corePath, loaded: true, exports: { pool: fakePool, HttpError: class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } } } };
delete require.cache[require.resolve('../src/files')];
const files = require('../src/files');
const png = Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0,0,0,0,0]);
const dataUrl = 'data:image/png;base64,' + png.toString('base64');
(async () => {
  try {
    assert.deepStrictEqual(['save','read','remove','typeOf'].map(k => typeof files[k]), ['function','function','function','function']);
    const ref = await files.save('employees/photo', dataUrl);
    assert.match(ref, /^stored_files:[0-9a-f-]{36}\.png$/i);
    assert.strictEqual(stored.bytes.length, png.length);
    assert.strictEqual(stored.mime, 'image/png');
    assert.deepStrictEqual(await files.read(ref), png);
    assert.strictEqual(await files.typeOf(ref), 'image/png');
    await files.remove(ref);
    assert.strictEqual(stored, null);
    assert.strictEqual(await files.read(ref), null);
    await assert.rejects(() => files.save('x', 'data:image/png;base64,' + Buffer.from('not an image').toString('base64')), e => e.status === 415);
    const oversized = Buffer.alloc(2 * 1024 * 1024 + 1, 0);
    oversized.set(png.subarray(0, 8), 0);
    await assert.rejects(() => files.save('x', 'data:image/png;base64,' + oversized.toString('base64')), e => e.status === 413);
    assert.ok(calls.some(c => /^INSERT INTO stored_files/.test(c.sql)));
    assert.ok(calls.some(c => /^DELETE FROM stored_files/.test(c.sql)));
    console.log('8/8 tests unitaires réussis');
  } finally {
    delete require.cache[require.resolve('../src/files')];
    if (originalCore) require.cache[corePath] = originalCore; else delete require.cache[corePath];
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
