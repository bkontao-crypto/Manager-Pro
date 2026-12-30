'use strict';
const assert = require('assert');
const storage = require('../src/supabase_storage');
const saved = {
  FILE_STORAGE_BACKEND: process.env.FILE_STORAGE_BACKEND,
  SUPABASE_URL: process.env.SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  SUPABASE_STORAGE_BUCKET: process.env.SUPABASE_STORAGE_BUCKET
};
const originalFetch = global.fetch;
const calls = [];
const payload = Buffer.from('storage-unit-test');
let bucketPublic = false;
let deleteMissing = false;
process.env.FILE_STORAGE_BACKEND = 'supabase';
process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-server-secret';
process.env.SUPABASE_STORAGE_BUCKET = 'manager-pro-test';
global.fetch = async (url, options = {}) => {
  calls.push({ url: String(url), options });
  if (String(url).includes('/storage/v1/bucket/')) return new Response(JSON.stringify({ public: bucketPublic }), { status: 200 });
  if (String(url).includes('/storage/v1/object/list/')) {
    const request = JSON.parse(options.body || '{}');
    const entries = request.offset > 0 ? [] : request.prefix === 'station-1'
      ? [{ name: 'photo.png', id: 'object-1', metadata: { size: payload.length } }, { name: 'nested', id: null, metadata: null }]
      : [{ name: 'inside.txt', id: 'object-2', metadata: { size: 5 } }];
    return new Response(JSON.stringify(entries), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  if (options.method === 'GET') return new Response(payload, { status: 200 });
  if (options.method === 'DELETE' && deleteMissing) return new Response('{}', { status: 404, headers: { 'Content-Type': 'application/json' } });
  return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
};
(async () => {
  try {
    assert.strictEqual(storage.isConfigured(), true);
    assert.strictEqual(storage.isEnabled(), true);
    assert.strictEqual(storage.cleanObjectPath('station-1/photo one.png'), 'station-1/photo%20one.png');
    assert.throws(() => storage.cleanObjectPath('../outside.png'), /invalide/);
    const uploaded = await storage.upload('station-1/photo.png', payload, 'image/png');
    assert.strictEqual(uploaded.size, payload.length);
    assert.match(uploaded.sha256, /^[0-9a-f]{64}$/);
    assert.strictEqual((await storage.download('station-1/photo.png')).toString(), payload.toString());
    const inventory = await storage.listObjects('station-1', { limit: 2 });
    assert.deepStrictEqual(inventory.map(x => x.name), ['station-1/nested/inside.txt', 'station-1/photo.png']);
    assert.strictEqual(inventory.find(x => x.name.endsWith('photo.png')).size, payload.length);
    await storage.remove('station-1/photo.png');
    assert.strictEqual(calls.length, 10);
    deleteMissing = true;
    assert.strictEqual(await storage.remove('station-1/already-removed.png'), false, 'un DELETE 404 est une reprise idempotente');
    assert.strictEqual(calls.length, 12);
    assert.ok(calls[0].url.includes('/storage/v1/bucket/manager-pro-test'));
    assert.ok(calls[1].url.includes('/storage/v1/object/manager-pro-test/station-1/photo.png'));
    assert.strictEqual(calls[1].options.method, 'POST');
    assert.strictEqual(calls[1].options.headers.apikey, 'test-server-secret');
    assert.ok(calls[3].url.includes('/storage/v1/object/authenticated/manager-pro-test/'));
    assert.strictEqual(calls[5].options.method, 'POST');
    assert.ok(calls[5].url.includes('/storage/v1/object/list/manager-pro-test'));
    assert.strictEqual(calls[5].options.headers.apikey, 'test-server-secret');
    assert.strictEqual(calls[9].options.method, 'DELETE');
    bucketPublic = true;
    await assert.rejects(() => storage.upload('station-1/public.png', payload, 'image/png'), /doit exister et être privé/);
    console.log('11/11 tests adaptateur Supabase réussis');
  } finally {
    global.fetch = originalFetch;
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
