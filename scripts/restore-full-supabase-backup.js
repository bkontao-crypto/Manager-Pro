'use strict';

// Orchestration complète, volontairement limitée aux bases PostgreSQL locales de test.
// Ne jamais utiliser ce programme comme restauration de production.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { Client } = require('pg');
const backup = require('../src/backup');
const storage = require('../src/supabase_storage');
const { readManifest } = require('../src/supabase_storage_restore');
const { restoreObjects } = require('../src/supabase_storage_restore');

function parseArgs(argv) {
  const result = {};
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (key === '--help' || key === '-h') { result.help = true; continue; }
    if (!['--dump', '--storage-export', '--target-prefix'].includes(key) || !argv[i + 1] || argv[i + 1].startsWith('--')) {
      throw new Error('Argument inconnu ou valeur manquante : ' + key);
    }
    const name = ({ '--dump': 'dump', '--storage-export': 'storageExport', '--target-prefix': 'targetPrefix' })[key];
    if (result[name]) throw new Error('Argument répété : ' + key);
    result[name] = argv[++i];
  }
  return result;
}

function validateTargetDatabaseUrl(value) {
  let parsed;
  try { parsed = new URL(String(value || '')); } catch (_) { throw new Error('DATABASE_URL invalide.'); }
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) throw new Error('La destination doit être PostgreSQL.');
  if (!['localhost', '127.0.0.1', '::1'].includes(parsed.hostname)) {
    throw new Error('Sécurité : restauration complète autorisée uniquement vers PostgreSQL local de test.');
  }
  const database = decodeURIComponent(parsed.pathname.replace(/^\/+/, ''));
  if (!database || !/test/i.test(database)) throw new Error('Sécurité : le nom de la base cible doit contenir « test ».');
  if (/prod|production|render|neon/i.test(database)) throw new Error('Destination interdite par la protection anti-production.');
  return { database, url: parsed };
}

function validateInputs(args, env = process.env) {
  if (!args.dump || !args.storageExport || !args.targetPrefix) {
    throw new Error('Usage : node scripts/restore-full-supabase-backup.js --dump <fichier.sql.gz> --storage-export <dossier> --target-prefix <prefixe-test>');
  }
  const dump = path.resolve(args.dump);
  if (!fs.existsSync(dump) || !fs.lstatSync(dump).isFile() || fs.lstatSync(dump).isSymbolicLink()) throw new Error('Dump PostgreSQL absent ou chemin non régulier.');
  const { database } = validateTargetDatabaseUrl(env.DATABASE_URL);
  if (!/^(?:ci|test|sandbox)[a-z0-9/_-]{2,180}$/i.test(args.targetPrefix) || args.targetPrefix.includes('..')) {
    throw new Error('Le préfixe cible doit être explicitement isolé (ci-/test-/sandbox-).');
  }
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY || !env.SUPABASE_STORAGE_BUCKET) {
    throw new Error('Configuration Supabase Storage serveur incomplète.');
  }
  let supabaseHost = '';
  try {
    const parsedSupabase = new URL(env.SUPABASE_URL);
    if (parsedSupabase.protocol !== 'https:') throw new Error();
    supabaseHost = parsedSupabase.hostname;
  } catch (_) { throw new Error('SUPABASE_URL doit être une URL HTTPS valide.'); }
  if (supabaseHost !== 'txherrsevhplpveskyhp.supabase.co' || env.SUPABASE_STORAGE_BUCKET !== 'manager-pro-storage-test') {
    throw new Error('Sécurité : seule l’instance Supabase de test Manager PRO et son bucket privé de test sont autorisés.');
  }
  const manifestInfo = readManifest(args.storageExport);
  if (manifestInfo.manifest.prefix && (args.targetPrefix === manifestInfo.manifest.prefix ||
      args.targetPrefix.startsWith(manifestInfo.manifest.prefix + '/') ||
      manifestInfo.manifest.prefix.startsWith(args.targetPrefix + '/'))) {
    throw new Error('Le préfixe cible doit être distinct et non imbriqué avec le préfixe source.');
  }
  return { dump, storageExport: path.resolve(args.storageExport), targetPrefix: args.targetPrefix, database };
}

