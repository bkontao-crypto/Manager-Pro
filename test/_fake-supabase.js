'use strict';
// Faux Supabase Storage local (bucket privé en mémoire) pour les tests sans réseau.
const http = require('http');
module.exports = async function fakeSupabase() {
  const objects = new Map();
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', d => chunks.push(d));
    req.on('end', () => {
      const send = (code, body) => { res.writeHead(code); res.end(body); };
      const url = decodeURIComponent(req.url);
      if (url.startsWith('/storage/v1/bucket/')) return send(200, JSON.stringify({ public: false }));
      if (req.method === 'DELETE') { for (const k of JSON.parse(Buffer.concat(chunks)).prefixes) objects.delete(k); return send(200, '[]'); }
      const key = url.replace(/^\/storage\/v1\/object\/(authenticated\/)?test-bucket\//, '');
      if (req.method === 'POST') { if (objects.has(key)) return send(409, '{"error":"Duplicate"}'); objects.set(key, Buffer.concat(chunks)); return send(200, '{}'); }
      return objects.has(key) ? send(200, objects.get(key)) : send(404, '{}');
    });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  Object.assign(process.env, {
    FILE_STORAGE_BACKEND: 'supabase', SUPABASE_URL: 'http://127.0.0.1:' + server.address().port,
    SUPABASE_SERVICE_ROLE_KEY: 'fake-key', SUPABASE_STORAGE_BUCKET: 'test-bucket'
  });
  return { objects, close: () => server.close() };
};
