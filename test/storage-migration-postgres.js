'use strict';
// PostgreSQL réel JETABLE et entièrement migré (nom de base contenant « test »), faux Supabase local.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const fakeSupabase = require('./_fake-supabase');

(async () => {
  const url = process.env.DATABASE_URL || '';
  assert.match(new URL(url).pathname, /test/i, 'Refus : la base doit être une base de test.');
  const fake = await fakeSupabase();
  const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mp-up-'));
  process.env.UPLOAD_DIR = uploadDir;
  const { pool } = require('../src/core');
  const files = require('../src/files');
  const { run, rollback } = require('../src/storage_migration');
  const png = n => Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), Buffer.from('contenu-' + n)]);
  const put = (rel, bytes) => { fs.mkdirSync(path.dirname(path.join(uploadDir, rel)), { recursive: true }); fs.writeFileSync(path.join(uploadDir, rel), bytes); };
  const one = async (sql, p) => (await pool.query(sql, p)).rows[0];
  try {
    await pool.query('TRUNCATE storage_migration_journal, stored_files CASCADE');
    const tag = Date.now();
    const client = (await one('INSERT INTO clients(name) VALUES($1) RETURNING id', ['mig-' + tag])).id;
    const other = client + 1000000;
    const station = (await one('INSERT INTO stations(name, client_id) VALUES($1,$2) RETURNING id', ['mig-' + tag, client])).id;
    const role = (await one('SELECT id FROM roles LIMIT 1')).id;
    put('users/a.png', png(1));
    const user = (await one("INSERT INTO users(login,role_id,password_hash,client_id,photo_path) VALUES($1,$2,'x',$3,'users/a.png') RETURNING id", ['mig' + tag, role, client])).id;
    const emp = (await one("INSERT INTO employees(station_id,matricule,last_name,first_name,position,photo_path) VALUES($1,'M1','A','B','pompiste','absent/x.png') RETURNING id", [station])).id;
    const bytea = '550e8400-e29b-41d4-a716-' + String(tag).padStart(12, '0').slice(-12);
    await pool.query("INSERT INTO stored_files(id,storage_key,mime_type,file_size,content) VALUES($1,$2,'image/png',$3,$4)", [bytea, 'old/' + bytea + '.png', png(2).length, png(2)]);
    const sup = (await one('INSERT INTO suppliers(name,station_id,photo_path) VALUES($1,$2,$3) RETURNING id', ['f', station, 'stored_files:' + bytea + '.png'])).id;
    const purchase = (await one('INSERT INTO purchases(supplier_id,station_id) VALUES($1,$2) RETURNING id', [sup, station])).id;
    const att = (await one("INSERT INTO purchase_attachments(station_id,purchase_id,filename,mime,size,data) VALUES($1,$2,'b.pdf','application/pdf',9,$3) RETURNING id", [station, purchase, Buffer.from('%PDF-1.4\n')])).id;
    put(`messaging/${client}/doc.txt`, Buffer.from('bonjour'));
    put(`messaging/${other}/secret.txt`, Buffer.from('secret'));
    const conv = (await one('INSERT INTO conversations(client_id) VALUES($1) RETURNING id', [client])).id;
    const msg = (await one("INSERT INTO messages(client_id,conversation_id,sender_id,body) VALUES($1,$2,$3,'x') RETURNING id", [client, conv, user])).id;
    const addMsg = async p => (await one("INSERT INTO message_attachments(message_id,client_id,file_path,file_name,mime_type) VALUES($1,$2,$3,'doc.txt','text/plain') RETURNING id", [msg, client, p])).id;
    const ok = await addMsg(path.join(uploadDir, `messaging/${client}/doc.txt`));
    const foreign = await addMsg(path.join(uploadDir, `messaging/${other}/secret.txt`));
    const outside = await addMsg('/etc/hostname');
    put('branding/logo.png', png(3));
    const report = (await one("INSERT INTO usage_reports(label,days,pdf) VALUES('mig',30,$1) RETURNING id", [Buffer.from('%PDF-1.7\n')])).id;
    await pool.query("INSERT INTO app_settings(key,value) VALUES($1,$2::jsonb) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value",
      ['mig_branding', JSON.stringify({ logo: 'branding/logo.png', images: ['branding/logo.png'], name: 'X' })]);

    // 1. Inventaire : aucune écriture.
    const dry = await run(pool);
    assert.strictEqual(dry.totals.a_migrer, 6, JSON.stringify(dry));
    assert.strictEqual(dry.totals.manquant, 1);
    assert.strictEqual(dry.totals.suspect, 1);
    assert.strictEqual(dry.totals.hors_dossier, 1);
    assert.strictEqual(fake.objects.size, 0);
    assert.strictEqual((await one('SELECT count(*)::int n FROM storage_migration_journal')).n, 0);

    // 2. Migration par lot puis reprise.
    assert.strictEqual((await run(pool, { apply: true, limit: 2 })).migrated, 2);
    const applied = await run(pool, { apply: true });
    assert.strictEqual(applied.migrated, 4, JSON.stringify(applied));
    assert.strictEqual((await run(pool, { apply: true })).migrated, 0, 'relancer ne duplique rien');
    assert.strictEqual(fake.objects.size, 6);
    assert.strictEqual(applied.historical.rate_percent, 66.7);
    const ref = (await one('SELECT photo_path v FROM users WHERE id=$1', [user])).v;
    assert.deepStrictEqual(await files.read(ref), png(1));
    assert.deepStrictEqual(await files.read('stored_files:' + bytea + '.png'), png(2));
    const a = await one('SELECT data, storage_ref FROM purchase_attachments WHERE id=$1', [att]);
    assert.strictEqual(a.data, null);
    assert.strictEqual((await files.read(a.storage_ref)).toString(), '%PDF-1.4\n');
    const m = await one('SELECT file_path, storage_ref FROM message_attachments WHERE id=$1', [ok]);
    assert.strictEqual(m.file_path, null);
    assert.strictEqual((await files.read(m.storage_ref)).toString(), 'bonjour');
    for (const id of [foreign, outside]) assert.strictEqual((await one('SELECT storage_ref FROM message_attachments WHERE id=$1', [id])).storage_ref, null);
    assert.strictEqual((await one('SELECT photo_path v FROM employees WHERE id=$1', [emp])).v, 'absent/x.png');
    const setting = (await one("SELECT value FROM app_settings WHERE key='mig_branding'")).value;
    assert.match(setting.logo, /^stored_files:/);
    assert.strictEqual(setting.images[0], setting.logo);
    assert.ok(fs.existsSync(path.join(uploadDir, 'users/a.png')), 'la source locale est conservée');
    const rep = await one('SELECT pdf, storage_ref FROM usage_reports WHERE id=$1', [report]);
    assert.strictEqual(rep.pdf, null);
    assert.strictEqual((await files.read(rep.storage_ref)).toString(), '%PDF-1.7\n');

    // Nouveau rapport puis sauvegarde/restauration de plateforme : la ligne du fichier revient avec le rapport.
    const { saveReport } = require('../src/usage_report');
    const fresh = await saveReport('neuf', Buffer.from('%PDF-neuf'), null);
    const saved = await one('SELECT pdf, storage_ref FROM usage_reports WHERE id=$1', [fresh.id]);
    assert.strictEqual(saved.pdf, null);
    assert.strictEqual((await files.read(saved.storage_ref)).toString(), '%PDF-neuf');
    await pool.query('DELETE FROM usage_reports WHERE id=$1', [fresh.id]);
    await files.remove(saved.storage_ref);

    // 3. Retour arrière intégral.
    const back = await rollback(pool);
    assert.deepStrictEqual(back, { restored: 6, failed: [] });
    assert.strictEqual(fake.objects.size, 0);
    assert.strictEqual((await one('SELECT photo_path v FROM users WHERE id=$1', [user])).v, 'users/a.png');
    assert.strictEqual((await one('SELECT count(*)::int n FROM stored_files')).n, 1);
    assert.deepStrictEqual(await files.read('stored_files:' + bytea + '.png'), png(2));
    assert.deepStrictEqual((await one('SELECT pdf FROM usage_reports WHERE id=$1', [report])).pdf, Buffer.from('%PDF-1.7\n'));
    assert.deepStrictEqual((await one('SELECT data FROM purchase_attachments WHERE id=$1', [att])).data, Buffer.from('%PDF-1.4\n'));

    // 4. Suppression : un échec Storage est mis en file ; supprimer le fichier efface aussi la copie source.
    await run(pool, { apply: true });
    const storage = require('../src/supabase_storage');
    const remove = storage.remove;
    const logged = console.error;
    storage.remove = async () => { throw new Error('panne simulée'); };
    console.error = () => {};
    await files.remove('stored_files:' + bytea + '.png');
    storage.remove = remove; console.error = logged;
    assert.strictEqual((await one('SELECT count(*)::int n FROM storage_deletion_outbox WHERE file_id=$1', [bytea])).n, 1);
    assert.strictEqual((await one('SELECT count(*)::int n FROM storage_migration_journal WHERE file_id=$1', [bytea])).n, 0);
    const { processPendingStorageDeletes } = require('../src/storage-deletion-queue');
    assert.strictEqual((await processPendingStorageDeletes(pool)).pending, 0);
    // Ne laisser aucune référence vers le faux bucket, qui disparaît avec ce processus.
    await rollback(pool);
    assert.strictEqual((await one("SELECT count(*)::int n FROM stored_files WHERE storage_provider='supabase'")).n, 0);
    console.log('Migration historique : inventaire, lots, reprise, isolation, retour arrière et file de suppression OK');
  } finally {
    await pool.end(); fake.close(); fs.rmSync(uploadDir, { recursive: true, force: true });
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
