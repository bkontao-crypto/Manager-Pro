'use strict';
// Serveur réel sur base JETABLE : réinitialiser puis restaurer un client qui a des journaux et un quart clôturé.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

(async () => {
  assert.match(new URL(process.env.DATABASE_URL || '').pathname, /test/i, 'Refus : la base doit être une base de test.');
  Object.assign(process.env, { PORT: process.env.PORT || '3996', HOST: '127.0.0.1', CLIENT_RESET_ENABLED: '1', CLIENT_RESTORE_ENABLED: '1' });
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'ci-only-secret-not-for-production-0000000000';
  process.env.BACKUP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mp-reset-'));
  require('../src/server');
  const { pool } = require('../src/core');
  const API = `http://127.0.0.1:${process.env.PORT}/api`;
  try {
    for (let i = 0; i < 60; i++) { if (await fetch(API + '/health').then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 500)); }
    const id = async (sql, p) => (await pool.query(sql + ' RETURNING id', p)).rows[0].id;
    const tag = 'rz' + Date.now(), password = 'Test#Reinit-2026';
    const hash = require('bcryptjs').hashSync(password, 10);

    // Deux clients : le second sert de témoin d'isolation.
    const make = async (name) => {
      const client = await id('INSERT INTO clients(name) VALUES($1)', [name]);
      const station = await id('INSERT INTO stations(name, client_id) VALUES($1,$2)', [name, client]);
      const user = await id("INSERT INTO users(login,role_id,password_hash,client_id) SELECT $1,id,$2,$3 FROM roles WHERE code='GERANT'", [name, hash, client]);
      await pool.query('INSERT INTO user_stations(user_id,station_id) VALUES($1,$2)', [user, station]);
      const employee = await id("INSERT INTO employees(station_id,matricule,last_name,first_name,position) VALUES($1,'M1','A','B','pompiste')", [station]);
      const register = await id("INSERT INTO cash_registers(station_id,name) VALUES($1,'Caisse')", [station]);
      const shift = await id("INSERT INTO shifts(station_id,number,shift_date,kind,manager_id,cash_register_id,status) VALUES($1,1,CURRENT_DATE,'Matin',$2,$3,'ouvert')", [station, user, register]);
      const sale = await id('INSERT INTO sales(station_id,shift_id,employee_id,total) VALUES($1,$2,$3,1000)', [station, shift, employee]);
      const product = await id("INSERT INTO products(station_id,category_id,name,buy_price,sell_price) SELECT $1,id,'Gasoil',500,600 FROM categories WHERE code='CARBURANT'", [station]);
      const pump = await id("INSERT INTO pumps(station_id,number,name) VALUES($1,1,'P1')", [station]);
      const counter = await id('INSERT INTO pump_counters(pump_id,counter_number,product_id) VALUES($1,1,$2)', [pump, product]);
      await pool.query('INSERT INTO shift_employees(shift_id,employee_id) VALUES($1,$2)', [shift, employee]);
      await pool.query('INSERT INTO meter_readings(shift_id,counter_id,pump_id,product_id,index_start,index_end) VALUES($1,$2,$3,$4,0,10)', [shift, counter, pump, product]);
      await pool.query("INSERT INTO stock_movements(station_id,product_id,kind,quantity) VALUES($1,$2,'entree',100),($1,$2,'vente',-10)", [station, product]);
      await pool.query("UPDATE shifts SET status='ferme', closed_at=now() WHERE id=$1", [shift]);
      await pool.query("INSERT INTO settings(station_id,key,value) VALUES($1,'reglage','1')", [station]);
      await pool.query("INSERT INTO settings(station_id,key,value) VALUES($1,'liste','[\"a\",\"b\"]'),($1,'texte','\"x\"')", [station]);
      const expense = await id("INSERT INTO expenses(station_id,category,amount,method) VALUES($1,'divers',500,'especes')", [station]);
      await pool.query("INSERT INTO expense_receipts(station_id,expense_id,filename,mime,size,data) VALUES($1,$2,'r.pdf','application/pdf',4,$3)", [station, expense, Buffer.from('%PDF')]);
      await pool.query("INSERT INTO audit_logs(station_id,user_id,module,action) VALUES($1,$2,'test','trace')", [station, user]);
      await pool.query("INSERT INTO user_activity_log(station_id,user_id,method,route,module,label) VALUES($1,$2,'POST','/t','Test','Test')", [station, user]);
      await pool.query("INSERT INTO qr_events(station_id,user_id,event,result) VALUES($1,$2,'print','ok')", [station, user]);
      return { client, station, user, shift, sale };
    };
    const a = await make(tag), witness = await make(tag + 't');
    const counts = async (c) => Object.fromEntries(await Promise.all(['sales', 'shifts', 'settings', 'audit_logs', 'user_activity_log', 'qr_events']
      .map(async t => [t, (await pool.query(`SELECT count(*)::int n FROM ${t} WHERE station_id=$1`, [c.station])).rows[0].n])));
    const snapshot = async (c) => (await pool.query(`SELECT (SELECT quantity::text FROM stock WHERE station_id=$1) AS stock,
      (SELECT string_agg(encode(data,'hex'), ';') FROM expense_receipts WHERE station_id=$1) AS justificatifs,
      (SELECT string_agg(key || '=' || value::text, ';' ORDER BY key) FROM settings WHERE station_id=$1) AS reglages,
      (SELECT count(*)::int FROM stock_movements WHERE station_id=$1) AS mouvements,
      (SELECT count(*)::int FROM meter_readings m JOIN shifts s ON s.id=m.shift_id WHERE s.station_id=$1) AS index,
      (SELECT string_agg(concat_ws('|', p.id, p.employee_id, p.work_date, p.status, p.source, date_trunc('milliseconds', p.time_in)), ';' ORDER BY p.id) FROM hr_attendance p WHERE p.station_id=$1) AS presences`, [c.station])).rows[0];
    const before = await counts(a), witnessBefore = await counts(witness), etat = await snapshot(a);
    assert.strictEqual(Number(etat.stock), 90);

    const admin = tag + 'sa';
    await pool.query("INSERT INTO users(login,role_id,password_hash,is_global) SELECT $1,role_id,$2,true FROM users WHERE is_global=true LIMIT 1", [admin, hash]);
    const login = await (await fetch(API + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: admin, password }) })).json();
    assert.ok(login.token, JSON.stringify(login));
    const auth = { Authorization: 'Bearer ' + login.token };
    const post = (url, body) => fetch(API + url, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ superadmin_password: password, ...body }) });

    let r = await post(`/admin/clients/${a.client}/isolated-backups`);
    assert.strictEqual(r.status, 200, await r.clone().text());
    const archive = Buffer.from(await (await fetch(`${API}/admin/clients/${a.client}/isolated-backups/${(await r.json()).name}`, { headers: auth })).arrayBuffer());

    r = await post(`/admin/clients/${a.client}/isolated-reset`, { confirmation: 'REINITIALISER CE CLIENT' });
    assert.strictEqual(r.status, 200, await r.clone().text());
    const reset = await counts(a);
    assert.deepStrictEqual([reset.sales, reset.shifts], [0, 0], 'les données métier sont effacées');
    assert.strictEqual(reset.settings, before.settings, 'les réglages sont conservés');
    for (const t of ['audit_logs', 'user_activity_log', 'qr_events']) assert.ok(reset[t] >= before[t], 'journal conservé : ' + t);
    assert.deepStrictEqual(await counts(witness), witnessBefore, 'aucun autre client touché');

    r = await fetch(`${API}/admin/clients/${a.client}/isolated-restore`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/gzip', 'x-superadmin-password': password }, body: archive });
    assert.strictEqual(r.status, 200, await r.clone().text());
    const restored = await counts(a);
    assert.deepStrictEqual([restored.sales, restored.shifts, restored.settings], [before.sales, before.shifts, before.settings], 'données restaurées');
    assert.deepStrictEqual(await snapshot(a), etat, 'stock, mouvements, index et présences identiques à la sauvegarde');
    assert.strictEqual(restored.qr_events, before.qr_events, 'journal ni effacé ni dupliqué');
    assert.strictEqual((await pool.query('SELECT status FROM shifts WHERE id=$1', [a.shift])).rows[0].status, 'ferme', 'le quart reste clôturé');
    await assert.rejects(pool.query('DELETE FROM audit_logs WHERE station_id=$1', [a.station]), /ajout seul/);
    await assert.rejects(pool.query('DELETE FROM sales WHERE id=$1', [a.sale]), /clôturé/);
    assert.deepStrictEqual(await counts(witness), witnessBefore, 'aucun autre client touché');
    console.log('Réinitialisation et restauration d’un client avec journaux et quart clôturé : OK');
  } finally { await pool.end().catch(() => {}); }
  process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
