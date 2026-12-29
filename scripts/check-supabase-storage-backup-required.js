'use strict';
// Vérifie en lecture seule si la base contient des objets Supabase qui doivent être archivés.
// Ne retourne jamais de valeur de configuration ni de secret.
require('dotenv').config();
const { Pool } = require('pg');

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL absent : impossible de vérifier les références Storage.');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1, connectionTimeoutMillis: 10000, query_timeout: 15000 });
  try {
    const result = await pool.query("SELECT COUNT(*)::bigint AS count FROM stored_files WHERE storage_provider='supabase'");
    const count = Number(result.rows[0]?.count || 0);
    if (count > 0 && String(process.env.BACKUP_INCLUDE_SUPABASE_STORAGE || '').trim() !== '1') {
      throw new Error(count + ' fichier(s) Supabase Storage référencé(s) : définissez BACKUP_INCLUDE_SUPABASE_STORAGE=1 avant la sauvegarde.');
    }
    process.stdout.write('Contrôle Storage : ' + count + ' objet(s) Supabase référencé(s).\n');
  } finally { await pool.end(); }
}
main().catch(error => { console.error('ÉCHEC contrôle Storage : ' + error.message); process.exitCode = 1; });
