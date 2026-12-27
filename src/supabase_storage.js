'use strict';
// Client REST minimal du bucket Supabase privé. Appelé uniquement côté serveur.
const crypto = require('crypto');

function config() {
  const rawUrl = String(process.env.SUPABASE_URL || '').trim();
  const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const bucket = String(process.env.SUPABASE_STORAGE_BUCKET || '').trim();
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

async function upload(objectPath, bytes, contentType) {
  const cfg = config();
  const body = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes || []);
  if (!body.length) throw new Error('Impossible de téléverser un fichier vide.');
  await assertPrivateBucket(cfg);
  const response = await fetch(endpoint(cfg, 'upload', objectPath), {
    method: 'POST',
    headers: { ...headers(cfg, contentType || 'application/octet-stream'), 'x-upsert': 'false' },
    body,
    signal: AbortSignal.timeout(15000)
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

async function remove(objectPath) {
  const cfg = config();
  await assertPrivateBucket(cfg);
  const response = await checked(await fetch(cfg.base + '/storage/v1/object/' + encodeURIComponent(cfg.bucket), {
    method: 'DELETE',
    headers: { ...headers(cfg, 'application/json'), Accept: 'application/json' },
    body: JSON.stringify({ prefixes: [String(objectPath || '')] }),
    signal: AbortSignal.timeout(15000)
  }), 'delete');
  return response.status !== 404;
}

function sha256(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

module.exports = { isConfigured, isEnabled, upload, download, remove, cleanObjectPath, sha256 };
