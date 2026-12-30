'use strict';
// Usage : node scripts/migrate-files-to-supabase.js [--apply [--limit N] | --rollback] [--report fichier.json]
// Sans option : inventaire seul, aucune écriture.
require('dotenv').config();
const fs = require('fs');
const { Pool } = require('pg');
const storage = require('../src/supabase_storage');
const { run, rollback } = require('../src/storage_migration');

const has = n => process.argv.includes(n);
const arg = n => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : ''; };

(async () => {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL absent.');
  const known = new Set(['--apply', '--rollback', '--limit', '--report', '--dry-run']);
  const unknown = process.argv.slice(2).filter(a => a.startsWith('--') && !known.has(a));
  if (unknown.length) throw new Error('Option inconnue : ' + unknown.join(' '));
  if (has('--apply') && (has('--rollback') || has('--dry-run'))) throw new Error('Options contradictoires.');
  if ((has('--apply') || has('--rollback')) && !storage.isConfigured()) throw new Error('Supabase Storage non configuré.');
  if (has('--apply') && !storage.isEnabled()) throw new Error('FILE_STORAGE_BACKEND=supabase est requis pour migrer.');
  const limit = has('--limit') ? Number(arg('--limit')) : Infinity;
  if (!(limit > 0)) throw new Error('--limit doit être un nombre positif.');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
  try {
    const report = has('--rollback') ? await rollback(pool) : await run(pool, { apply: has('--apply'), limit });
    const text = JSON.stringify(report, null, 2);
    if (arg('--report')) fs.writeFileSync(arg('--report'), text + '\n', { flag: 'wx', mode: 0o600 });
    console.log(text);
    if (report.failed?.length || report.totals?.echec) process.exitCode = 1;
  } finally { await pool.end(); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
