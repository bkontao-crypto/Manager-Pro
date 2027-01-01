'use strict';
// Client REST minimal du bucket Supabase privé. Appelé uniquement côté serveur.
const crypto = require('crypto');

function config(bucketName) {
  const rawUrl = String(process.env.SUPABASE_URL || '').trim();
  const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const bucket = String(bucketName || process.env.SUPABASE_STORAGE_BUCKET || '').trim();
  if (!rawUrl || !serviceKey || !bucket) throw new Error('Configuration Supabase Storage incomplète (URL, clé serveur et bucket requis).');
  let base;
  try { base = new URL(rawUrl); } catch (_) { throw new Error('SUPABASE_URL invalide.'); }
  const localHttp = ['localhost', '127.0.0.1'].includes(base.hostname);
  if (base.protocol !== 'https:' && !(localHttp && base.protocol === 'http:')) throw new Error('SUPABASE_URL doit utiliser HTTPS.');
  if (!/^[a-z0-9][a-z0-9._-]{1,62}$/i.test(bucket)) throw new Error('Nom de bucket Supabase Storage invalide.');
  return { base: base.origin, serviceKey, bucket };
}

function isConfigured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.SUPABASE_STORAGE_BUCKET);
}

function isEnabled() {
  return String(process.env.FILE_STORAGE_BACKEND || '').trim().toLowerCase() === 'supabase';
}

function cleanObjectPath(value) {
  const path = String(value || '').replace(/^\/+|\/+$/g, '');
  const parts = path.split('/');
  if (!path || parts.some(part => !part || part === '.' || part === '..' || /[\\\u0000-\u001f]/.test(part))) {
    throw new Error('Chemin d’objet Storage invalide.');
  }
  return parts.map(encodeURIComponent).join('/');
}

function headers(cfg, contentType) {
  return {
    apikey: cfg.serviceKey,
    Authorization: 'Bearer ' + cfg.serviceKey,
    ...(contentType ? { 'Content-Type': contentType } : {})
  };
}

async function checked(response, operation) {
  if (response.ok) return response;
  let detail = '';
  try { detail = (await response.text()).slice(0, 400); } catch (_) {}
  throw new Error('Supabase Storage ' + operation + ' refusé (HTTP ' + response.status + ')' + (detail ? ' : ' + detail : ''));
}

async function assertPrivateBucket(cfg) {
  const url = cfg.base + '/storage/v1/bucket/' + encodeURIComponent(cfg.bucket);
  const response = await checked(await fetch(url, { method: 'GET', headers: headers(cfg) }), 'bucket check');
  const bucket = await response.json();
  if (!bucket || bucket.public !== false) throw new Error('Le bucket Supabase Storage doit exister et être privé (public=false).');
}

function endpoint(cfg, mode, objectPath) {
  const bucket = encodeURIComponent(cfg.bucket);
  const encoded = cleanObjectPath(objectPath);
  const prefix = mode === 'download' ? 'authenticated/' : '';
  return cfg.base + '/storage/v1/object/' + prefix + bucket + '/' + encoded;
}

async function upload(objectPath, bytes, contentType, { bucket, timeoutMs = 15000 } = {}) {
  const cfg = config(bucket);
  const body = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes || []);
  if (!body.length) throw new Error('Impossible de téléverser un fichier vide.');
  await assertPrivateBucket(cfg);
  const response = await fetch(endpoint(cfg, 'upload', objectPath), {
    method: 'POST',
    headers: { ...headers(cfg, contentType || 'application/octet-stream'), 'x-upsert': 'false' },
    body,
    signal: AbortSignal.timeout(timeoutMs)
  });
  await checked(response, 'upload');
  return { path: objectPath, size: body.length, sha256: crypto.createHash('sha256').update(body).digest('hex') };
}

async function download(objectPath) {
  const cfg = config();
  await assertPrivateBucket(cfg);
  const response = await checked(await fetch(endpoint(cfg, 'download', objectPath), {
    method: 'GET', headers: headers(cfg), signal: AbortSignal.timeout(15000)
  }), 'download');
  return Buffer.from(await response.arrayBuffer());
}

async function listObjects(prefix = '', { limit = 1000, maxObjects = 100000, bucket } = {}) {
  const cfg = config(bucket);
  const cleanPrefix = prefix ? String(prefix) : '';
  if (cleanPrefix.startsWith('/') || cleanPrefix.endsWith('/') || cleanPrefix.includes('//')) {
    throw new Error('Préfixe Storage invalide.');
  }
  if (cleanPrefix) cleanObjectPath(cleanPrefix);
  const pageSize = Math.max(1, Math.min(1000, Number(limit) || 1000));
  const maximum = Math.max(1, Math.min(100000, Number(maxObjects) || 100000));
  await assertPrivateBucket(cfg);

  const found = [];
  const pending = [cleanPrefix];
  const visited = new Set();
  while (pending.length) {
    const current = pending.shift();
    if (visited.has(current)) continue;
    visited.add(current);
    let offset = 0;
    while (true) {
      const response = await checked(await fetch(
        cfg.base + '/storage/v1/object/list/' + encodeURIComponent(cfg.bucket),
        {
          method: 'POST',
          headers: { ...headers(cfg, 'application/json'), Accept: 'application/json' },
          body: JSON.stringify({
            prefix: current,
            limit: pageSize,
            offset,
            sortBy: { column: 'name', order: 'asc' }
          }),
          signal: AbortSignal.timeout(15000)
        }
      ), 'list');
      const entries = await response.json();
      if (!Array.isArray(entries)) throw new Error('Réponse de liste Storage invalide.');
      for (const entry of entries) {
        if (!entry || typeof entry.name !== 'string' || !entry.name || entry.name === '.' || entry.name === '..') {
          throw new Error('Entrée Storage invalide pendant l’inventaire.');
        }
        const objectPath = current ? current + '/' + entry.name : entry.name;
        cleanObjectPath(objectPath);
        if (entry.id || entry.metadata) {
          found.push({
            name: objectPath,
            size: Number(entry.metadata?.size ?? entry.metadata?.contentLength ?? 0),
            content_type: entry.metadata?.mimetype || entry.metadata?.contentType || null,
            updated_at: entry.updated_at || null
          });
          if (found.length > maximum) throw new Error('Inventaire Storage dépassant la limite de sécurité.');
        } else {
          pending.push(objectPath);
        }
      }
      if (entries.length < pageSize) break;
      offset += entries.length;
    }
  }
  return found.sort((a, b) => a.name.localeCompare(b.name));
}

async function remove(objectPath, { bucket } = {}) {
  const cfg = config(bucket);
  await assertPrivateBucket(cfg);
  const response = await fetch(cfg.base + '/storage/v1/object/' + encodeURIComponent(cfg.bucket), {
    method: 'DELETE',
    headers: { ...headers(cfg, 'application/json'), Accept: 'application/json' },
    body: JSON.stringify({ prefixes: [String(objectPath || '')] }),
    signal: AbortSignal.timeout(15000)
  });
  // Une suppression déjà effectuée avant une panne DB est une réussite idempotente.
  if (response.status === 404) return false;
  await checked(response, 'delete');
  return true;
}

function sha256(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

module.exports = { isConfigured, isEnabled, upload, download, listObjects, remove, cleanObjectPath, sha256 };
