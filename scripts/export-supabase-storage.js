'use strict';
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const { exportObjects, verifyDatabaseInventory } = require('../src/supabase_storage_backup');

function readArg(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : '';
}

async function verifyAgainstDatabase(manifest) {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL absent : comparaison avec stored_files impossible.');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1, connectionTimeoutMillis: 10000, query_timeout: 15000 });
  try {
    const schema = await pool.query("SELECT to_regclass('public.stored_files') AS table_name");
    let rows = [];
    if (schema.rows[0]?.table_name) {
      const columns = await pool.query(
        "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='stored_files'"
      );
      const names = new Set(columns.rows.map(row => row.column_name));
      if (names.has('storage_provider') && names.has('storage_key') && names.has('file_size') && names.has('sha256')) {
        const result = await pool.query(
          "SELECT storage_key,file_size,sha256 FROM public.stored_files WHERE storage_provider='supabase' ORDER BY storage_key"
        );
        rows = result.rows;
      }
    }
    return verifyDatabaseInventory(manifest, rows);
  } finally {
    await pool.end();
  }
}

(async () => {
  const prefix = readArg('--prefix');
  const includeAll = process.argv.includes('--all');
  const verifyDatabase = process.argv.includes('--verify-database');
  const destination = readArg('--destination');
  if ((!prefix && !includeAll) || (prefix && includeAll) || !destination) {
    throw new Error('Usage : node scripts/export-supabase-storage.js (--prefix <préfixe> | --all) --destination <nouveau-dossier> [--verify-database]');
  }
  const result = await exportObjects(path.resolve(destination), { prefix: prefix || '' });
  try {
    if (verifyDatabase) {
      const proof = await verifyAgainstDatabase(result.manifest);
      console.log('Cohérence PostgreSQL/Storage vérifiée : ' + proof.stored_files + ' ligne(s), ' + proof.storage_objects + ' objet(s).');
    }
    console.log('Export Supabase Storage vérifié localement : ' + result.object_count + ' objet(s), ' + result.total_bytes + ' octet(s).');
    console.log('Manifeste : ' + path.join(result.destination, 'MANIFEST.storage.json'));
  } catch (error) {
    fs.rmSync(result.destination, { recursive: true, force: true });
    throw error;
  }
})().catch(error => {
  console.error('Export Supabase Storage échoué : ' + error.message);
  process.exitCode = 1;
});