function runDatabaseRestore(dumpPath, databaseUrl) {
  const result = spawnSync(process.execPath, [path.join(__dirname, '..', 'src', 'restore.js'), dumpPath], {
    cwd: path.join(__dirname, '..'),
    encoding: 'utf8',
    env: { ...process.env, DATABASE_URL: databaseUrl },
    windowsHide: true,
    maxBuffer: 4 * 1024 * 1024
  });
  if (result.error || result.status !== 0) {
    throw new Error('Restauration PostgreSQL échouée : ' + ((result.stderr || result.stdout || result.error?.message || 'code inconnu').slice(-3000)));
  }
}

async function assertEmptyDatabase(client) {
  const result = await client.query("SELECT count(*)::int AS count FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema') AND table_type='BASE TABLE'");
  if (result.rows[0].count !== 0) throw new Error('La base cible doit être vide. Aucun écrasement ou fusion de données n’est autorisé.');
}

function quoteIdent(value) {
  return '"' + String(value).replace(/"/g, '""') + '"';
}

async function collectStorageReferences(client) {
  // Les références historiques sont réparties dans des colonnes textuelles et JSON :
  // photo_path, file_path, attachment_path, receipt_url, image_path, handwritten_path,
  // storage_ref et app_settings.value. On inspecte toutes les colonnes compatibles.
  const columns = await client.query(
    "SELECT table_schema,table_name,column_name FROM information_schema.columns " +
    "WHERE table_schema='public' AND data_type IN ('text','character varying','character','json','jsonb') " +
    "ORDER BY table_name,ordinal_position"
  );
  const refs = [];
  for (const item of columns.rows) {
    const table = quoteIdent(item.table_schema) + '.' + quoteIdent(item.table_name);
    const column = quoteIdent(item.column_name);
    const result = await client.query(
      'SELECT ' + column + '::text AS reference_value FROM ' + table +
      ' WHERE ' + column + ' IS NOT NULL AND ' + column + "::text ~* 'stored_files:[0-9a-f-]{36}'"
    );
    for (const row of result.rows) {
      const value = String(row.reference_value || '');
      for (const match of value.matchAll(/stored_files:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi)) {
        refs.push({ table: item.table_name, column: item.column_name, value: match[0], id: match[1].toLowerCase() });
      }
    }
  }
  return refs;
}

async function remapDatabaseKeys(client, sourcePrefix, targetPrefix, manifest) {
  const rows = await client.query("SELECT id,storage_key,file_size,sha256 FROM stored_files WHERE storage_provider='supabase' ORDER BY id");
  const expected = new Set(manifest.objects.map(item => item.key));
  const changes = [];
  for (const row of rows.rows) {
    const key = String(row.storage_key || '');
    const relative = sourcePrefix ? (key.startsWith(sourcePrefix + '/') ? key.slice(sourcePrefix.length + 1) : null) : key;
    if (!relative || !expected.has(relative)) throw new Error('La sauvegarde Storage ne couvre pas chaque ligne stored_files externe (id ' + row.id + '). Exporter le préfixe complet.');
    changes.push({ id: row.id, oldKey: key, newKey: targetPrefix + '/' + relative, size: Number(row.file_size), sha256: row.sha256, relative });
  }
  if (changes.length !== manifest.objects.length) throw new Error('Le nombre de lignes stored_files ne correspond pas au manifeste Storage.');
  const manifestByKey = new Map(manifest.objects.map(item => [item.key, item]));
  for (const item of changes) {
    const entry = manifestByKey.get(item.relative);
    if (!entry || entry.size !== item.size || entry.sha256 !== item.sha256) throw new Error('Métadonnées DB/manifeste incohérentes pour ' + item.relative + '.');
  }

  await client.query('BEGIN');
  try {
    for (const item of changes) {
      const updated = await client.query(
        "UPDATE stored_files SET storage_key=$2 WHERE id=$1 AND storage_provider='supabase' AND storage_key=$3",
        [item.id, item.newKey, item.oldKey]
      );
      if (updated.rowCount !== 1) throw new Error('Remappage concurrent ou ambigu pour stored_files ' + item.id + '.');
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
  return changes;
}

async function verifyRestoredState(client, targetPrefix, manifest, changes) {
  const refs = await collectStorageReferences(client);
  const allFileRows = await client.query("SELECT id,storage_provider,storage_key,file_size,sha256 FROM stored_files ORDER BY id");
  const byId = new Map(allFileRows.rows.map(row => [String(row.id).toLowerCase(), row]));
  for (const ref of refs) {
    const row = byId.get(ref.id);
    if (!row) throw new Error('Référence sans ligne stored_files dans ' + ref.table + '.' + ref.column + '.');
    // Les fichiers PostgreSQL conservent leur BYTEA dans le dump SQL.
    // Seuls les objets Supabase sont attendus dans le manifeste Storage.
    if (row.storage_provider === 'supabase' && !String(row.storage_key || '').startsWith(targetPrefix + '/')) {
      throw new Error('Référence Supabase non remappée dans ' + ref.table + '.' + ref.column + '.');
    }
  }
  const fileRows = await client.query("SELECT id,storage_key,file_size,sha256 FROM stored_files WHERE storage_provider='supabase' ORDER BY id");
  if (fileRows.rowCount !== changes.length) throw new Error('Nombre de lignes stored_files modifié pendant la vérification.');
  const inventory = await storage.listObjects(targetPrefix, { maxObjects: 100000 });
  if (inventory.length !== manifest.objects.length) throw new Error('Objets Storage manquants ou orphelins après restauration.');
  const byKey = new Map(inventory.map(item => [item.name, item]));
  for (const row of fileRows.rows) {
    const item = byKey.get(row.storage_key);
    if (!item) throw new Error('Référence DB sans objet Storage : ' + row.id);
    const bytes = await storage.download(row.storage_key);
    if (bytes.length !== Number(row.file_size) || storage.sha256(bytes) !== row.sha256) {
      throw new Error('Taille ou SHA-256 différent pour stored_files ' + row.id + '.');
    }
  }
  const expectedKeys = new Set(changes.map(item => item.newKey));
  for (const item of inventory) if (!expectedKeys.has(item.name)) throw new Error('Objet Storage orphelin : ' + item.name);
  return { storage_references: refs.length, stored_files: fileRows.rowCount, storage_objects: inventory.length };
}

async function restoreFullBackup(args, env = process.env) {
  const checked = validateInputs(args, env);
  const manifestInfo = readManifest(checked.storageExport);
  const client = new Client({ connectionString: env.DATABASE_URL });
  await client.connect();
  let databaseRestored = false;
  let storageRestored = false;
  try {
    await assertEmptyDatabase(client);
    await backup.verifyDump(checked.dump);
    // Base vide obligatoire : aucune table ou donnée existante ne sera écrasée.
    runDatabaseRestore(checked.dump, env.DATABASE_URL);
    databaseRestored = true;

    const storageResult = await restoreObjects(checked.storageExport, { targetPrefix: checked.targetPrefix });
    storageRestored = true;
    const remapped = await remapDatabaseKeys(client, manifestInfo.manifest.prefix, checked.targetPrefix, manifestInfo.manifest);
    const proof = await verifyRestoredState(client, checked.targetPrefix, manifestInfo.manifest, remapped);
    return {
      database: checked.database,
      storage: storageResult,
      verification: proof
    };
  } catch (error) {
    error.message += ' État à examiner : database_restored=' + databaseRestored + ', storage_restore_started=' + storageRestored +
      '. Aucun nettoyage automatique n’a été tenté ; conserver la source et inspecter la destination de test avant toute reprise.';
    throw error;
  } finally {
    await client.end().catch(() => {});
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log('Restauration complète de TEST uniquement : --dump <sql.gz> --storage-export <dossier> --target-prefix <ci-/test-/sandbox->');
    return;
  }
  const result = await restoreFullBackup(args);
  console.log('Restauration complète PostgreSQL + Supabase Storage vérifiée : ' + JSON.stringify(result));
}

if (require.main === module) {
  main().catch(error => { console.error(error.stack || error.message); process.exitCode = 1; });
}

module.exports = { parseArgs, validateTargetDatabaseUrl, validateInputs, assertEmptyDatabase, collectStorageReferences, remapDatabaseKeys, verifyRestoredState, restoreFullBackup };
