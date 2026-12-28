'use strict';
// Notifications immédiates Android : réglages publics, signature, envoi, purge des jetons périmés (sans réseau ni base).
const assert = require('assert');
const crypto = require('crypto');
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgres://x:x@localhost:1/x';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'x'.repeat(64);
const { pool } = require('../src/core');
const fcm = require('../src/fcm');

(async () => {
  assert.strictEqual(fcm.clientConfig('com.managepro.app.debug'), null, 'inactif sans configuration');
  process.env.FCM_GOOGLE_SERVICES = JSON.stringify({ project_info: { project_id: 'p', project_number: '123' }, client: [{ client_info: { mobilesdk_app_id: '1:123:android:abc', android_client_info: { package_name: 'com.managepro.app.debug' } }, api_key: [{ current_key: 'K' }] }] });
  assert.deepStrictEqual(fcm.clientConfig('com.managepro.app.debug'), { apiKey: 'K', appId: '1:123:android:abc', projectId: 'p', senderId: '123' });
  assert.strictEqual(fcm.clientConfig('autre.paquet'), null);

  const calls = [], sql = [];
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  pool.query = async (q, p) => { sql.push([q, p]); return { rows: q.startsWith('SELECT') ? [{ id: 1, token: 'bon' }, { id: 2, token: 'perime' }] : [] }; };
  fcm._setTransport(async (url, headers, data) => {
    calls.push({ url, headers, data });
    if (url.includes('oauth2')) return { status: 200, body: '{"access_token":"AT"}' };
    return { status: JSON.parse(data).message.token === 'perime' ? 404 : 200, body: '{}' };
  });

  await fcm.sendToUsers([5], { title: 't', body: 'b' });
  assert.strictEqual(calls.length, 0, 'aucun envoi sans compte de service');

  process.env.FCM_SERVICE_ACCOUNT = JSON.stringify({ client_email: 'a@p', project_id: 'p', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
  await fcm.sendToUsers([5], { title: 'Manager PRO', body: 'Vous avez un nouveau message.', url: '/?conv=42' });
  const [h, c, s] = new URLSearchParams(calls[0].data).get('assertion').split('.');
  assert(crypto.verify('RSA-SHA256', Buffer.from(h + '.' + c), publicKey, Buffer.from(s, 'base64url')), 'signature valide');
  assert.strictEqual(calls.length, 3);
  assert.strictEqual(calls[1].headers.Authorization, 'Bearer AT');
  assert.strictEqual(JSON.parse(calls[1].data).message.android.notification.channel_id, 'messages');
  assert.strictEqual(JSON.parse(calls[1].data).message.data.conv, '42', 'conversation transmise');
  assert(sql.some(([q, p]) => q.startsWith('DELETE') && p[0] === 2), 'jeton périmé supprimé');
  assert(!sql.some(([q, p]) => q.startsWith('DELETE') && p[0] === 1));
  await fcm.sendToUsers([5], { title: 't', body: 'b' });
  assert.strictEqual(calls.length, 3, 'anti-rafale');
  // Messagerie : tous les destinataires sauf l'expéditeur ; rien pour une suppression.
  const sent = [];
  fcm.sendToUsers = async ids => sent.push(ids);
  require('../src/push').pushToUsers = async () => {};
  const realtime = require('../src/realtime');
  pool.query = async q => ({ rows: q.includes('conversation_members') ? [{ user_id: '1' }, { user_id: '2' }, { user_id: '3' }] : [] });
  await realtime.notifyConversation(9, { sender_id: 1 });
  assert.deepStrictEqual(sent.pop(), [2, 3]);
  await realtime.notifyConversation(9, { sender_id: 1, deleted: true });
  assert(!(sent.pop() || []).length, 'pas de notification à la suppression');
  console.log('OK : notifications immédiates Android');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
