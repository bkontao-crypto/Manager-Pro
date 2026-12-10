// Déclencheurs « création / modification / approbation » des règles de notification (bouchons, sans base).
const Module = require('module'); const assert = require('assert');
const fired = [];
const core = { pool: { query: async () => ({ rows: [{ client_id: 7 }] }) } };
const stubs = { './core': core, './notification_rules': { fireNotificationRules: async a => { fired.push(a); return { matched: 1, sent: 1 }; } } };
const real = Module._load;
Module._load = function (req, parent) { if (parent && /src[\\/]rule_events\.js$/.test(parent.filename) && stubs[req]) return stubs[req]; return real.apply(this, arguments); };
const { observe } = require('../src/rule_events.js');
const mk = (method, url, body, extra = {}) => ({ method, originalUrl: url, body, user: { id: 5, login: 'awa', ...(extra.user || {}) }, sid: extra.sid === undefined ? 3 : extra.sid });
const ok = { statusCode: 201 };
(async () => {
  const run = async (req, res = ok) => { fired.length = 0; const p = observe(req, res); if (p) await p; return fired[0] || null; };
  // approbation / création / modification d'un rapport financier validé
  let f = await run(mk('POST', '/api/finance/validations', { report_key: 'ventes', status: 'approuve', from: '2026-12-01', to: '2026-12-09' }));
  assert(f && f.trigger === 'on_report_approve' && f.reportKey === 'sales' && /Ventes et encaissements[\s\S]*Approuvé[\s\S]*awa/.test(f.extra.note), 'approbation');
  assert.strictEqual(f.clientId, 7); assert.strictEqual(f.stationId, 3);
  f = await run(mk('POST', '/api/finance/validations', { report_key: 'global', status: 'prepare' }));
  assert(f && f.trigger === 'on_report_create' && f.reportKey === 'financial_summary', 'préparé = création');
  f = await run(mk('POST', '/api/finance/validations', { report_key: 'depenses', status: 'conteste', comment: 'Montant erroné' }));
  assert(f && f.trigger === 'on_report_update' && f.reportKey === 'expenses' && /Motif : Montant erroné/.test(f.extra.note), 'contesté = modification');
  // factures, dépenses, quarts
  assert.deepStrictEqual((await run(mk('POST', '/api/invoices/12/issue', {}))).trigger, 'on_report_create');
  assert.strictEqual((await run(mk('POST', '/api/invoices/12/pay', {}))).reportKey, 'invoices');
  assert.strictEqual((await run(mk('POST', '/api/invoices/12/cancel', {}))).trigger, 'on_report_update');
  assert.strictEqual((await run(mk('PATCH', '/api/invoices/12', {}))).trigger, 'on_report_update');
  assert.strictEqual((await run(mk('POST', '/api/expenses', {}))).reportKey, 'expenses');
  f = await run(mk('POST', '/api/shifts/4/sales/9/reassign-to-pump-owner', {}));
  assert(f && f.trigger === 'on_report_update' && f.reportKey === 'shifts', 'réaffectation de vente');
  // rien à déclencher
  assert.strictEqual(await run(mk('POST', '/api/finance/validations', { report_key: 'inconnu', status: 'approuve' })), null, 'type inconnu');
  assert.strictEqual(await run(mk('GET', '/api/invoices/12')), null, 'lecture');
  assert.strictEqual(await run(mk('POST', '/api/sales', {})), null, 'route non suivie');
  assert.strictEqual(await run(mk('POST', '/api/expenses', {}), { statusCode: 400 }), null, 'échec métier');
  assert.strictEqual(await run(mk('POST', '/api/expenses', {}, { user: { is_global: true } })), null, 'super admin');
  assert.strictEqual(await run({ method: 'POST', originalUrl: '/api/expenses', body: {} }), null, 'non connecté');
  // sans station : toutes les règles du compte
  assert.strictEqual((await run(mk('POST', '/api/expenses', {}, { sid: null }))).stationId, null);
  console.log('TOUS LES TESTS OK');
})().catch(e => { console.error('ECHEC:', e.message); process.exit(1); });
