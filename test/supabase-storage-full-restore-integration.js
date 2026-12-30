'use strict';
// Test complet : dump PostgreSQL + objets Storage + références métier.
// Réservé à deux bases PostgreSQL locales jetables et au bucket CI de test.
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { Client } = require('pg');
const storage = require('../src/supabase_storage');
const { restoreObjects } = require('../src/supabase_storage_restore');

if (process.env.SUPABASE_STORAGE_TESTS !== '1') {
  console.log('supabase-storage-full-restore-integration : ignoré (SUPABASE_STORAGE_TESTS != 1)');
  process.exit(0);
}
function localTestDatabaseUrl(value, label) {
  const raw = String(value || '');
  let parsed;
  try { parsed = new URL(raw); } catch (_) { throw new Error(label + ' invalide.'); }
  assert.ok(['localhost', '127.0.0.1'].includes(parsed.hostname), label + ' doit viser PostgreSQL local jetable.');
  assert.ok(/test/i.test(parsed.pathname), label + ' doit viser une base dont le nom contient test.');
  assert.ok(['postgres:', 'postgresql:'].includes(parsed.protocol), label + ' doit être une URL PostgreSQL.');
  return raw;
}
const sourceUrl = localTestDatabaseUrl(process.env.SUPABASE_STORAGE_TEST_SOURCE_DATABASE_URL, 'Base source');
const restoreUrl = localTestDatabaseUrl(process.env.SUPABASE_STORAGE_TEST_RESTORE_DATABASE_URL, 'Base de restauration');
assert.notStrictEqual(new URL(sourceUrl).pathname, new URL(restoreUrl).pathname, 'Les bases doivent être distinctes.');
const supabaseUrl = String(process.env.SUPABASE_STORAGE_TEST_URL || '');
const serviceKey = String(process.env.SUPABASE_STORAGE_TEST_SERVICE_ROLE_KEY || '');
const bucket = String(process.env.SUPABASE_STORAGE_TEST_BUCKET || '');
assert.ok(/^https:\/\//.test(supabaseUrl), 'URL HTTPS Supabase de test obligatoire.');
assert.ok(serviceKey.length > 20, 'Clé Service Role du projet de test obligatoire.');
assert.ok(/(?:test|ci|sandbox)/i.test(bucket), 'Bucket explicitement identifié test/ci/sandbox obligatoire.');
assert.ok(!/iujkjwksziaemfqbaqaz|manager-pro-669w/i.test(supabaseUrl), 'Projet de production interdit.');
process.env.SUPABASE_URL = supabaseUrl;
process.env.SUPABASE_SERVICE_ROLE_KEY = serviceKey;
process.env.SUPABASE_STORAGE_BUCKET = bucket;
process.env.FILE_STORAGE_BACKEND = 'supabase';

const runId = crypto.randomUUID();
const sourcePrefix = 'ci-full-restore-source-' + runId;
const targetPrefix = 'ci-full-restore-target-' + runId;
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'manager-pro-full-restore-'));
const fixtures = [
  { id: crypto.randomUUID(), key: 'logo.png', mime: 'image/png', bytes: Buffer.from([137,80,78,71,13,10,26,10,1,2,3]) },
  { id: crypto.randomUUID(), key: 'purchases/receipt.pdf', mime: 'application/pdf', bytes: Buffer.from('%PDF-1.7\nsynthetic purchase receipt') },
  { id: crypto.randomUUID(), key: 'messaging/document.txt', mime: 'text/plain', bytes: Buffer.from('Manager PRO synthetic message attachment') }
];
let sourceClient;
let restoreClient;

