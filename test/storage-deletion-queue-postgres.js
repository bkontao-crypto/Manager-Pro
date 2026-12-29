'use strict';
require('dotenv').config();
const assert = require('assert');
const crypto = require('crypto');
const { Pool } = require('pg');
const { processPendingStorageDeletes } = require('../src/storage-deletion-queue');
const raw = String(process.env.DATABASE_URL || '');
let url;
try { url = new URL(raw); } catch (_) { throw new Error('DATABASE_URL PostgreSQL de test requise.'); }
const dbName = decodeURIComponent(url.pathname.replace(/^\//, ''));
if (!['localhost','127.0.0.1','::1'].includes(url.hostname.replace(/^\[|\]$/g,'')) || !/(test|ci)/i.test(dbName)) {
  throw new Error('Refus de sécurité : ce test exige une base locale nommée test/ci.');
}
const bucket = 'manager-pro-storage-test';
const projectUrl = 'https://test-project.supabase.co';
process.env.SUPABASE_STORAGE_BUCKET = bucket;
process.env.SUPABASE_URL = projectUrl;
const pool = new Pool({ connectionString: raw });
(async () => {
  const id = crypto.randomUUID();
  const key = 'ci-delete-retry/' + id + '.png';
  let fail = true, calls = 0;
  const adapter = {
    isConfigured: () => true,
    async remove(objectKey) {
      calls++;
      assert.strictEqual(objectKey, key);
      if (fail) throw new Error('échec Storage PostgreSQL simulé');
      return true;
    }
  };
  try {
    await pool.query(
      "INSERT INTO stored_files(id,storage_key,mime_type,file_size,content,storage_provider,sha256) VALUES ($1,$2,'image/png',4,NULL,'supabase',$3)",
      [id, key, 'a'.repeat(64)]
    );
    await pool.query(
      'INSERT INTO storage_deletion_outbox(file_id,storage_key,bucket_name,project_url) VALUES ($1,$2,$3,$4)',
      [id, key, bucket, projectUrl]
    );

    const first = await processPendingStorageDeletes(pool, adapter);
    assert.strictEqual(first.deleted, 0);
    assert.strictEqual(first.pending, 1);
    const pending = await pool.query('SELECT attempts,last_error FROM storage_deletion_outbox WHERE file_id=$1', [id]);
    assert.strictEqual(Number(pending.rows[0]?.attempts), 1);
    assert.match(pending.rows[0]?.last_error || '', /échec Storage PostgreSQL simulé/);
    assert.strictEqual((await pool.query('SELECT 1 FROM stored_files WHERE id=$1', [id])).rowCount, 1,
      'la ligne stored_files reste présente tant que Storage échoue');

    fail = false;
    const retry = await processPendingStorageDeletes(pool, adapter);
    assert.strictEqual(retry.deleted, 1);
    assert.strictEqual(retry.pending, 0);
    assert.strictEqual((await pool.query('SELECT 1 FROM storage_deletion_outbox WHERE file_id=$1', [id])).rowCount, 0);
    assert.strictEqual((await pool.query('SELECT 1 FROM stored_files WHERE id=$1', [id])).rowCount, 0);
    assert.strictEqual(calls, 2);
    console.log('storage-deletion-queue-postgres : échec persistant + ligne conservée + reprise + purge confirmée OK');
  } finally {
    await pool.query('DELETE FROM storage_deletion_outbox WHERE file_id=$1', [id]).catch(() => {});
    await pool.query('DELETE FROM stored_files WHERE id=$1', [id]).catch(() => {});
    await pool.end();
  }
})().catch(error => { console.error(error); process.exit(1); });
