// Tests présences sur serveur réel : node test/pointage.js <login_plateforme> <mot_de_passe>  (API=… ; DATABASE_URL et JWT_SECRET du serveur)
const crypto = require('crypto');
const { Client } = require('pg');
const BASE = process.env.API || 'http://localhost:3000/api';
const [login, password] = process.argv.slice(2);
if (!login || !password) { console.error('Usage: node test/pointage.js <login> <password>'); process.exit(2); }
let token, sid, fails = 0;
const call = async (method, p, body, o = {}) => {
  const t = o.token === undefined ? token : o.token, s = o.sid === undefined ? sid : o.sid;
  const r = await fetch(BASE + p, { method, headers: { 'Content-Type': 'application/json', ...(t && { Authorization: 'Bearer ' + t }), ...(s && { 'X-Station-Id': String(s) }) }, body: body != null ? JSON.stringify(body) : undefined });
  return { s: r.status, j: await r.json().catch(() => null) };
};
const ok = (c, m, r) => { if (c) console.log('  ✔ ' + m); else { fails++; console.log('  ✖ ' + m + (r ? ' → ' + r.s + ' ' + JSON.stringify(r.j) : '')); } };

(async () => {
  const db = new Client({ connectionString: process.env.DATABASE_URL }); await db.connect();
  let r = await call('POST', '/auth/login', { login, password }, { token: null, sid: null }); token = r.j.token;
  const boot = await require('./_bootstrap-client')(call, { tag: 'pt' }); token = boot.token; sid = boot.sid;
  const t = Date.now() % 100000, today = new Date().toISOString().slice(0, 10);
  const mkEmp = async name => (await call('POST', '/employees', { matricule: 'P' + name + t, last_name: name, first_name: 'Test', position: 'pompiste' })).j.id;
  // Employé avec un compte pompiste
  const empA = await mkEmp('Alpha'), empB = await mkEmp('Bravo'), empC = await mkEmp('Charlie'), empD = await mkEmp('Delta');
  r = await call('POST', '/users', { login: 'pomp' + t, password: 'PompTest#2026x', full_name: 'Awa Test', role: 'POMPISTE', station_ids: [sid], employee_id: empA });
  ok(r.s < 300, 'compte pompiste créé', r);
  const userId = r.j.id;
  await db.query('UPDATE employees SET user_id=$1 WHERE id=$2', [userId, empA]);
  const pomp = (await call('POST', '/auth/login', { login: 'pomp' + t, password: 'PompTest#2026x' }, { token: null, sid: null })).j?.token;
  ok(!!pomp, 'connexion pompiste');
  const P = { token: pomp };
  const att = async emp => (await db.query("SELECT * FROM hr_attendance WHERE employee_id=$1 AND work_date=$2", [emp, today])).rows[0];
  const conf = o => call('PUT', '/hr/v2/pointage/config', { employee_pointing: true, mode: 'qr', qr_dynamic: false, auto_sales: true, auto_shift: false, start_time: '', tolerance: 15, ...o });

  console.log('Droits');
  r = await call('GET', '/hr/v2/pointage/day', null, P); ok(r.s === 403, 'pompiste : liste refusée', r);
  r = await call('GET', '/hr/v2/pointage/qr', null, P); ok(r.s === 403, 'pompiste : QR code refusé', r);
  r = await call('POST', '/hr/v2/pointage/mark', { employee_id: empA, work_date: today, status: 'present' }, P); ok(r.s === 403, 'pompiste : saisie refusée', r);
  r = await call('PUT', '/hr/v2/pointage/config', {}, P); ok(r.s === 403, 'pompiste : réglages refusés', r);

  r = await call('GET', '/hr/v2/me/pointage'); ok(r.s === 200 && !r.j.enabled, 'administrateur : pas de pointage', r);
  r = await call('POST', '/hr/v2/me/pointage', { action: 'arrivee' }); ok(r.s === 403, 'administrateur : pointage refusé', r);

  console.log('QR code');
  r = await call('GET', '/hr/v2/me/pointage', null, P); ok(r.s === 200 && r.j.enabled && r.j.mode === 'qr' && r.j.can_arrive, 'état : arrivée possible', r);
  r = await call('POST', '/hr/v2/me/pointage', { action: 'arrivee' }, P); ok(r.s === 400, 'sans scan : refusé', r);
  r = await call('POST', '/hr/v2/me/pointage', { action: 'arrivee', code: 'MPPT.' + sid + '.1.0.' + 'a'.repeat(22) }, P); ok(r.s === 400, 'faux code : refusé', r);
  const code = (v, w, s = sid) => `MPPT.${s}.${v}.${w}.` + crypto.createHmac('sha256', process.env.JWT_SECRET).update(`pointage:${s}:${v}:${w}`).digest('base64url').slice(0, 22);
  r = await call('POST', '/hr/v2/me/pointage', { action: 'arrivee', code: code(1, 0, sid + 999) }, P); ok(r.s === 400, 'code d’une autre station : refusé', r);
  r = await call('GET', '/hr/v2/pointage/qr'); ok(r.s === 200 && r.j.svg.startsWith('<svg'), 'QR code affiché au gérant', r);
  await call('POST', '/hr/v2/pointage/qr/renew', {});
  r = await call('POST', '/hr/v2/me/pointage', { action: 'arrivee', code: code(1, 0) }, P); ok(r.s === 400, 'ancien code annulé : refusé', r);
  await conf({ start_time: '00:00', tolerance: 0 });
  r = await call('POST', '/hr/v2/me/pointage', { action: 'arrivee', code: code(2, 0) }, P); ok(r.s === 200, 'bon code : arrivée', r);
  let a = await att(empA); ok(a.source === 'qr' && a.time_in && (new Date().getUTCHours() + new Date().getUTCMinutes() === 0 || a.status === 'retard'), 'origine QR et retard calculé');
  r = await call('POST', '/hr/v2/me/pointage', { action: 'arrivee', code: code(2, 0) }, P); ok(r.s === 409, 'double arrivée : refusée', r);
  const dep = () => ({ action: 'depart', date: new Date().toISOString().slice(0, 10), time: new Date().toISOString().slice(11, 16) });
  r = await call('POST', '/hr/v2/me/pointage', { action: 'depart' }, P); ok(r.s === 400, 'départ sans date ni heure : refusé', r);
  r = await call('POST', '/hr/v2/me/pointage', { ...dep(), date: '2999-01-01' }, P); ok(r.s === 400, 'départ futur : refusé', r);
  r = await call('POST', '/hr/v2/me/pointage', dep(), P); ok(r.s === 200 && (await att(empA)).time_out_source === 'manuel_employe', 'départ saisi sans scan', r);
  r = await call('POST', '/hr/v2/me/pointage', dep(), P); ok(r.s === 409, 'double départ : refusé', r);
  await conf({ qr_dynamic: true });
  await db.query('DELETE FROM hr_attendance WHERE employee_id=$1', [empA]);
  const w = Math.floor(Date.now() / 60000);
  r = await call('POST', '/hr/v2/me/pointage', { action: 'arrivee', code: code(2, w - 5) }, P); ok(r.s === 400, 'code dynamique expiré : refusé', r);
  r = await call('POST', '/hr/v2/me/pointage', { action: 'arrivee', code: code(2, w) }, P); ok(r.s === 200, 'code dynamique du moment : accepté', r);

  console.log('Mode manuel et désactivation');
  await db.query('DELETE FROM hr_attendance WHERE employee_id=$1', [empA]);
  await conf({ mode: 'manuel' });
  r = await call('POST', '/hr/v2/me/pointage', { action: 'arrivee' }, P); ok(r.s === 200 && (await att(empA)).source === 'manuel_employe', 'arrivée manuelle', r);
  await conf({ employee_pointing: false });
  r = await call('POST', '/hr/v2/me/pointage', { action: 'depart' }, P); ok(r.s === 403, 'pointage employé désactivé : refusé', r);

  console.log('Départ à la déconnexion');
  await conf({ mode: 'manuel' });
  const login2 = async () => (await call('POST', '/auth/login', { login: 'pomp' + t, password: 'PompTest#2026x' }, { token: null, sid: null })).j.token;
  let tk = await login2();
  r = await call('POST', '/auth/logout', {}, { token: tk }); a = await att(empA); ok(r.s === 200 && a.time_out && a.time_out_source === 'deconnexion', 'déconnexion → départ', r);
  P.token = await login2();
  r = await call('GET', '/hr/v2/me/pointage', null, P); ok(r.j.can_depart, 'heure de déconnexion modifiable', r);
  r = await call('POST', '/hr/v2/me/pointage', dep(), P); ok(r.s === 200 && (await att(empA)).time_out_source === 'manuel_employe', 'correction par l’employé', r);
  r = await call('GET', '/shifts/current?own=1', null, P); ok(r.s === 200, 'accueil employé : quart du compte', r);

  console.log('Un seul bouton à la fois');
  const me = async () => (await call('GET', '/hr/v2/me/pointage', null, P)).j;
  await db.query('DELETE FROM hr_attendance WHERE employee_id=$1', [empA]);
  await db.query("INSERT INTO hr_attendance(station_id, employee_id, work_date, status, time_in, source) VALUES ($1,$2,CURRENT_DATE - 2,'present',now() - interval '2 days','manuel_employe')", [sid, empA]);
  let m = await me(); ok(m.can_arrive && !m.can_depart, 'non pointé : arrivée seule, même avec un ancien départ manquant');
  await call('POST', '/hr/v2/me/pointage', { action: 'arrivee' }, P); m = await me(); ok(!m.can_arrive && m.can_depart, 'pointé : départ seul');
  await db.query("UPDATE hr_attendance SET source='vente' WHERE employee_id=$1 AND work_date=CURRENT_DATE", [empA]);
  m = await me(); ok(!m.can_arrive && m.can_depart, 'présence automatique : départ seul');

  console.log('Saisie du gérant');
  r = await call('POST', '/hr/v2/pointage/mark', { employee_id: empB, work_date: today, status: 'present', time_in: '07:55' }); ok(r.s === 200, 'gérant : présent', r);
  r = await call('POST', '/hr/v2/pointage/mark', { employee_id: empB, work_date: today, status: 'absent' }); ok(r.s === 400, 'modification sans motif : refusée', r);
  r = await call('POST', '/hr/v2/pointage/mark', { employee_id: empB, work_date: today, status: 'present', time_out: '17:00', reason: 'Départ oublié' }); ok(r.s === 200, 'correction motivée', r);
  a = await att(empB); ok(a.time_in.toISOString().slice(11, 16) === '07:55' && a.time_out.toISOString().slice(11, 16) === '17:00' && a.correction_reason === 'Départ oublié' && a.previous_values, 'heures et trace conservées');
  r = await call('POST', '/hr/v2/pointage/mark', { employee_id: empB, work_date: today, status: 'absent', reason: 'Erreur de saisie' }); a = await att(empB); ok(r.s === 200 && !a.time_in && !a.time_out, 'absent : heures effacées', r);
  r = await call('POST', '/hr/v2/pointage/mark', { employee_id: empB, work_date: '2999-01-01', status: 'present' }); ok(r.s === 400, 'date future : refusée', r);
  r = await call('POST', '/hr/v2/pointage/mark', { employee_id: 999999, work_date: today, status: 'present' }); ok(r.s === 404, 'employé d’ailleurs : refusé', r);
  r = await call('POST', '/hr/v2/attendance/' + a.id + '/correct', { status: 'present', time_in: '08:10', reason: 'ancienne route' }); ok(r.s === 200, 'ancienne correction avec une heure (était en erreur)', r);
  r = await call('GET', '/hr/v2/pointage/day?date=' + today); ok(r.s === 200 && r.j.rows.length >= 4, 'liste du jour avec les non pointés', r);
  r = await call('GET', '/hr/v2/pointage/summary'); ok(r.s === 200 && r.j.rows.length >= 2, 'historique', r);

  console.log('Filtre entre deux dates');
  const before = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10);
  await call('POST', '/hr/v2/pointage/mark', { employee_id: empC, work_date: before, status: 'present' });
  r = await call('GET', `/hr/v2/pointage/list?from=${before}&to=${today}`); ok(r.s === 200 && r.j.rows.some(x => x.work_date === before) && r.j.rows.some(x => x.work_date === today), 'les deux dates sont incluses', r);
  r = await call('GET', `/hr/v2/pointage/list?from=${before}&to=${before}`); ok(r.s === 200 && r.j.rows.length === 1, 'hors période : écarté', r);
  r = await call('GET', `/hr/v2/pointage/list?from=${today}&to=${before}`); ok(r.s === 400, 'dates inversées : refusées', r);
  r = await call('GET', `/hr/v2/pointage/list?from=${before}&to=${today}`, null, P); ok(r.s === 403, 'pompiste : filtre refusé', r);
  await db.query('DELETE FROM hr_attendance WHERE employee_id=$1', [empC]);

  console.log('Présence automatique (déclencheurs)');
  await conf({ auto_shift: true });
  const reg = (await db.query('SELECT id FROM cash_registers WHERE station_id=$1 LIMIT 1', [sid])).rows[0]
    || (await db.query("INSERT INTO cash_registers(station_id, name) VALUES ($1,'Caisse test') RETURNING id", [sid])).rows[0];
  const sh = (await db.query(`INSERT INTO shifts(station_id, number, shift_date, kind, opened_at, manager_id, cash_register_id, opening_cash, status)
    VALUES ($1,1,CURRENT_DATE,'Matin', now() - interval '1 minute', $2,$3,0,'ouvert') RETURNING id`, [sid, userId, reg.id])).rows[0].id;
  await db.query('INSERT INTO shift_employees(shift_id, employee_id) VALUES ($1,$2)', [sh, empC]);
  a = await att(empC); ok(a && a.source === 'quart', 'affectation au quart → présent');
  const sale = emp => db.query('INSERT INTO sales(station_id, shift_id, employee_id, total) VALUES ($1,$2,$3,100)', [sid, sh, emp]);
  await sale(empD); a = await att(empD); ok(a && a.source === 'vente' && a.late_minutes === 0, 'première vente → présent, sans retard');
  const first = a.time_in.getTime(); await sale(empD); ok((await att(empD)).time_in.getTime() === first, 'deuxième vente : rien ne change');
  await db.query('DELETE FROM hr_attendance WHERE employee_id=$1', [empB]);
  await call('POST', '/hr/v2/pointage/mark', { employee_id: empB, work_date: today, status: 'absent' });
  await sale(empB); ok((await att(empB)).status === 'absent', 'la saisie du gérant n’est jamais écrasée');
  await db.query("UPDATE shifts SET status='ferme', closed_at=now() WHERE id=$1", [sh]); ok((await att(empC)).time_out, 'clôture du quart → départ');
  // Sans la présence par les quarts, et après un départ de déconnexion : la clôture reste la référence.
  await conf({ auto_shift: false });
  await db.query("UPDATE shifts SET status='ouvert', closed_at=NULL WHERE id=$1", [sh]);
  await db.query("UPDATE hr_attendance SET time_in=now() - interval '1 hour', time_out=now() - interval '30 minutes', time_out_source='deconnexion' WHERE employee_id=$1", [empC]);
  await db.query("UPDATE shifts SET status='ferme', closed_at=now() WHERE id=$1", [sh]);
  ok((await att(empC)).time_out_source === 'quart', 'clôture → départ sans réglage, remplace la déconnexion');
  await conf({ auto_sales: false });
  await db.query('DELETE FROM hr_attendance WHERE employee_id=$1', [empD]);
  await db.query("UPDATE shifts SET status='ouvert', closed_at=NULL WHERE id=$1", [sh]);
  await sale(empD); ok(!(await att(empD)), 'option vente désactivée : rien');

  await db.end();
  console.log(fails ? `\n${fails} échec(s)` : '\nTous les tests passent');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
