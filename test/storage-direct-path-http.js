'use strict';
// Serveur réel sur base JETABLE et faux Supabase : aucun chemin fourni par le navigateur n'est accepté.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const fakeSupabase = require('./_fake-supabase');

(async () => {
  assert.match(new URL(process.env.DATABASE_URL || '').pathname, /test/i, 'Refus : la base doit être une base de test.');
  const fake = await fakeSupabase();
  process.env.PORT = process.env.PORT || '3997';
  process.env.HOST = '127.0.0.1';
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'ci-only-secret-not-for-production-0000000000';
  process.env.PLATFORM_RESTORE_ENABLED = '1';
  process.env.CLIENT_RESET_ENABLED = '1';
  process.env.CLIENT_RESTORE_ENABLED = '1';
  process.env.BACKUP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mp-bk-'));
  process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mp-up-'));
  require('../src/server');
  const { pool } = require('../src/core');
  const API = `http://127.0.0.1:${process.env.PORT}/api`;
  try {
    for (let i = 0; i < 60; i++) { if (await fetch(API + '/health').then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 500)); }
    const one = async (sql, p) => (await pool.query(sql, p)).rows[0];
    // Compte gérant d'un client jetable (le Super Admin n'a pas accès aux données métier).
    const tag = 'dp' + Date.now(), password = 'Test#Stockage-2026';
    const client = (await one('INSERT INTO clients(name) VALUES($1) RETURNING id', [tag])).id;
    await pool.query("INSERT INTO client_contracts(client_id,contract_type,start_date,status,is_indefinite,features) VALUES($1,'standard',CURRENT_DATE,'actif',true,$2::jsonb)",
      [client, JSON.stringify({ can_access_fiscal: true })]);
    const station = (await one('INSERT INTO stations(name, client_id) VALUES($1,$2) RETURNING id', [tag, client])).id;
    const user = (await one("INSERT INTO users(login,role_id,password_hash,client_id) SELECT $1,id,$2,$3 FROM roles WHERE code='GERANT' LIMIT 1 RETURNING id",
      [tag, require('bcryptjs').hashSync(password, 10), client])).id;
    await pool.query('INSERT INTO user_stations(user_id,station_id) VALUES($1,$2)', [user, station]);
    const login = await (await fetch(API + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: tag, password }) })).json();
    assert.ok(login.token, JSON.stringify(login));
    const call = (method, url, body) => fetch(API + url, { method, headers: { Authorization: 'Bearer ' + login.token, 'X-Station-Id': String(station), 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
    const emp = (await one("INSERT INTO employees(station_id,matricule,last_name,first_name,position) VALUES($1,$2,'A','B','pompiste') RETURNING id", [station, 'P' + Date.now()])).id;
    const doc = { employee_id: Number(emp), category: 'permis', title: 'Permis' };

    // Droit fiscal explicite pour le rôle du compte de test.
    await pool.query("INSERT INTO role_permissions(role_id,permission_id) SELECT r.id,p.id FROM roles r, permissions p WHERE r.code='GERANT' AND p.code='fiscal.access' ON CONFLICT DO NOTHING");
    let r = await call('POST', '/hr/v2/documents', { ...doc, file_path: 'fiscal/999/secret.pdf' });
    assert.strictEqual(r.status, 400, await r.text());
    r = await call('POST', '/hr/v2/documents', { ...doc, employee_id: 999999999 });
    assert.strictEqual(r.status, 404, 'employé d’une autre station refusé');
    const pdf = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(1.9 * 1024 * 1024, 32)]);
    r = await call('POST', '/hr/v2/documents', { ...doc, data_url: 'data:application/pdf;base64,' + pdf.toString('base64') });
    assert.strictEqual(r.status, 201, await r.clone().text());
    const { id } = await r.json();
    assert.strictEqual(fake.objects.size, 1);
    r = await call('GET', `/hr/v2/documents/${id}/file`);
    assert.strictEqual(r.status, 200);
    assert.ok(Buffer.from(await r.arrayBuffer()).equals(pdf));
    assert.strictEqual((await fetch(API + `/hr/v2/documents/${id}/file`)).status, 401);

    const period = (await one("INSERT INTO fiscal_periods(client_id,module_code,period_type,period_start,period_end) VALUES($1,'tva','month','2026-01-01','2026-01-31') RETURNING id", [client])).id;
    r = await call('POST', `/fiscal/periods/${period}/documents`, { doc_type: 'x', title: 'x', file_path: 'stored_files:00000000-0000-4000-8000-000000000000.pdf' });
    assert.strictEqual(r.status, 400, await r.clone().text());
    r = await call('POST', `/fiscal/periods/${period}/documents`, { doc_type: 'x', title: 'sans pièce' });
    assert.strictEqual(r.status, 201, await r.text());

    r = await call('POST', '/expenses', { category: 'divers', amount: 500, method: 'especes', receipt_url: 'stored_files:00000000-0000-4000-8000-000000000000.png' });
    assert.strictEqual(r.status, 400, 'dépense avec référence interne refusée');

    // Rapport de plateforme dans Storage : sauvegarde, perte de la ligne du fichier, restauration.
    const admin = tag + 'sa';
    await pool.query("INSERT INTO users(login,role_id,password_hash,is_global) SELECT $1,role_id,$2,true FROM users WHERE is_global=true LIMIT 1", [admin, require('bcryptjs').hashSync(password, 10)]);
    const sa = await (await fetch(API + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: admin, password }) })).json();
    assert.ok(sa.token, JSON.stringify(sa));
    const auth = { Authorization: 'Bearer ' + sa.token };
    const report = await require('../src/usage_report').saveReport(tag, Buffer.from('%PDF-plateforme'), null);
    r = await fetch(API + '/admin/maintenance/platform-backups', { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ superadmin_password: password }) });
    assert.strictEqual(r.status, 200, await r.clone().text());
    const archive = Buffer.from(await (await fetch(API + '/admin/maintenance/platform-backups/' + (await r.json()).name, { headers: auth })).arrayBuffer());
    const { storage_ref } = await one('SELECT storage_ref FROM usage_reports WHERE id=$1', [report.id]);
    await pool.query('DELETE FROM usage_reports WHERE id=$1', [report.id]);
    await require('../src/files').remove(storage_ref);
    // Une ligne de fichier ajoutée à l'archive sans être citée par la plateforme ne doit pas être restaurée.
    const zlib = require('zlib');
    const pkg = JSON.parse(zlib.gunzipSync(archive));
    const intrus = '11111111-1111-4111-8111-111111111111';
    pkg.tables.stored_files.rows.push({ ...pkg.tables.stored_files.rows[0], id: intrus, storage_key: 'intrus.pdf' });
    r = await fetch(API + '/admin/maintenance/platform-restore', { method: 'POST', headers: { ...auth, 'Content-Type': 'application/gzip', 'x-superadmin-password': password }, body: zlib.gzipSync(JSON.stringify(pkg)) });
    assert.strictEqual(r.status, 200, await r.text());
    assert.strictEqual(await one('SELECT 1 FROM stored_files WHERE id=$1', [intrus]), undefined);
    const again = await (await fetch(API + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: admin, password }) })).json();
    r = await fetch(API + '/admin/platform/usage-report/file/' + report.id, { headers: { Authorization: 'Bearer ' + again.token } });
    assert.strictEqual(r.status, 200, await r.clone().text());
    assert.strictEqual(Buffer.from(await r.arrayBuffer()).toString(), '%PDF-plateforme', 'le PDF est relisible après restauration');

    // Réglages d'un client : une réinitialisation les conserve, une restauration les remet à leur valeur sauvegardée.
    const saAuth = { Authorization: 'Bearer ' + again.token };
    // Client sans activité : une ligne du journal d'audit (non effaçable) bloque aujourd'hui toute réinitialisation, ici comme sur main.
    const c2 = (await one('INSERT INTO clients(name) VALUES($1) RETURNING id', [tag + 'r'])).id;
    const s2 = (await one('INSERT INTO stations(name, client_id) VALUES($1,$2) RETURNING id', [tag + 'r', c2])).id;
    const key = `client_dp_${c2}`;
    await pool.query("INSERT INTO settings(station_id,key,value) VALUES($1,'dp_reglage','\"avant\"')", [s2]);
    await pool.query('INSERT INTO app_settings(key,value) VALUES($1,$2)', [key, '"avant"']);
    const values = async () => [(await one("SELECT value#>>'{}' AS value FROM settings WHERE station_id=$1 AND key='dp_reglage'", [s2]))?.value, (await one("SELECT value#>>'{}' AS value FROM app_settings WHERE key=$1", [key]))?.value];
    const saPost = (url, body) => fetch(API + url, { method: 'POST', headers: { ...saAuth, 'Content-Type': 'application/json' }, body: JSON.stringify({ superadmin_password: password, ...body }) });
    r = await saPost(`/admin/clients/${c2}/isolated-backups`);
    assert.strictEqual(r.status, 200, await r.clone().text());
    const own = Buffer.from(await (await fetch(API + `/admin/clients/${c2}/isolated-backups/` + (await r.json()).name, { headers: saAuth })).arrayBuffer());
    r = await saPost(`/admin/clients/${c2}/isolated-reset`, { confirmation: 'REINITIALISER CE CLIENT' });
    assert.strictEqual(r.status, 200, await r.clone().text());
    assert.deepStrictEqual(await values(), ['avant', 'avant'], 'la réinitialisation conserve les réglages');
    await pool.query("UPDATE settings SET value='\"apres\"' WHERE station_id=$1 AND key='dp_reglage'", [s2]);
    await pool.query('UPDATE app_settings SET value=$2 WHERE key=$1', [key, '"apres"']);
    r = await fetch(API + `/admin/clients/${c2}/isolated-restore`, { method: 'POST', headers: { ...saAuth, 'Content-Type': 'application/gzip', 'x-superadmin-password': password }, body: own });
    assert.strictEqual(r.status, 200, await r.text());
    assert.deepStrictEqual(await values(), ['avant', 'avant'], 'la restauration remet les réglages sauvegardés');

    const messaging = require('../src/messaging');
    const root = fs.realpathSync(process.env.UPLOAD_DIR);
    messaging.assertClientUploadScope(path.join(root, 'messaging', '7', 'a.pdf'), 7);
    fs.mkdirSync(path.join(root, 'messaging'), { recursive: true });
    for (const bad of ['messaging/8/a.pdf', 'messaging/77/a.pdf', 'fiscal/7/a.pdf']) {
      assert.throws(() => messaging.assertClientUploadScope(path.join(root, bad), 7), /hors de votre organisation/);
    }
    console.log('Dépôts par chemin refusés, document RH déposé et relu, isolation messagerie OK');
  } finally { await pool.end().catch(() => {}); fake.close(); }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
