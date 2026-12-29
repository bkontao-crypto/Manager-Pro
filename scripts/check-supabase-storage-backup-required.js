'use strict';
// Vérifie en lecture seule si la base contient des objets Supabase qui doivent être archivés.
// Ne retourne jamais de valeur de configuration ni de secret.
require('dotenv').config();
const { Pool } = require('pg');

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL absent : impossible de vérifier les références Storage.');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1, connectionTimeoutMillis: 10000, query_timeout: 15000 });
  try {
    const schema = await pool.query("SELECT to_regclass('public.stored_files') AS table_name");
    if (!schema.rows[0]?.table_name) {
      process.stdout.write('Contrôle Storage : table stored_files absente, aucun stockage central Supabase déclaré.\\n');
      return;
    }
    const column = await pool.query("SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='stored_files' AND column_name='storage_provider'");
    if (!column.rowCount) {
      process.stdout.write('Contrôle Storage : schéma antérieur au suivi des fournisseurs ; aucun objet Supabase ne peut être déclaré via stored_files.\\n');
      return;
    }
    const result = await pool.query("SELECT COUNT(*)::bigint AS count FROM public.stored_files WHERE storage_provider='supabase'");
    const count = Number(result.rows[0]?.count || 0);
    if (count > 0 && String(process.env.BACKUP_INCLUDE_SUPABASE_STORAGE || '').trim() !== '1') {
      throw new Error(count + ' fichier(s) Supabase Storage référencé(s) : définissez BACKUP_INCLUDE_SUPABASE_STORAGE=1 avant la sauvegarde.');
    }
    process.stdout.write('Contrôle Storage : ' + count + ' objet(s) Supabase référencé(s).\n');
  } finally { await pool.end(); }
}
main().catch(error => { console.error('ÉCHEC contrôle Storage : ' + error.message); process.exitCode = 1; });
