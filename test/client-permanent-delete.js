// Suppression définitive d'un compte client (Super Admin) — test d'intégration.
// Usage : node test/client-permanent-delete.js <superadmin> <mot_de_passe>
// Prérequis : serveur démarré sur une base de TEST migrée jusqu'à 141 avec CLIENT_DELETE_ENABLED=1 et BACKUP_DIR dédié ;
// DATABASE_URL pointe vers cette même base (le test y insère des lignes d'essai). Ne JAMAIS lancer sur la production.
require('dotenv').config();
const crypto = require('crypto');
const zlib = require('zlib');
const { Pool } = require('pg');
const BASE = process.env.API || 'http://localhost:3000/api';
const [login, password] = process.argv.slice(2);
if (!login || !password || !process.env.DATABASE_URL) { console.error('Usage : DATABASE_URL=... node test/client-permanent-delete.js <superadmin> <mot_de_passe>'); process.exit(2); }
if (!/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\//.test(BASE)) { console.error('REFUS DE SÉCURITÉ : API locale uniquement.'); process.exit(2); }
{ const u = new URL(process.env.DATABASE_URL), name = decodeURIComponent(u.pathname.replace(/^\//, ''));
  if (!['localhost', '127.0.0.1', '::1'].includes(u.hostname.replace(/^\[|\]$/g, '')) && !u.searchParams.get('host')?.startsWith('/') || !/(^|[_-])(test|ci)([_-]|$)/i.test(name)) { console.error('REFUS DE SÉCURITÉ : base PostgreSQL locale dédiée, nommée avec test ou ci, requise.'); process.exit(2); } }
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
let token, fails = 0;
const ok = (c, m) => { if (c) console.log('  ✔ ' + m); else { fails++; console.log('  ✖ ' + m); } };
const call = async (method, p, body) => {
  const r = await fetch(BASE + p, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) }, body: body != null ? JSON.stringify(body) : undefined });
  return { s: r.status, j: await r.json().catch(() => null) };
};
const q = (sql, a) => pool.query(sql, a).then(r => r.rows);
const one = async (sql, a) => (await q(sql, a))[0];
const PHRASE = 'SUPPRIMER DEFINITIVEMENT CE CLIENT';
const tag = Date.now().toString(36);

