// Espace « Gestion des écarts » : isolation employé / responsable, filtres et totaux — test d'intégration (base de TEST, serveur démarré).
// Usage : DATABASE_URL=<base de test> node test/gaps-space.js <login> <mot_de_passe>
const { Client } = require('pg');
const BASE = process.env.API || 'http://localhost:3000/api';
const [login, password] = process.argv.slice(2);
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(BASE) || !password || !/@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL || '')) { console.error('API et base locales, identifiants requis.'); process.exit(2); }
let token, sid;
const call = async (method, p, body) => {
  const r = await fetch(BASE + p, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }), ...(sid && { 'X-Station-Id': String(sid) }) }, body: body ? JSON.stringify(body) : undefined });
  return { s: r.status, j: await r.json().catch(() => null) };
};
const ok = (c, m, r) => { if (!c) throw new Error(m + (r ? ' → ' + r.s + ' ' + JSON.stringify(r.j) : '')); console.log('  ✔ ' + m); };
const connect = async (l, p) => { token = null; const r = await call('POST', '/auth/login', { login: l, password: p }); ok(r.s === 200, 'connexion ' + l, r); token = r.j.token; };
(async () => {
  const t = Date.now() % 1000000, db = new Client({ connectionString: process.env.DATABASE_URL }); await db.connect();
  try {
    await connect(login, password);
    let r = await call('POST', '/admin/clients', { name: `Gap ${t}`, owner_login: `gap${t}`, owner_password: 'OwnerPass#2026x', invoice_amount: 1 });
    ok(r.s < 300, 'station de test', r); const station = r.j.station_id;
    await connect(`gap${t}`, 'OwnerPass#2026x'); sid = station; const owner = token;
    const emps = [], logins = [];
    for (const n of ['A', 'B']) {
      const e = await call('POST', '/employees', { last_name: 'Gap' + n, first_name: 'P', position: 'pompiste' }); ok(e.s === 201, 'employé ' + n, e);
      const l = `gp${n.toLowerCase()}${t}`; const u = await call('POST', '/users', { login: l, password: 'EmpPass#2026xy', full_name: 'Gap ' + n, role: 'POMPISTE', station_ids: [station], employee_id: e.j.id });
      ok(u.s < 300, 'compte ' + n, u);
      await db.query('UPDATE users SET must_change_password = false WHERE id = $1', [u.j.id]).catch(() => {});
      emps.push(e.j.id); logins.push(l);
    }
    const shift = async (number, day) => (await db.query("INSERT INTO shifts(station_id, number, status, shift_date, opened_at, closed_at, kind, manager_id, cash_register_id) VALUES ($1,$2,'ferme',$4,$3,$3,'matin',(SELECT id FROM users WHERE login=$5),(SELECT id FROM cash_registers WHERE station_id=$1 LIMIT 1)) RETURNING id", [station, number, day + 'T12:00:00Z', day, `gap${t}`])).rows[0].id;
    const s1 = await shift(1, '2026-03-10'), s2 = await shift(2, '2026-04-10');
    const gap = (sh, emp, kind, amount) => db.query('INSERT INTO employee_gaps(station_id, shift_id, employee_id, kind, amount) VALUES ($1,$2,$3,$4,$5)', [station, sh, emp, kind, amount]);
    await gap(s1, emps[0], 'caisse', -1000); await gap(s1, emps[1], 'caisse', 250); await gap(s2, emps[0], 'caisse', -500); await gap(s2, null, 'stock', -12.5);

    const q = '/hr/gaps/space?from=2026-03-01&to=2026-04-30', sum = (j, k) => j.sums.filter(x => x.kind === k).reduce((a, x) => a + Number(x.total), 0);
    r = await call('GET', q); ok(r.s === 200 && r.j.scope === 'all' && r.j.count === 4 && sum(r.j, 'caisse') === -1250 && sum(r.j, 'stock') === -12.5, 'responsable : tout, argent et quantités séparés', r);
    r = await call('GET', '/hr/gaps/space?from=2026-04-01&to=2026-04-30'); ok(r.j.count === 2, 'filtre entre deux dates', r);
    r = await call('GET', q + '&employee_id=' + emps[1]); ok(r.j.count === 1 && sum(r.j, 'caisse') === 250, 'filtre par employé', r);
    r = await call('GET', q + '&employee_id=none'); ok(r.j.count === 1 && r.j.rows[0].employee_id === null, 'non attribués', r);
    r = await call('GET', '/hr/gaps/space?from=2026-05-01&to=2026-04-01'); ok(r.s === 400, 'période inversée refusée', r);

    await connect(logins[0], 'EmpPass#2026xy');
    for (const extra of ['', '&employee_id=' + emps[1], '&employee_id=none']) {
      r = await call('GET', q + extra);
      ok(r.s === 200 && r.j.scope === 'own' && r.j.count === 2 && r.j.rows.every(g => Number(g.employee_id) === Number(emps[0])) && sum(r.j, 'caisse') === -1500 && !r.j.employees.length, 'employé : uniquement les siens' + (extra ? ' malgré ' + extra : ''), r);
    }
    token = owner; r = await call('GET', q); ok(r.j.count === 4, 'lecture sans effet sur les données', r);
    console.log('✔ Espace de gestion des écarts OK');
  } finally { await db.end(); }
})().catch(e => { console.error('✖ ' + e.message); process.exit(1); });
