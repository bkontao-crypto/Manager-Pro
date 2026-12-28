'use strict';
/**
 * Notifications immédiates de l'application Android (Firebase Cloud Messaging, API HTTP v1).
 * Inactif tant que les deux variables d'environnement ne sont pas renseignées :
 *   FCM_GOOGLE_SERVICES  : contenu de google-services.json (réglages publics de l'application)
 *   FCM_SERVICE_ACCOUNT  : contenu de la clé du compte de service (SECRET)
 */
const express = require('express');
const https = require('https');
const crypto = require('crypto');
const { z } = require('zod');
const { pool, wrap, body } = require('./core');
const { swallow } = require('./safe');

const r = express.Router();
const fromEnv = name => { try { return JSON.parse(process.env[name] || ''); } catch (_) { return null; } };
const account = () => { const a = fromEnv('FCM_SERVICE_ACCOUNT'); return a && a.client_email && a.private_key && a.project_id ? a : null; };

/** Réglages publics destinés à l'application Android portant ce nom de paquet, ou null. */
function clientConfig(packageName) {
  const g = fromEnv('FCM_GOOGLE_SERVICES');
  const c = g && Array.isArray(g.client) && g.client.find(x => x.client_info?.android_client_info?.package_name === packageName);
  const cfg = c && { apiKey: c.api_key?.[0]?.current_key, appId: c.client_info.mobilesdk_app_id, projectId: g.project_info?.project_id, senderId: g.project_info?.project_number };
  return cfg && Object.values(cfg).every(Boolean) ? cfg : null;
}

r.get('/push/fcm-config', wrap(async (req, res) => {
  const cfg = account() && clientConfig(String(req.query.package || ''));
  res.json(cfg ? { enabled: true, ...cfg } : { enabled: false });
}));

r.post('/push/fcm-token', body(z.object({ token: z.string().min(20).max(4096) })), wrap(async (req, res) => {
  // Un appareil = un seul compte : le dernier connecté reprend le jeton.
  await pool.query('INSERT INTO fcm_tokens(user_id, token) VALUES ($1,$2) ON CONFLICT (token) DO UPDATE SET user_id = EXCLUDED.user_id', [req.user.id, req.body.token]);
  res.json({ ok: true });
}));

let transport = function post(url, headers, data) {
  return new Promise(resolve => {
    const req = https.request(url, { method: 'POST', timeout: 8000, headers: { ...headers, 'Content-Length': Buffer.byteLength(data) } }, res => {
      let out = ''; res.on('data', d => { out += d; }); res.on('end', () => resolve({ status: res.statusCode, body: out }));
    });
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, body: '' }); });
    req.on('error', () => resolve({ status: 0, body: '' }));
    req.end(data);
  });
};

let cached = null;   // jeton d'accès Google (valable 1 h)
async function accessToken(a) {
  if (cached && cached.email === a.client_email && cached.until > Date.now()) return cached.value;
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const unsigned = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: a.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 });
  const jwt = unsigned + '.' + crypto.sign('RSA-SHA256', Buffer.from(unsigned), a.private_key).toString('base64url');
  const res = await transport('https://oauth2.googleapis.com/token', { 'Content-Type': 'application/x-www-form-urlencoded' },
    new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }).toString());
  if (res.status !== 200) return null;
  const value = JSON.parse(res.body).access_token;
  cached = { email: a.client_email, value, until: Date.now() + 50 * 60000 };
  return value;
}

const lastSent = new Map();   // anti-rafale : une notification par utilisateur et par 20 s
/** Envoie la notification aux téléphones des utilisateurs actifs donnés. N'échoue jamais. */
async function sendToUsers(userIds, payload) {
  try {
    const a = account();
    if (!a) return;
    const now = Date.now();
    const ids = [...new Set((userIds || []).map(Number).filter(Boolean))].filter(id => now - (lastSent.get(id) || 0) > 20000);
    if (!ids.length) return;
    ids.forEach(id => lastSent.set(id, now));
    if (lastSent.size > 5000) for (const [k, t] of lastSent) if (now - t > 60000) lastSent.delete(k);
    const { rows } = await pool.query(
      'SELECT f.id, f.token FROM fcm_tokens f JOIN users u ON u.id = f.user_id AND u.active AND u.deleted_at IS NULL WHERE f.user_id = ANY($1::bigint[])', [ids]);
    if (!rows.length) return;
    const bearer = await accessToken(a);
    if (!bearer) { console.warn('[fcm] Google refuse la clé du compte de service (FCM_SERVICE_ACCOUNT).'); return; }
    for (const row of rows) {
      const res = await transport(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(a.project_id)}/messages:send`,
        { Authorization: 'Bearer ' + bearer, 'Content-Type': 'application/json' },
        JSON.stringify({ message: { token: row.token, notification: { title: payload.title, body: payload.body }, data: { conv: new URLSearchParams(String(payload.url || '').split('?')[1]).get('conv') || '' }, android: { priority: 'HIGH', notification: { channel_id: 'messages', tag: 'smp-message' } } } }));
      if (res.status === 404) await pool.query('DELETE FROM fcm_tokens WHERE id = $1', [row.id]).catch(swallow('fcm:purge', undefined));
      else if (res.status === 200) await pool.query('UPDATE fcm_tokens SET last_ok_at = now() WHERE id = $1', [row.id]).catch(swallow('fcm:ok', undefined));
    }
  } catch (_) { /* l'envoi ne doit jamais perturber la messagerie */ }
}

module.exports = { r, sendToUsers, clientConfig, _setTransport: f => { transport = f; cached = null; lastSent.clear(); } };