async function makeClient(n) {
  const r = await call('POST', '/admin/clients', { name: `Suppr ${n} ${tag}`, owner_login: `own_${n}_${tag}`, owner_password: `OwnerPass#2026${n}`, invoice_amount: 50000 });
  if (r.s !== 201 && r.s !== 200) throw new Error('création client ' + n + ' : ' + r.s + ' ' + JSON.stringify(r.j));
  return { id: r.j.id, name: `Suppr ${n} ${tag}`, station: r.j.station_id, owner: r.j.owner_user_id };
}
/** Jeu d'essai : quart clôturé + vente, dépense avec justificatif, messagerie, journaux en ajout seul, fichiers stockés, réglages propres. */
async function seed(c) {
  const files = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
  for (const f of files) await q(`INSERT INTO stored_files(id,storage_key,mime_type,file_size,content) VALUES ($1,$2,'image/png',4,'\\x89504e47')`, [f, `test/${f}.png`]);
  await q('UPDATE stations SET logo_url=$1 WHERE id=$2', [`stored_files:${files[0]}.png`, c.station]);
  await q('UPDATE users SET photo_path=$1 WHERE id=$2', [`stored_files:${files[1]}.png`, c.owner]);
  const reg = (await one('INSERT INTO cash_registers(station_id,name) VALUES ($1,$2) RETURNING id', [c.station, 'Caisse ' + tag])).id;
  const emp = (await one(`INSERT INTO employees(station_id,matricule,last_name,first_name,position) VALUES ($1,$2,'Test','Employé','pompiste') RETURNING id`, [c.station, 'M' + tag + c.id])).id;
  const sh = await one(`INSERT INTO shifts(station_id,number,shift_date,kind,manager_id,cash_register_id,status) VALUES ($1,1,current_date,'jour',$2,$3,'ouvert') RETURNING id`, [c.station, c.owner, reg]);
  await q('INSERT INTO sales(station_id,shift_id,employee_id,total) VALUES ($1,$2,$3,1500)', [c.station, sh.id, emp]);
  await q(`UPDATE shifts SET status='ferme' WHERE id=$1`, [sh.id]);                        // quart clôturé : le déclencheur interdit alors la suppression hors procédure
  await q(`INSERT INTO expenses(station_id,category,amount,method,receipt_url) VALUES ($1,'divers',500,'especes',$2)`, [c.station, `stored_files:${files[2]}.png`]);
  const conv = await one('INSERT INTO conversations(client_id) VALUES ($1) RETURNING id', [c.id]);
  await q(`INSERT INTO messages(client_id,conversation_id,sender_id,body) VALUES ($1,$2,$3,'bonjour')`, [c.id, conv.id, c.owner]);
  await q(`INSERT INTO audit_logs(station_id,user_id,module,action) VALUES ($1,$2,'test','essai')`, [c.station, c.owner]);                       // journaux en ajout seul
  await q(`INSERT INTO user_activity_log(user_id,station_id,method,route,module,label) VALUES ($1,$2,'GET','/essai','test','essai')`, [c.owner, c.station]);
  await q(`INSERT INTO qr_events(station_id,user_id,event,result) VALUES ($1,$2,'scan_ok','ok')`, [c.station, c.owner]);
  await q(`INSERT INTO app_settings(key,value) VALUES ($1,$2::jsonb)`, [`client_default_banner_${c.id}`, JSON.stringify({ image: `stored_files:${files[0]}.png` })]);
  c.files = files;
  if (String(c.name).startsWith('Suppr A ')) {
    c.settingsOnlyFile = crypto.randomUUID();
    await q(`INSERT INTO stored_files(id,storage_key,mime_type,file_size,content) VALUES ($1,$2,'image/png',4,decode('89504e47','hex'))`, [c.settingsOnlyFile, `test/settings-only-${c.settingsOnlyFile}.png`]);
    await q('INSERT INTO app_settings(key,value) VALUES ($1,$2::jsonb)', [`client_only_logo_${c.id}`, JSON.stringify({ image: `stored_files:${c.settingsOnlyFile}.png` })]);
    c.sharedFile = crypto.randomUUID();
    await q(`INSERT INTO stored_files(id,storage_key,mime_type,file_size,content) VALUES ($1,$2,'image/png',4,decode('89504e47','hex'))`, [c.sharedFile, `test/shared-${c.sharedFile}.png`]);
    await q('INSERT INTO app_settings(key,value) VALUES ($1,$2::jsonb)', [`client_shared_banner_${c.id}`, JSON.stringify({ image: `stored_files:${c.sharedFile}.png` })]);
  }
}
/** Empreinte du périmètre d'un client : nombre de lignes par table portant client_id / station_id. */
async function footprint(c) {
  const tabs = await q(`SELECT table_name,string_agg(column_name,',') cols FROM information_schema.columns WHERE table_schema='public' AND column_name IN ('client_id','station_id') AND table_name NOT IN ('clients','stations') GROUP BY 1 ORDER BY 1`);
  const out = {};
  for (const t of tabs) {
    const cond = [], vals = [c.id];
    if (t.cols.includes('client_id')) cond.push('client_id=$1');
    if (t.cols.includes('station_id')) cond.push('station_id IN (SELECT id FROM stations WHERE client_id=$1)');
    out[t.table_name] = +(await one(`SELECT count(*) n FROM public."${t.table_name}" WHERE ${cond.join(' OR ')}`, vals)).n;
  }
  out.users = +(await one('SELECT count(*) n FROM users WHERE client_id=$1', [c.id])).n;
  out.stations = +(await one('SELECT count(*) n FROM stations WHERE client_id=$1', [c.id])).n;
  return out;
}
const total = f => Object.values(f).reduce((a, b) => a + b, 0);

