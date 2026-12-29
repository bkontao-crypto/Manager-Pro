'use strict';
// Serveur réel sur base JETABLE (nom contenant « test ») : un chemin ou une référence fournis par le navigateur sont refusés.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

(async () => {
  assert.match(new URL(process.env.DATABASE_URL || '').pathname, /test/i, 'Refus : la base doit être une base de test.');
  process.env.PORT = process.env.PORT || '3997';
  process.env.HOST = '127.0.0.1';
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'ci-only-secret-not-for-production-0000000000';
  process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mp-up-'));
  require('../src/server');
  const { pool } = require('../src/core');
  const API = `http://127.0.0.1:${process.env.PORT}/api`;
  const one = async (sql, p) => (await pool.query(sql, p)).rows[0];
  try {
    for (let i = 0; i < 60; i++) { if (await fetch(API + '/health').then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 500)); }
    const tag = 'rc' + Date.now(), password = 'Test#Chemins-2026';
    const hash = require('bcryptjs').hashSync(password, 10);
    const client = (await one('INSERT INTO clients(name) VALUES($1) RETURNING id', [tag])).id;
    await pool.query("INSERT INTO client_contracts(client_id,contract_type,start_date,status,is_indefinite,features) VALUES($1,'standard',CURRENT_DATE,'actif',true,$2::jsonb)",
      [client, JSON.stringify({ can_access_fiscal: true, messaging: true, messaging_attachments: true })]);
    const station = (await one('INSERT INTO stations(name, client_id) VALUES($1,$2) RETURNING id', [tag, client])).id;
    const addUser = async login => {
      const id = (await one("INSERT INTO users(login,role_id,password_hash,client_id) SELECT $1,id,$2,$3 FROM roles WHERE code='GERANT' LIMIT 1 RETURNING id", [login, hash, client])).id;
      await pool.query('INSERT INTO user_stations(user_id,station_id) VALUES($1,$2)', [id, station]);
      return Number(id);
    };
    await addUser(tag);
    const colleague = await addUser(tag + 'b');
    await pool.query("INSERT INTO role_permissions(role_id,permission_id) SELECT r.id,p.id FROM roles r, permissions p WHERE r.code='GERANT' AND p.code='fiscal.access' ON CONFLICT DO NOTHING");
    const login = await (await fetch(API + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: tag, password }) })).json();
    assert.ok(login.token, JSON.stringify(login));
    const call = async (method, url, body) => {
      const r = await fetch(API + url, { method, headers: { Authorization: 'Bearer ' + login.token, 'X-Station-Id': String(station), 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
      return { status: r.status, text: await r.text() };
    };
    const expect = (r, status, label) => assert.strictEqual(r.status, status, label + ' : ' + r.text);

    const emp = (await one("INSERT INTO employees(station_id,matricule,last_name,first_name,position) VALUES($1,$2,'A','B','pompiste') RETURNING id", [station, tag])).id;
    const doc = { employee_id: Number(emp), category: 'permis', title: 'Permis' };
    expect(await call('POST', '/hr/v2/documents', { ...doc, file_path: 'fiscal/999/secret.pdf' }), 400, 'RH avec chemin');
    expect(await call('POST', '/hr/v2/documents', doc), 201, 'RH sans chemin');

    const period = (await one("INSERT INTO fiscal_periods(client_id,module_code,period_type,period_start,period_end) VALUES($1,'tva','month','2026-01-01','2026-01-31') RETURNING id", [client])).id;
    expect(await call('POST', `/fiscal/periods/${period}/documents`, { doc_type: 'x', title: 'x', file_path: 'stored_files:00000000-0000-4000-8000-000000000000.pdf' }), 400, 'fiscal avec chemin');
    expect(await call('POST', `/fiscal/periods/${period}/documents`, { doc_type: 'x', title: 'x' }), 201, 'fiscal sans chemin');

    const expense = { category: 'divers', amount: 500, method: 'especes' };
    const stolen = await call('POST', '/expenses', { ...expense, receipt_url: 'stored_files:00000000-0000-4000-8000-000000000000.png' });
    expect(stolen, 400, 'dépense avec référence interne');
    assert.match(stolen.text, /Référence interne/);

    const root = fs.realpathSync(process.env.UPLOAD_DIR);
    const put = (rel) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, 'contenu'); return p; };
    const other = put(`messaging/${Number(client) + 100000}/secret.txt`);
    const own = put(`messaging/${client}/doc.txt`);
    const send = file_path => call('POST', '/messaging/send-document', { user_id: colleague, file_path, file_name: 'doc.txt', mime_type: 'text/plain' });
    expect(await send(other), 403, 'envoi du fichier d’un autre client');
    const sent = await send(own);
    expect(sent, 201, 'envoi de son propre fichier');
    const conv = JSON.parse(sent.text).conversation_id;
    expect(await call('POST', `/messaging/conversations/${conv}/attachments`, { file_path: other, mime_type: 'text/plain' }), 403, 'pièce jointe d’un autre client');
    expect(await call('POST', `/messaging/conversations/${conv}/attachments`, { file_name: 'a.txt', data_url: 'data:text/plain;base64,Ym9uam91cg==' }), 201, 'pièce jointe normale');
    console.log('Chemins et références fournis par le navigateur refusés ; usages normaux conservés : OK');
  } finally { await pool.end().catch(() => {}); }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