async function applySourceSchema(client) {
  const migration = name => fs.readFileSync(path.join(__dirname, '..', 'migrations', name), 'utf8');
  await client.query(migration('060_stored_files.sql'));
  await client.query(migration('140_supabase_storage.sql'));
  await client.query('CREATE TABLE purchase_attachments (id BIGSERIAL PRIMARY KEY, data BYTEA NOT NULL); CREATE TABLE expense_receipts (id BIGSERIAL PRIMARY KEY, data BYTEA NOT NULL); CREATE TABLE message_attachments (id BIGSERIAL PRIMARY KEY, file_path TEXT NOT NULL, file_name TEXT NOT NULL DEFAULT \'legacy.pdf\', mime_type TEXT, size_bytes INTEGER);');
  await client.query(migration('142_storage_attachments.sql'));
  await client.query(migration('143_messaging_storage.sql'));
}
async function insertFixtures(client) {
  for (const file of fixtures) {
    const key = sourcePrefix + '/' + file.key;
    const uploaded = await storage.upload(key, file.bytes, file.mime);
    await client.query('INSERT INTO stored_files (id,storage_key,mime_type,file_size,content,storage_provider,sha256) VALUES ($1,$2,$3,$4,NULL,\'supabase\',$5)', [file.id,key,file.mime,file.bytes.length,uploaded.sha256]);
  }
  const ref = file => 'stored_files:' + file.id + '.' + file.key.split('.').pop();
  await client.query('INSERT INTO purchase_attachments(data,storage_ref) VALUES(NULL,$1)', [ref(fixtures[1])]);
  await client.query('INSERT INTO expense_receipts(data,storage_ref) VALUES(NULL,$1)', [ref(fixtures[0])]);
  await client.query('INSERT INTO message_attachments(file_path,storage_ref,file_name,mime_type,size_bytes) VALUES(NULL,$1,$2,$3,$4)', [ref(fixtures[2]),'document.txt',fixtures[2].mime,fixtures[2].bytes.length]);
}
async function remapRestoredKeys(client) {
  // Le dump conserve les clés source ; remapper chaque chemin explicitement vers la destination.
  const rows = await client.query("SELECT id,storage_key FROM stored_files WHERE storage_provider='supabase'");
  const matching = rows.rows.filter(row => row.storage_key.startsWith(sourcePrefix + '/'));
  assert.strictEqual(matching.length, fixtures.length, 'Chaque clé Storage source doit être présente dans PostgreSQL.');
  await client.query('BEGIN');
  try {
    for (const row of matching) {
      const destinationKey = targetPrefix + row.storage_key.slice(sourcePrefix.length);
      const updated = await client.query('UPDATE stored_files SET storage_key=$2 WHERE id=$1 AND storage_provider=\'supabase\'', [row.id,destinationKey]);
      assert.strictEqual(updated.rowCount, 1, 'La clé Storage doit être remappée exactement une fois.');
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}
async function verifyAllReferences(client, expectedPrefix) {
  const refs = await client.query("SELECT 'purchase_attachments' AS source,storage_ref FROM purchase_attachments WHERE storage_ref IS NOT NULL UNION ALL SELECT 'expense_receipts',storage_ref FROM expense_receipts WHERE storage_ref IS NOT NULL UNION ALL SELECT 'message_attachments',storage_ref FROM message_attachments WHERE storage_ref IS NOT NULL");
  const files = await client.query("SELECT id,storage_key,file_size,sha256 FROM stored_files WHERE storage_provider='supabase' ORDER BY id");
  assert.strictEqual(refs.rowCount, fixtures.length, 'Toutes les pièces jointes synthétiques doivent être présentes.');
  assert.strictEqual(files.rowCount, fixtures.length, 'Toutes les lignes stored_files externes doivent être présentes.');
  const byId = new Map(files.rows.map(row => [String(row.id),row]));
  for (const refRow of refs.rows) {
    const match = /^stored_files:([0-9a-f-]{36})\./i.exec(refRow.storage_ref || '');
    assert.ok(match, 'Référence invalide dans ' + refRow.source);
    assert.ok(byId.has(match[1]), 'Référence DB sans ligne stored_files : ' + refRow.source);
  }
  const inventory = await storage.listObjects(expectedPrefix);
  assert.strictEqual(inventory.length, files.rowCount, 'Objet Storage manquant ou orphelin dans le préfixe restauré.');
  const inventoryByKey = new Map(inventory.map(item => [item.name,item]));
  for (const row of files.rows) {
    assert.ok(row.storage_key.startsWith(expectedPrefix + '/'), 'Clé DB non remappée vers le préfixe restauré.');
    assert.ok(inventoryByKey.has(row.storage_key), 'Référence stored_files sans objet Storage : ' + row.id);
    const bytes = await storage.download(row.storage_key);
    assert.strictEqual(bytes.length, Number(row.file_size), 'Taille différente pour ' + row.id);
    assert.strictEqual(storage.sha256(bytes), row.sha256, 'SHA-256 différent pour ' + row.id);
  }
  const referenced = new Set(files.rows.map(row => row.storage_key));
  for (const item of inventory) assert.ok(referenced.has(item.name), 'Objet Storage orphelin : ' + item.name);
  return { attachment_references: refs.rowCount, stored_files: files.rowCount, storage_objects: inventory.length };
}
async function cleanup(prefix) {
  const objects = await storage.listObjects(prefix);
  for (const item of objects) await storage.remove(item.name);
  const remaining = await storage.listObjects(prefix);
  if (remaining.length) throw new Error('Nettoyage incomplet du préfixe synthétique ' + prefix);
}

(async () => {
  try {
    sourceClient = new Client({ connectionString: sourceUrl });
    restoreClient = new Client({ connectionString: restoreUrl });
    await sourceClient.connect();
    await restoreClient.connect();
    const existing = await restoreClient.query("SELECT count(*)::int AS count FROM information_schema.tables WHERE table_schema='public'");
    assert.strictEqual(existing.rows[0].count, 0, 'La base de restauration doit être vide avant le test.');
    await applySourceSchema(sourceClient);
    await insertFixtures(sourceClient);

    // Exécuter le vrai script PowerShell de sauvegarde complète, puis restaurer
    // exclusivement les composants extraits de son ZIP dans les cibles jetables.
    const backupDir = path.join(tempRoot, 'backup-output');
    const uploadDir = path.join(tempRoot, 'uploads-source');
    const archiveDir = path.join(tempRoot, 'archives');
    const extractDir = path.join(tempRoot, 'archive-extracted');
    fs.mkdirSync(backupDir);
    fs.mkdirSync(uploadDir);
    fs.mkdirSync(archiveDir);
    const localUpload = Buffer.from('Manager PRO synthetic local upload — ZIP round trip');
    fs.mkdirSync(path.join(uploadDir, 'receipts'), { recursive: true });
    fs.writeFileSync(path.join(uploadDir, 'receipts', 'local-receipt.txt'), localUpload);

    process.env.DATABASE_URL = sourceUrl;
    process.env.BACKUP_DIR = backupDir;
    process.env.UPLOAD_DIR = uploadDir;
    process.env.BACKUP_INCLUDE_SUPABASE_STORAGE = '1';
    process.env.SUPABASE_STORAGE_BACKUP_PREFIX = sourcePrefix;
    const backupScript = path.join(__dirname, '..', 'scripts', 'windows', 'backup-complete.ps1');
    const backupRun = spawnSync('pwsh', ['-NoLogo', '-NoProfile', '-File', backupScript, '-DestinationRoot', archiveDir], {
      cwd: path.join(__dirname, '..'),
      env: process.env,
      encoding: 'utf8',
      maxBuffer: 8 * 1024 * 1024
    });
    assert.strictEqual(backupRun.status, 0,
      'Le script PowerShell doit créer le ZIP complet. stdout=' + (backupRun.stdout || '') + ' stderr=' + (backupRun.stderr || ''));
    const archives = fs.readdirSync(archiveDir).filter(name => /^smp-complete-.*\.zip$/i.test(name));
    assert.strictEqual(archives.length, 1, 'Une seule archive ZIP complète doit être produite.');
    const archivePath = path.join(archiveDir, archives[0]);
    assert.ok(fs.statSync(archivePath).size > 0, 'Archive ZIP non vide obligatoire.');

    let extractRun;
    if (process.platform === 'win32') {
      // Utiliser le moteur ZIP natif Windows (Expand-Archive), sans dépendre de unzip.exe.
      const extractorScript = path.join(tempRoot, 'extract-archive.ps1');
      fs.writeFileSync(extractorScript,
        'param([string]$Archive, [string]$Destination)\n' +
        '$ErrorActionPreference = "Stop"\n' +
        'Expand-Archive -LiteralPath $Archive -DestinationPath $Destination -Force\n',
        'utf8');
      extractRun = spawnSync('pwsh', ['-NoLogo', '-NoProfile', '-File', extractorScript, archivePath, extractDir],
        { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024, windowsHide: true });
    } else {
      extractRun = spawnSync('unzip', ['-q', archivePath, '-d', extractDir],
        { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
    }
    assert.strictEqual(extractRun.status, 0,
      'Extraction indépendante du ZIP échouée : ' + (extractRun.stderr || extractRun.stdout || extractRun.error?.message || 'code inconnu'));
    const archiveManifestPath = path.join(extractDir, 'MANIFEST.json');
    assert.ok(fs.existsSync(archiveManifestPath), 'MANIFEST.json absent du ZIP.');
    const archiveManifestText = fs.readFileSync(archiveManifestPath, 'utf8');
    const archiveManifest = JSON.parse(archiveManifestText);
    assert.strictEqual(archiveManifest.file_count, archiveManifest.files.length, 'Nombre de fichiers du manifeste incorrect.');
    assert.ok(!archiveManifestText.includes(serviceKey), 'Une clé Service Role ne doit jamais être archivée.');
    assert.ok(!archiveManifest.files.some(item => /(^|\/)\.env$/i.test(String(item.path).replace(/\\/g, '/'))), '.env ne doit jamais être archivé.');
    const listedPaths = new Set(archiveManifest.files.map(item => String(item.path || '').replace(/\\/g, '/')));
    const walkFiles = (directory, prefix = '') => fs.readdirSync(directory, { withFileTypes: true }).flatMap(item => {
      const relative = prefix ? prefix + '/' + item.name : item.name;
      const full = path.join(directory, item.name);
      return item.isDirectory() ? walkFiles(full, relative) : [relative];
    });
    const extractedPaths = walkFiles(extractDir).filter(name => name !== 'MANIFEST.json');
    assert.deepStrictEqual(extractedPaths.sort(), [...listedPaths].sort(), 'Le contenu extrait doit correspondre exactement au manifeste.');
    assert.ok(path.basename(archiveManifest.database_dump) === archiveManifest.database_dump, 'Nom du dump invalide dans le manifeste.');
    for (const entry of archiveManifest.files) {
      const relative = String(entry.path || '').replace(/\\/g, '/');
      assert.ok(relative && !relative.startsWith('/') && !relative.split('/').includes('..'), 'Chemin dangereux dans le manifeste : ' + relative);
      const filePath = path.join(extractDir, ...relative.split('/'));
      assert.ok(fs.existsSync(filePath), 'Fichier absent après extraction : ' + relative);
      assert.strictEqual(fs.statSync(filePath).size, Number(entry.size), 'Taille incorrecte après extraction : ' + relative);
      const digest = crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex').toUpperCase();
      assert.strictEqual(digest, String(entry.sha256).toUpperCase(), 'SHA-256 incorrect après extraction : ' + relative);
      assert.ok(!fs.readFileSync(filePath).includes(Buffer.from(serviceKey)), 'Secret trouvé dans l’archive : ' + relative);
    }
    const extractedUpload = path.join(extractDir, 'uploads', 'receipts', 'local-receipt.txt');
    assert.deepStrictEqual(fs.readFileSync(extractedUpload), localUpload, 'Le fichier local UPLOAD_DIR doit être conservé octet pour octet.');

    const dumpPath = path.join(extractDir, 'database', archiveManifest.database_dump);
    const exportDir = path.join(extractDir, 'supabase-storage');
    assert.ok(fs.existsSync(dumpPath), 'Dump PostgreSQL absent de l’archive.');
    assert.ok(fs.existsSync(path.join(exportDir, 'MANIFEST.storage.json')), 'Manifeste Storage absent de l’archive.');
    const completeRestore = await require('../scripts/restore-full-supabase-backup').restoreFullBackup(
      { dump:dumpPath, storageExport:exportDir, targetPrefix },
      { ...process.env, DATABASE_URL:restoreUrl }
    );
    assert.strictEqual(completeRestore.storage.restored,fixtures.length);
    assert.strictEqual(completeRestore.storage.skipped,0);
    assert.deepStrictEqual(completeRestore.verification,{
      storage_references:fixtures.length, stored_files:fixtures.length, storage_objects:fixtures.length
    });
    const proof = await verifyAllReferences(restoreClient,targetPrefix);
    assert.deepStrictEqual(proof,{attachment_references:fixtures.length,stored_files:fixtures.length,storage_objects:fixtures.length});

    const resumed = await restoreObjects(exportDir,{targetPrefix});
    assert.strictEqual(resumed.restored,0);
    assert.strictEqual(resumed.skipped,fixtures.length);

    const firstRow = (await restoreClient.query("SELECT storage_key FROM stored_files WHERE storage_provider='supabase' ORDER BY id LIMIT 1")).rows[0];
    const firstFixture = fixtures.find(file => firstRow.storage_key.endsWith('/'+file.key));
    await storage.remove(firstRow.storage_key);
    await assert.rejects(() => verifyAllReferences(restoreClient,targetPrefix),/Objet Storage manquant ou orphelin/);
    await storage.upload(firstRow.storage_key,firstFixture.bytes,firstFixture.mime);

    const orphanKey = targetPrefix+'/orphan-unreferenced.bin';
    await storage.upload(orphanKey,Buffer.from('orphan test'),'application/octet-stream');
    await assert.rejects(() => verifyAllReferences(restoreClient,targetPrefix),/Objet Storage manquant ou orphelin/);
    await storage.remove(orphanKey);

    const finalProof = await verifyAllReferences(restoreClient,targetPrefix);
    assert.deepStrictEqual(finalProof,proof);
    console.log('Supabase full backup/restore integration : PostgreSQL dump + Storage + DB references + SHA-256 + resume + orphan checks + cleanup OK');
  } finally {
    if (sourceClient) await sourceClient.end().catch(() => {});
    if (restoreClient) await restoreClient.end().catch(() => {});
    try { await cleanup(targetPrefix); } finally {
      try { await cleanup(sourcePrefix); } finally { fs.rmSync(tempRoot,{recursive:true,force:true}); }
    }
  }
})().catch(error => { console.error(error.stack||error.message); process.exitCode=1; });