(async () => {
  console.log('=== Suppression définitive d\'un client ===');
  let r = await call('POST', '/auth/login', { login, password }); ok(r.s === 200, 'connexion Super Admin'); token = r.j.token;
  const A = await makeClient('A'), B = await makeClient('B');
  await seed(A); await seed(B);
  await q('INSERT INTO app_settings(key,value) VALUES ($1,$2::jsonb)', [`client_shared_banner_${B.id}`, JSON.stringify({ image: `stored_files:${A.sharedFile}.png` })]);
  const fa = await footprint(A), fb = await footprint(B);
  ok(total(fa) > 15 && fa.audit_logs > 0 && fa.user_activity_log > 0 && fa.qr_events > 0, `client A peuplé (${total(fa)} lignes liées dont ${fa.audit_logs} journaux d'audit)`);
  const sa = await one('SELECT count(*)::int n FROM stored_files WHERE id = ANY($1::uuid[])', [A.files]); ok(sa.n === 3, '3 fichiers stockés pour A');
  const platBefore = { users: +(await one('SELECT count(*) n FROM users WHERE is_global')).n, roles: +(await one('SELECT count(*) n FROM roles')).n, invoices: +(await one('SELECT count(*) n FROM platform_invoices')).n };

  console.log('--- Garde-fous ---');
  const ep = `/admin/clients/${A.id}/permanent-delete`;
  r = await call('POST', ep, { superadmin_password: 'mauvais', confirmation: PHRASE, client_name: A.name }); ok(r.s === 403, 'mauvais mot de passe : 403');
  r = await call('POST', ep, { superadmin_password: password, confirmation: 'supprimer', client_name: A.name }); ok(r.s === 400, 'phrase de confirmation incorrecte : 400');
  r = await call('POST', ep, { superadmin_password: password, confirmation: PHRASE, client_name: B.name }); ok(r.s === 400, 'nom d\'un autre client : 400');
  r = await call('POST', ep, { superadmin_password: password, confirmation: PHRASE }); ok(r.s === 400, 'nom absent : 400');
  r = await call('POST', `/admin/clients/999999/permanent-delete`, { superadmin_password: password, confirmation: PHRASE, client_name: 'x' }); ok(r.s === 404, 'client inconnu : 404');
  ok(total(await footprint(A)) === total(fa), 'aucune donnée modifiée après les refus');
  const own = await one('SELECT client_id FROM users WHERE login=$1', [login]);
  ok(!own.client_id, 'le compte Super Admin n\'appartient à aucun client');

  console.log('--- Atomicité : un incident en cours de suppression annule tout ---');
  await q(`CREATE OR REPLACE FUNCTION zz_test_block() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'panne simulée'; END $$ LANGUAGE plpgsql`);
  await q('CREATE TRIGGER zz_test_block BEFORE DELETE ON messages FOR EACH ROW EXECUTE FUNCTION zz_test_block()');
  try {
    r = await call('POST', ep, { superadmin_password: password, confirmation: PHRASE, client_name: A.name });
    ok(r.s >= 400, 'panne simulée en cours de suppression : refus (HTTP ' + r.s + ')');
    ok(JSON.stringify(await footprint(A)) === JSON.stringify(fa) && !!(await one('SELECT 1 x FROM clients WHERE id=$1', [A.id])), 'transaction annulée : toutes les lignes de A sont encore là');
    ok((await one('SELECT count(*)::int n FROM stored_files WHERE id = ANY($1::uuid[])', [A.files])).n === 3, 'transaction annulée : fichiers stockés de A conservés');
    ok(!!(await one('SELECT 1 x FROM stored_files WHERE id=$1', [A.settingsOnlyFile])) && !!(await one('SELECT 1 x FROM stored_files WHERE id=$1', [A.sharedFile])), 'transaction annulée : fichiers app_settings exclusif et partagé conservés');
  } finally { await q('DROP TRIGGER zz_test_block ON messages'); await q('DROP FUNCTION zz_test_block()'); }

  console.log('--- Suppression du client A ---');
  const before = await one('SELECT (SELECT count(*) FROM clients)::int c');
  r = await call('POST', ep, { superadmin_password: password, confirmation: PHRASE, client_name: A.name });
  ok(r.s === 200 && r.j.ok, 'suppression acceptée (HTTP ' + r.s + ')' + (r.s !== 200 ? ' : ' + JSON.stringify(r.j) : ''));
  if (r.s === 200) {
    ok(r.j.deleted_rows >= total(fa) - (fa.client_contracts || 0) - (fa.license_history || 0), `${r.j.deleted_rows} lignes supprimées dans ${r.j.deleted_tables} tables`);
    ok(r.j.deleted_files === 4, `fichiers stockés exclusifs supprimés : ${r.j.deleted_files} (${r.j.freed_file_bytes} octets)`);
    const dl = await fetch(`${BASE}/admin/deleted-clients/${A.id}/archives/${encodeURIComponent(r.j.archive)}`, { headers: { Authorization: 'Bearer ' + token } });
    const archiveBytes = Buffer.from(await dl.arrayBuffer());
    ok(dl.status === 200 && archiveBytes.length > 100, 'archive finale téléchargeable après suppression');
    if (dl.status === 200) {
      const pkg = JSON.parse(zlib.gunzipSync(archiveBytes).toString('utf8'));
      const settingRows = pkg.tables.app_settings?.rows || [];
      const archivedFiles = pkg.tables.stored_files?.rows || [];
      ok(settingRows.some(row => row.key === `client_only_logo_${A.id}`), 'archive finale contient le réglage app_settings avec référence fichier exclusive');
      ok(archivedFiles.some(row => String(row.id) === A.settingsOnlyFile && row.content?.type === 'Buffer'), 'archive finale embarque le fichier référencé uniquement par app_settings');
      ok(archivedFiles.some(row => String(row.id) === A.sharedFile && row.content?.type === 'Buffer'), 'archive finale embarque aussi le fichier app_settings partagé');
    }
  }
  ok(!(await one('SELECT 1 x FROM clients WHERE id=$1', [A.id])), 'fiche client A supprimée');
  const fa2 = await footprint(A); ok(total(fa2) === 0, 'plus aucune ligne de A (' + JSON.stringify(Object.entries(fa2).filter(([, v]) => v)) + ')');
  ok((await one('SELECT count(*)::int n FROM stored_files WHERE id = ANY($1::uuid[])', [A.files])).n === 0, 'fichiers stockés exclusifs de A supprimés (stored_files)');
  ok(!(await one('SELECT 1 x FROM stored_files WHERE id=$1', [A.settingsOnlyFile])), 'fichier référencé uniquement par app_settings supprimé');
  ok(!!(await one('SELECT 1 x FROM stored_files WHERE id=$1', [A.sharedFile])), 'fichier partagé conservé dans stored_files');
  ok(!!(await one('SELECT 1 x FROM app_settings WHERE key=$1', [`client_shared_banner_${B.id}`])), 'référence app_settings du client B toujours présente');
  ok(!(await one(`SELECT 1 x FROM app_settings WHERE key=$1`, [`client_default_banner_${A.id}`])), 'réglage propre de A supprimé');
  ok(!(await one(`SELECT 1 x FROM app_settings WHERE key=$1`, [`client_only_logo_${A.id}`])), 'réglage app_settings exclusif supprimé');
  ok(!(await one('SELECT 1 x FROM users WHERE id=$1', [A.owner])), 'comptes utilisateurs de A supprimés');
  const rem = await one(`SELECT count(*)::int n FROM audit_logs WHERE action LIKE 'Suppression définitive du client ${A.id} %'`); ok(rem.n === 1, 'la suppression est tracée dans le journal d\'audit');
  ok((await one('SELECT count(*)::int c FROM clients')).c === before.c - 1, 'un seul client supprimé');
  ok(!!(await one(`SELECT 1 x FROM backup_logs WHERE kind='client-delete' AND status='ok' AND meta->>'client_id'=$1`, [String(A.id)])), 'opération journalisée (backup_logs, client-delete)');

  console.log('--- Isolation : le client B est intact ---');
  const fb2 = await footprint(B); ok(JSON.stringify(fb2) === JSON.stringify(fb), `B inchangé (${total(fb2)} lignes liées)`);
  ok((await one('SELECT count(*)::int n FROM stored_files WHERE id = ANY($1::uuid[])', [B.files])).n === 3, 'fichiers stockés de B conservés');
  ok(!!(await one(`SELECT 1 x FROM app_settings WHERE key=$1`, [`client_default_banner_${B.id}`])), 'réglage propre de B conservé');
  const plat = { users: +(await one('SELECT count(*) n FROM users WHERE is_global')).n, roles: +(await one('SELECT count(*) n FROM roles')).n, invoices: +(await one('SELECT count(*) n FROM platform_invoices')).n };
  ok(plat.users === platBefore.users && plat.roles === platBefore.roles, 'comptes globaux et rôles de la plateforme intacts');
  ok(plat.invoices === platBefore.invoices && (await one('SELECT count(*)::int n FROM platform_invoices WHERE client_id IS NULL')).n >= 1, 'factures de la plateforme conservées (client_id vide)');
  r = await call('POST', '/auth/login', { login: `own_B_${tag}`, password: 'OwnerPass#2026B' }); ok(r.s === 200, 'le gérant de B se connecte toujours');
  r = await call('POST', '/auth/login', { login: `own_A_${tag}`, password: 'OwnerPass#2026A' }); ok(r.s !== 200, 'le gérant de A ne peut plus se connecter');

  console.log('--- Les journaux restent en ajout seul hors suppression ---');
  let blocked = false; try { await q('DELETE FROM audit_logs WHERE id=(SELECT max(id) FROM audit_logs)'); } catch (e) { blocked = /ajout seul/.test(e.message); }
  ok(blocked, 'DELETE direct sur audit_logs toujours refusé');
  blocked = false; try { await q(`UPDATE audit_logs SET module='x' WHERE id=(SELECT max(id) FROM audit_logs)`); } catch (e) { blocked = /ajout seul/.test(e.message); }
  ok(blocked, 'UPDATE sur audit_logs toujours refusé');
  console.log(fails ? `\n${fails} ÉCHEC(S)` : '\nTOUS LES TESTS DE SUPPRESSION DÉFINITIVE PASSENT');
  await pool.end(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('✖ Test interrompu : ' + e.message); process.exit(1); });
