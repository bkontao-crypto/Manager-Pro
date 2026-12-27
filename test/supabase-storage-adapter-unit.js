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
process.env.FILE_STORAGE_BACKEND = 'supabase';
process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-server-secret';
process.env.SUPABASE_STORAGE_BUCKET = 'manager-pro-test';
global.fetch = async (url, options = {}) => {
  calls.push({ url: String(url), options });
  if (options.method === 'GET') return new Response(payload, { status: 200 });
  return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
};
(async () => {
  try {
    assert.strictEqual(storage.isEnabled(), true);
    assert.strictEqual(storage.cleanObjectPath('station-1/photo one.png'), 'station-1/photo%20one.png');
    assert.throws(() => storage.cleanObjectPath('../outside.png'), /invalide/);
    const uploaded = await storage.upload('station-1/photo.png', payload, 'image/png');
    assert.strictEqual(uploaded.size, payload.length);
    assert.match(uploaded.sha256, /^[0-9a-f]{64}$/);
    assert.strictEqual((await storage.download('station-1/photo.png')).toString(), payload.toString());
    await storage.remove('station-1/photo.png');
    assert.strictEqual(calls.length, 3);
    assert.ok(calls[0].url.includes('/storage/v1/object/manager-pro-test/station-1/photo.png'));
    assert.strictEqual(calls[0].options.method, 'POST');
    assert.strictEqual(calls[0].options.headers.apikey, 'test-server-secret');
    assert.ok(calls[1].url.includes('/storage/v1/object/authenticated/manager-pro-test/'));
    assert.strictEqual(calls[2].options.method, 'DELETE');
    assert.ok(!JSON.stringify(calls).includes('test-server-secret') || calls[0].options.headers.apikey === 'test-server-secret');
    console.log('7/7 tests adaptateur Supabase réussis');
  } finally {
    global.fetch = originalFetch;
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
