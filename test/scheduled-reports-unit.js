const Module = require('module'); const assert = require('assert');
const log = { updates: [], mails: 0, msgs: 0, convs: 0, finParams: null };
let mailFails = true;
function fakeQuery(sql, params) {
  if (/pg_try_advisory_lock/.test(sql)) return { rows: [{ locked: true }] };
  if (/pg_advisory_unlock/.test(sql)) return { rows: [] };
  if (/FROM alert_report_schedules WHERE active=TRUE/.test(sql)) return { rows: DUE };
  if (/SELECT id FROM users WHERE client_id/.test(sql)) return { rows: [{ id: 1 }, { id: 2 }] };
  if (/SUM\(total\) FROM sales/.test(sql)) { log.finParams = params; return { rows: [{ revenue: 1000, expenses: 200, sales_count: 3 }] }; }
  if (/COUNT\(\*\)::int AS products/.test(sql)) return { rows: [{ products: 5, low_stock: 1 }] };
  if (/FROM messages m/.test(sql)) return { rows: [] };
  if (/^UPDATE alert_report_schedules/.test(sql)) { log.updates.push({ sql, params }); return { rows: [] }; }
  return { rows: [] };
}
const txClient = { query: async (sql, p) => {
  if (/SELECT conversation_id FROM messages/.test(sql)) return { rows: [] };
  if (/INSERT INTO conversations/.test(sql)) { log.convs++; return { rows: [{ id: 7 }] }; }
  if (/INSERT INTO messages/.test(sql)) { log.msgs++; return { rows: [{ id: 9 }] }; }
  return { rows: [] };
} };
const core = { pool: { query: async (s, p) => fakeQuery(s, p), connect: async () => ({ query: async (s, p) => fakeQuery(s, p), release() {} }) },
  tx: async fn => fn(txClient), wrap: f => f, body: () => (q, r, n) => n && n(), need: () => (q, r, n) => n && n(), audit: async () => {}, HttpError: class extends Error {} };
const stubs = { './core': core, './contracts': { loadContractForUser: async () => ({ suspended: false, features: { can_use_auto_alerts: true } }), featureOn: (c, k) => c.features[k] === true },
  './mailer': { sendMail: async () => { log.mails++; if (mailFails) throw new Error('SMTP down'); } }, './realtime': { notifyConversation() {} } };
const real = Module._load;
Module._load = function (req, parent) { if (parent && /scheduled_reports\.js$/.test(parent.filename) && stubs[req]) return stubs[req]; return real.apply(this, arguments); };
const sr = require('../src/scheduled_reports.js');
let DUE = [];
const base = { id: 5, client_id: 1, station_id: null, created_by: 1, title: 'Test', frequency: 'weekly', day_of_week: 1, day_of_month: null, scheduled_date: null,
  send_mode: 'fixed', send_time: '08:00', random_start: null, random_end: null, categories: ['operations'], recipient_user_ids: [1, 2], email_recipients: ['a@b.co'], last_sent_at: null };
(async () => {
  // 1) préréglage hérité « direction_digest » : contenu non vide
  const txt = await sr.buildDigest({ ...base, frequency: 'daily', report_types: ['direction_digest', 'alerts_summary'] });
  assert(/SITUATION FINANCIÈRE — aujourd’hui/.test(txt) && /STOCKS/.test(txt) && /ALERTES OPÉRATIONNELLES/.test(txt), 'digest vide');
  const today = new Date().toISOString().slice(0, 10);
  assert.strictEqual(log.finParams[0], today, 'quotidien = aujourd’hui');
  // 2) période hebdo = 7 jours, mensuel = mois précédent
  const w = sr.reportWindow({ frequency: 'weekly' }, new Date('2026-12-09T10:00:00Z'));
  assert.deepStrictEqual([w.start, w.end, w.endInclusive], ['2026-12-03', '2026-12-10', '2026-12-09']);
  const m = sr.reportWindow({ frequency: 'monthly' }, new Date('2026-12-09T10:00:00Z'));
  assert.deepStrictEqual([m.start, m.end, m.endInclusive], ['2026-11-01', '2026-12-01', '2026-11-30']);
  // 3) app OK + e-mail KO : l'échéance avance, un seul message, pas de nouvelle tentative
  DUE = [{ ...base, delivery_channels: ['app', 'email'], report_types: ['financial_summary'] }];
  let res = await sr.dispatchDueReports();
  assert.deepStrictEqual(res, { sent: 1, failed: 0 }); assert.strictEqual(log.msgs, 1);
  const up = log.updates.at(-1); assert(/next_run_at=\$2/.test(up.sql) && /SMTP down/.test(up.params[2]), 'échéance non avancée');
  // 4) e-mail seul KO : échec total => retry dans 15 min
  log.updates.length = 0; DUE = [{ ...base, delivery_channels: ['email'], report_types: ['financial_summary'] }];
  res = await sr.dispatchDueReports();
  assert.deepStrictEqual(res, { sent: 0, failed: 1 }); assert(/15 minutes/.test(log.updates.at(-1).sql), 'pas de report');
  // 5) tout OK
  mailFails = false; log.updates.length = 0; DUE = [{ ...base, delivery_channels: ['app', 'email'], report_types: ['financial_summary'] }];
  res = await sr.dispatchDueReports(); assert.deepStrictEqual(res, { sent: 1, failed: 0 }); assert.strictEqual(log.updates.at(-1).params[2], null);
  console.log('TOUS LES TESTS OK');
})().catch(e => { console.error('ECHEC:', e.message); process.exit(1); });
