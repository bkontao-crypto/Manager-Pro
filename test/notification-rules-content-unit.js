// Contenu réel des règles de notification (bouchons : aucune base PostgreSQL n'est utilisée).
process.env.SMTP_HOST = 'smtp.test.local';
const Module = require('module'); const assert = require('assert');
const sent = { app: [], mails: [], updates: [] };
const has = (sql, re) => re.test(sql);
function q(sql, p) {
  if (has(sql, /FROM stations WHERE client_id/)) return { rows: [{ id: 1, name: 'Station A' }, { id: 2, name: 'Station B' }] };
  if (has(sql, /AS sales_today/)) return { rows: [{ sales_today: 250000, open_shifts: 1, low_stock: 2, gap_shifts: 1, gap_total: -1500 }] };
  if (has(sql, /AS sales_n/)) return { rows: [{ sales_n: 12, sales_sum: 480000 }] };
  if (has(sql, /GROUP BY pr\.name/)) return { rows: [{ name: 'Gasoil', qty: 300, total_amount: 300000 }, { name: 'Super', qty: 200, total_amount: 180000 }] };
  if (has(sql, /GROUP BY category/)) return { rows: [{ category: 'Entretien', n: 2, total_amount: 40000 }] };
  if (has(sql, /min_qty/)) return { rows: [{ name: 'Huile 5L', qty: 1, min_qty: 5 }] };
  if (has(sql, /WITH last AS/)) return { rows: [] };
  if (has(sql, /AS shifts_n/)) return { rows: [{ shifts_n: 4, closed_n: 3, open_n: 1 }] };
  if (has(sql, /AS gap_n/)) return { rows: [{ gap_n: 1, gap_sum: -1500 }] };
  if (has(sql, /AS anomalies/)) return { rows: [{ anomalies: 2 }] };
  if (has(sql, /AS open_n,/)) return { rows: [{ open_n: 3, open_due: 90000, late_n: 1, late_due: 30000, issued_n: 2, issued_total: 70000 }] };
  if (has(sql, /FROM audit_logs/)) return { rows: [{ module: 'ventes', n: 5 }] };
  if (has(sql, /sale_details d ON d\.sale_id = sa\.id LEFT JOIN pumps/)) return { rows: [{ name: 'Pompe 1', liters: 100, amount: 90000 }] };
  if (has(sql, /FROM shifts WHERE station_id = \$1 AND status <> 'annule' AND opened_at::date/)) return { rows: [{ count: 2, closed: 2, gap_count: 0, gap_total: 0 }] };
  if (has(sql, /shift_anomalies a JOIN shifts s ON s\.id = a\.shift_id WHERE s\.station_id = \$1/)) return { rows: [{ n: 0 }] };
  if (has(sql, /SELECT name FROM stations WHERE id/)) return { rows: [{ name: 'Station A' }] };
  if (has(sql, /SUM\(total\) FROM sales WHERE status='valide'/)) return { rows: [{ revenue: 1000, expenses: 200, sales_count: 3 }] };
  if (has(sql, /AS products/)) return { rows: [{ products: 5, low_stock: 1 }] };
  if (has(sql, /AS employees/)) return { rows: [{ employees: 8, active: 7 }] };
  if (has(sql, /FROM messages m/)) return { rows: [] };
  if (has(sql, /^UPDATE notification_rules/)) { sent.updates.push(p); return { rows: [] }; }
  if (has(sql, /FROM users u JOIN employees e/)) return { rows: [{ email: 'chef@example.ml' }] };
  return { rows: [] };
}
const core = { pool: { query: async (s, p) => q(s, p), connect: async () => ({ query: async (s, p) => q(s, p), release() {} }) },
  tx: async f => f({ query: async () => ({ rows: [] }) }), wrap: f => f, body: () => (a, b, n) => n && n(), need: () => (a, b, n) => n && n(), audit: async () => {}, HttpError: class extends Error {} };
const stubs = { './core': core, './safe': { swallow: (l, fb) => () => fb },
  './contracts': { loadContractForUser: async () => ({ suspended: false, features: { can_use_auto_alerts: true } }), featureOn: (c, k) => c.features[k] === true },
  './mailer': { sendMail: async m => { sent.mails.push(m); } }, './realtime': { notifyConversation() {} },
  './messaging': { deliverSystemMessage: async o => { sent.app.push(o); return { sent: true, recipients: 1 }; } } };
const real = Module._load;
Module._load = function (req, parent) { if (parent && /src[\\/](scheduled_reports|notification_rules|report_content)\.js$/.test(parent.filename) && stubs[req]) return stubs[req]; return real.apply(this, arguments); };
const rc = require('../src/report_content.js'); const nr = require('../src/notification_rules.js');
const rule = { id: 3, client_id: 1, station_id: null, name: 'Rapport du soir', trigger_event: 'on_schedule', frequency: 'daily', priority: 'important',
  email_mode: 'system_default', report_keys: [], recipient_user_ids: [1], email_recipients: ['dg@example.ml'], delivery_channels: ['app', 'email'], last_sent_at: null };
