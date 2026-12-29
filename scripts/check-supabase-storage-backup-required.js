'use strict';
// Vérifie en lecture seule si les objets Supabase doivent être inclus dans une sauvegarde complète.
// Ne retourne jamais de valeur de configuration ni de secret.
require('dotenv').config();
const { Pool } = require('pg');

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL absent : impossible de vérifier les références Storage.');
  const storageValues = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_STORAGE_BUCKET']
    .map(name => String(process.env[name] || '').trim());
  const anyStorageConfig = storageValues.some(Boolean);
  const completeStorageConfig = storageValues.every(Boolean);
  if (anyStorageConfig && !completeStorageConfig) {
    throw new Error('Configuration Supabase Storage partielle : URL, clé serveur et bucket doivent être tous présents.');
  }
  const includeStorage = String(process.env.BACKUP_INCLUDE_SUPABASE_STORAGE || '').trim() === '1';
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1, connectionTimeoutMillis: 10000, query_timeout: 15000 });
  try {
    const schema = await pool.query("SELECT to_regclass('public.stored_files') AS table_name");
    let count = 0;
    if (schema.rows[0]?.table_name) {
      const column = await pool.query(
        "SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='stored_files' AND column_name='storage_provider'"
      );
      if (column.rowCount) {
        const result = await pool.query("SELECT COUNT(*)::bigint AS count FROM public.stored_files WHERE storage_provider='supabase'");
        count = Number(result.rows[0]?.count || 0);
      }
    }
    if (count > 0 && !completeStorageConfig) {
      throw new Error(count + ' fichier(s) Supabase référencé(s), mais la configuration de connexion Storage est absente.');
    }
    if ((count > 0 || completeStorageConfig) && !includeStorage) {
      throw new Error(count + ' fichier(s) Supabase référencé(s) ou configuration Storage active : définissez BACKUP_INCLUDE_SUPABASE_STORAGE=1. Une sauvegarde complète doit aussi inventorier les objets orphelins du bucket.');
    }
    if (includeStorage && !completeStorageConfig) {
      throw new Error('BACKUP_INCLUDE_SUPABASE_STORAGE=1 exige SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY et SUPABASE_STORAGE_BUCKET.');
    }
    process.stdout.write('Contrôle Storage : ' + count + ' ligne(s) Supabase enregistrée(s) ; inclusion ' + (includeStorage ? 'requise et activée' : 'non nécessaire') + '.\\n');
  } finally { await pool.end(); }
}
main().catch(error => { console.error('ÉCHEC contrôle Storage : ' + error.message); process.exitCode = 1; });
