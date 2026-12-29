'use strict';
const assert = require('assert');
const { processPendingStorageDeletes } = require('../src/storage-deletion-queue');

function fakeDb(initial) {
  const state = { queue: initial.map(row => ({ ...row })), files: new Set(initial.map(row => row.file_id)), sql: [] };
  return {
    state,
    async connect() {
      return {
        async query(sql, args = []) {
          state.sql.push(sql);
          if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') return { rows: [], rowCount: 0 };
          if (sql.includes('FROM storage_deletion_outbox') && sql.includes('FOR UPDATE')) return { rows: state.queue.slice(0, args[0]), rowCount: state.queue.length };
          if (sql.startsWith('SELECT storage_key, storage_provider FROM stored_files')) { const current = state.queue.find(row => row.file_id === args[0]); return { rows: current ? [{ storage_key: current.storage_key, storage_provider: current.storage_provider }] : [], rowCount: current ? 1 : 0 }; }
          if (sql.includes('count(*)::int AS count FROM storage_deletion_outbox')) return { rows: [{ count: state.queue.length }], rowCount: 1 };
          if (sql.startsWith('DELETE FROM stored_files')) { state.files.delete(args[0]); return { rows: [], rowCount: 1 }; }
          if (sql.startsWith('DELETE FROM storage_deletion_outbox')) { state.queue = state.queue.filter(row => row.id !== args[0]); return { rows: [], rowCount: 1 }; }
          if (sql.startsWith('UPDATE storage_deletion_outbox')) {
            const row = state.queue.find(item => item.id === args[0]);
            if (row) { row.attempts++; row.last_error = args[1]; }
            return { rows: [], rowCount: row ? 1 : 0 };
          }
          throw new Error('SQL inattendu dans le test : ' + sql);
        },
        release() {}
      };
    }
  };
}

(async () => {
  process.env.SUPABASE_STORAGE_BUCKET = 'manager-pro-storage-test';
  process.env.SUPABASE_URL = 'https://test-project.supabase.co';
  const entry = { id: 1, file_id: '00000000-0000-4000-8000-000000000001', storage_key: 'ci-delete/a.png', storage_provider: 'supabase', bucket_name: 'manager-pro-storage-test', project_url: 'https://test-project.supabase.co', attempts: 0 };
  const db = fakeDb([entry]);
  let fail = true, calls = 0;
  const adapter = {
    isConfigured: () => true,
    async remove(key) { calls++; assert.strictEqual(key, entry.storage_key); if (fail) throw new Error('panne Storage simulée'); return true; }
  };

  const first = await processPendingStorageDeletes(db, adapter);
  assert.strictEqual(first.deleted, 0);
  assert.strictEqual(first.pending, 1);
  assert.strictEqual(db.state.queue.length, 1, 'l’entrée reste en file après échec');
  assert.ok(db.state.files.has(entry.file_id), 'la ligne stored_files reste disponible après échec');
  assert.strictEqual(db.state.queue[0].attempts, 1);
  assert.match(db.state.queue[0].last_error, /panne Storage simulée/);

  fail = false;
  const retry = await processPendingStorageDeletes(db, adapter);
  assert.strictEqual(retry.deleted, 1);
  assert.strictEqual(retry.pending, 0);
  assert.strictEqual(db.state.queue.length, 0, 'l’entrée est retirée après réussite');
  assert.ok(!db.state.files.has(entry.file_id), 'la ligne stored_files est supprimée après confirmation Storage');
  assert.strictEqual(calls, 2, 'la reprise réessaie exactement une fois');
  console.log('storage-deletion-queue-unit : échec conservé + reprise idempotente + nettoyage confirmé OK');
})().catch(error => { console.error(error); process.exit(1); });
