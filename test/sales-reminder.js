// Rappel de saisie des ventes — test d'intégration (base de TEST, serveur démarré).
// Usage : node test/sales-reminder.js <login> <mot_de_passe>
require('dotenv').config();
const BASE = process.env.API || 'http://localhost:3000/api';
const [login, password] = process.argv.slice(2);
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(BASE) || !password) { console.error('API locale et identifiants requis.'); process.exit(2); }
const { pool } = require('../src/core');
const nr = require('../src/notification_rules');
let token, sid;
const call = async (method, p, body) => {
  const r = await fetch(BASE + p, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }), ...(sid && { 'X-Station-Id': String(sid) }) }, body: body ? JSON.stringify(body) : undefined });
  return { s: r.status, j: await r.json().catch(() => null) };
};
const ok = (c, m, r) => { if (!c) throw new Error(m + (r ? ' → ' + r.s + ' ' + JSON.stringify(r.j) : '')); console.log('  ✔ ' + m); };
(async () => {
  token = (await call('POST', '/auth/login', { login, password })).j.token;
  const boot = await require('./_bootstrap-client')(call, { tag: 'rappel' });
  token = boot.token; sid = boot.sid;
  const me = (await pool.query('SELECT id, client_id FROM users WHERE login = $1', [boot.ownerLogin])).rows[0];
  const base = { name: 'Rappel des ventes', trigger_event: 'sales_reminder', body_default: 'Pensez à saisir les ventes.', report_keys: ['sales'], recipient_user_ids: [Number(me.id)], send_time: '20:00' };
  ok((await call('POST', '/notification-rules', { ...base, body_default: ' ' })).s === 400, 'message obligatoire');
  ok((await call('POST', '/notification-rules', { ...base, weekdays: [] })).s === 400, 'au moins un jour');
  let r = await call('POST', '/notification-rules', { ...base, weekdays: [1, 3] });
  ok(r.s === 201 && [1, 3].includes(new Date(r.j.next_run_at).getUTCDay()), 'règle créée, prochaine exécution un jour choisi', r);
  const id = r.j.id;
  const sent = async () => Number((await pool.query("SELECT COUNT(*) AS n FROM messages WHERE client_id = $1 AND ref_table = 'notification_rules' AND ref_id = $2 OR (client_id = $1 AND body LIKE 'Pensez à saisir%')", [me.client_id, id])).rows[0].n);
  const due = async () => { await pool.query("UPDATE notification_rules SET next_run_at = now() - interval '1 second' WHERE id = $1", [id]); await nr.dispatchDueNotificationRules(); };
  await due();
  ok(await sent() === 1, 'aucune vente : rappel envoyé');
  const { rows: [msg] } = await pool.query("SELECT body FROM messages WHERE client_id = $1 AND body LIKE 'Pensez%' ORDER BY id DESC LIMIT 1", [me.client_id]);
  ok(/Aucune vente enregistrée aujourd'hui : /.test(msg.body) && !/Rapport/.test(msg.body), 'message avec la station, sans rapport joint');
  const prod = (await call('POST', '/products', { category: 'BOUTIQUE', name: 'Eau' + Date.now(), buy_price: 300, sell_price: 500, initial_stock: 10, min_stock: 1, unit: 'pce' })).j;
  const emp = (await call('POST', '/employees', { matricule: 'R' + (Date.now() % 100000), last_name: 'T', first_name: 'P', position: 'pompiste' })).j;
  const reg = (await call('GET', '/cash/registers')).j[0];
  const fuel = (await call('POST', '/products', { category: 'CARBURANT', name: 'Ess' + Date.now(), buy_price: 700, sell_price: 775, initial_stock: 500, min_stock: 1, unit: 'L' })).j;
  await call('POST', '/pumps', { number: 1, name: 'P1', counters: [{ counter_number: 1, product_id: fuel.id }] });
  const counters = (await call('GET', '/pumps')).j.flatMap(p => p.counters);
  r = await call('POST', '/shifts/open', { kind: 'Matin', cash_register_id: reg.id, opening_cash: 0, opening_reason: 'Essai', employee_ids: [emp.id], counters: counters.map(c => ({ counter_id: c.id, index_start: c.current_index })) });
  ok(r.s === 201, 'quart ouvert', r);
  r = await call('POST', '/sales', { employee_id: emp.id, items: [{ product_id: prod.id, quantity: 1 }], payments: [{ method: 'especes', amount: 500 }] });
  ok(r.s === 201, 'vente saisie', r);
  await due();
  ok(await sent() === 1, 'vente enregistrée : aucun rappel');
  await pool.query("UPDATE sales SET status = 'annule' WHERE station_id = $1", [sid]);
  await due();
  ok(await sent() === 2, 'vente annulée : le rappel repart');
  // Carburant saisi aux compteurs d'un quart clôturé aujourd'hui (sans ligne de vente)
  await pool.query('UPDATE meter_readings SET index_end = index_start + 10 WHERE shift_id IN (SELECT id FROM shifts WHERE station_id = $1)', [sid]);
  await pool.query("UPDATE shifts SET closed_at = now(), status = 'ferme' WHERE station_id = $1", [sid]);
  await due();
  ok(await sent() === 2, 'carburant relevé à la clôture : aucun rappel');
  // Cloisonnement : une station sans vente où le destinataire n'est pas affecté ne lui est pas signalée
  const other = await call('POST', '/stations', { name: 'Autre station' });
  ok(other.s < 300, 'seconde station', other);
  await pool.query('DELETE FROM user_stations WHERE user_id = $1 AND station_id = $2', [me.id, other.j.id]);
  await due();
  ok(await sent() === 2, 'station non affectée : pas de rappel');
  r = await call('POST', `/notification-rules/${id}/test`, {});
  ok(r.s === 200 && r.j.ok, 'bouton Tester', r);
  // Seuls les déclencheurs réellement branchés sont acceptés
  for (const t of ['on_report_update', 'on_report_approve']) ok((await call('POST', '/notification-rules', { ...base, trigger_event: t })).s === 400, t + ' refusé');
  r = await call('POST', '/notification-rules', { ...base, name: 'Clôture', trigger_event: 'on_report_create', report_keys: ['stock'] });
  ok(r.s === 201 && r.j.report_keys.join() === 'shifts', 'clôture de quart : rapport « Quarts de service » imposé', r);
  console.log('Rappel de saisie des ventes : tout est conforme.');
  await pool.end(); process.exit(0);
})().catch(e => { console.error('✖ ' + e.message); process.exit(1); });
