'use strict';
require('dotenv').config();
const assert = require('assert');
const { Client } = require('pg');
const { findSharedStoredFileIds } = require('../src/storage-reference-audit');
const raw = String(process.env.DATABASE_URL || '');
let url;
try { url = new URL(raw); } catch (_) { throw new Error('DATABASE_URL PostgreSQL de test requise.'); }
const dbName = decodeURIComponent(url.pathname.replace(/^\//, ''));
if (!['localhost','127.0.0.1','::1'].includes(url.hostname.replace(/^\[|\]$/g,'')) || !/(test|ci)/i.test(dbName)) {
  throw new Error('Refus de sécurité : ce test exige une base locale nommée test/ci.');
}
(async () => {
  const client = new Client({ connectionString: raw });
  await client.connect();
  try {
    const existing = await client.query("SELECT to_regclass('public.app_settings') AS name");
    if (existing.rows[0].name) throw new Error('Le test exige une base jetable sans table app_settings préexistante.');
    await client.query('CREATE TABLE public.app_settings (key TEXT PRIMARY KEY, value JSONB NOT NULL)');
    const shared = '00000000-0000-4000-8000-000000000141';
    const exclusive = '00000000-0000-4000-8000-000000000142';
    const ownRows = [
      { key: 'client_default_banner_100', value: { image: 'stored_files:' + shared + '.png' } },
      { key: 'client_logo_100', value: { image: 'stored_files:' + exclusive + '.png' } }
    ];
    await client.query('INSERT INTO app_settings(key,value) VALUES ($1,$2),($3,$4),($5,$6)', [
      ownRows[0].key, ownRows[0].value,
      ownRows[1].key, ownRows[1].value,
      'client_default_banner_200', { image: 'stored_files:' + shared + '.png' }
    ]);
    const result = await findSharedStoredFileIds(client, [shared, exclusive], { app_settings: { rows: ownRows } });
    assert.deepStrictEqual(result, [shared], 'le fichier référencé aussi par un autre client doit être conservé');
    console.log('storage-reference-audit-postgres : app_settings partagé conservé, fichier exclusif détecté OK');
  } finally {
    await client.query('DROP TABLE IF EXISTS public.app_settings').catch(() => {});
    await client.end();
  }
})().catch(error => { console.error(error); process.exit(1); });