(async () => {
  // 1) chaque rapport du catalogue produit un contenu réel
  const expect = { direction_digest: /DIGEST DIRECTION[\s\S]*250 000 FCFA/, eod: /FIN DE JOURNÉE[\s\S]*Pompe 1/, reconciliation: /RAPPROCHEMENT[\s\S]*Anomalies de quart signalées : 2/,
    sales: /VENTES[\s\S]*Gasoil/, stock: /Huile 5L/, expenses: /DÉPENSES[\s\S]*Entretien/, financial_summary: /SITUATION FINANCIÈRE/, operational_alerts: /ALERTES OPÉRATIONNELLES/,
    stock_summary: /STOCKS[\s\S]*Produits actifs/, hr_summary: /PERSONNEL[\s\S]*Employés actifs : 7/, shifts: /QUARTS DE SERVICE[\s\S]*clôturés : 3/, invoices: /FACTURATION[\s\S]*reste dû 90 000/, audit: /JOURNAL D’AUDIT[\s\S]*ventes : 5/ };
  for (const [k, re] of Object.entries(expect)) {
    const txt = await rc.buildRuleReports(core.pool, { ...rule, report_keys: [k] });
    assert(re.test(txt), `rapport « ${k} » sans contenu attendu : ${txt.slice(0, 200)}`);
  }
  // 2) onlyKey : seul le rapport déclencheur est envoyé
  const only = await rc.buildRuleReports(core.pool, { ...rule, report_keys: ['sales', 'expenses'] }, { onlyKey: 'expenses' });
  assert(/DÉPENSES/.test(only) && !/VENTES/.test(only), 'onlyKey ignoré');
  // 3) l'envoi (application + e-mail) contient le contenu des rapports
  const res = await nr.deliverRule({ ...rule, report_keys: ['sales', 'invoices'] }, { trigger: 'on_schedule' });
  assert.strictEqual(res.errors.length, 0, res.errors.join('|'));
  assert(/VENTES[\s\S]*FACTURATION/.test(sent.app[0].body), 'message application sans contenu');
  assert(/VENTES[\s\S]*FACTURATION/.test(sent.mails[0].text), 'e-mail sans contenu');
  // 3b) option « joindre les rapports » : fichiers joints à l'e-mail, texte complet conservé dans le message interne
  sent.app.length = 0; sent.mails.length = 0;
  const withFiles = await nr.deliverRule({ ...rule, include_attachments: true, report_keys: ['sales', 'invoices'] }, { trigger: 'on_schedule' });
  assert.strictEqual(withFiles.errors.length, 0, withFiles.errors.join('|'));
  const att = sent.mails[0].attachments;
  assert(Array.isArray(att) && att.length === 2, 'pièces jointes absentes');
  assert(/^sales_\d{4}-\d{2}-\d{2}\.txt$/.test(att[0].filename) && /VENTES[\s\S]*Gasoil/.test(att[0].content), 'fichier ventes');
  assert(/FACTURATION/.test(att[1].content), 'fichier factures');
  assert(!/VENTES/.test(sent.mails[0].text) && /joint à ce message \(2 fichiers\)/.test(sent.mails[0].text), 'le corps de l\u2019e-mail ne doit pas répéter le contenu');
  assert(/VENTES[\s\S]*FACTURATION/.test(sent.app[0].body), 'message interne sans contenu');
  sent.mails.length = 0;
  await nr.deliverRule({ ...rule, include_attachments: false, report_keys: ['sales'] }, { trigger: 'on_schedule' });
  assert.strictEqual(sent.mails[0].attachments, undefined, 'pièces jointes non demandées');
  // 4) un rapport en erreur n'empêche pas les autres
  const bad = { query: async (s, p) => { if (/GROUP BY category/.test(s)) throw new Error('boom'); return q(s, p); } };
  const mix = await rc.buildRuleReports(bad, { ...rule, report_keys: ['expenses', 'shifts'] });
  assert(/momentanément indisponible/.test(mix) && /QUARTS DE SERVICE/.test(mix), 'section en erreur bloque le reste');
  // 5) périodes trimestrielle / annuelle
  const { reportWindow } = require('../src/scheduled_reports.js');
  const qw = reportWindow({ frequency: 'quarterly' }, new Date('2027-01-01T08:00:00Z'));
  assert.deepStrictEqual([qw.start, qw.end, qw.endInclusive], ['2026-10-01', '2027-01-01', '2026-12-31']);
  const aw = reportWindow({ frequency: 'annual' }, new Date('2027-01-01T08:00:00Z'));
  assert.deepStrictEqual([aw.start, aw.end], ['2026-01-01', '2027-01-01']);
  console.log('TOUS LES TESTS OK');
})().catch(e => { console.error('ECHEC:', e.message); process.exit(1); });
