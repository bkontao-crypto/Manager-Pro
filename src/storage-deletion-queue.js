'use strict';

const defaultStorage = require('./supabase_storage');

/**
 * Traite les suppressions distantes en attente.
 * Le verrou PostgreSQL est conservé pendant l'appel Storage : deux workers ne
 * peuvent pas traiter simultanément le même objet. Si le processus s'arrête
 * après la suppression distante, la reprise est sûre car remove() est idempotent.
 */
async function processPendingStorageDeletes(db, storage = defaultStorage, { limit = 5 } = {}) {
  const client = await db.connect();
  const result = { deleted: 0, pending: 0, errors: [] };
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT id, file_id, storage_key, bucket_name, project_url
         FROM storage_deletion_outbox
        ORDER BY id
        LIMIT $1
        FOR UPDATE SKIP LOCKED`,
      [Math.max(1, Math.min(100, Number(limit) || 25))]
    );
    for (const row of rows) {
      try {
        if (!storage.isConfigured()) throw new Error('Supabase Storage non configuré : suppression différée.');
        if (String(row.project_url) !== new URL(process.env.SUPABASE_URL).origin) {
          throw new Error('Le projet Supabase configuré ne correspond pas au projet enregistré dans la file.');
        }
        if (String(row.bucket_name) !== String(process.env.SUPABASE_STORAGE_BUCKET || '')) {
          throw new Error('Le bucket configuré ne correspond pas au bucket enregistré dans la file.');
        }
        const current = await client.query(
          "SELECT storage_key, storage_provider FROM stored_files WHERE id=$1 FOR UPDATE",
          [row.file_id]
        );
        if (current.rows[0] && (current.rows[0].storage_provider !== 'supabase' || current.rows[0].storage_key !== row.storage_key)) {
          throw new Error('La clé du fichier a changé depuis sa mise en file ; suppression distante bloquée.');
        }
        await storage.remove(row.storage_key);
        if (current.rows[0]) {
          await client.query(
            "DELETE FROM stored_files WHERE id=$1 AND storage_provider='supabase' AND storage_key=$2",
            [row.file_id, row.storage_key]
          );
        }
        await client.query('DELETE FROM storage_deletion_outbox WHERE id=$1', [row.id]);
        result.deleted++;
      } catch (error) {
        const message = String(error?.message || error).slice(0, 1000);
        await client.query(
          'UPDATE storage_deletion_outbox SET attempts=attempts+1, last_error=$2, updated_at=now() WHERE id=$1',
          [row.id, message]
        );
        result.errors.push({ file_id: row.file_id, message });
      }
    }
    const remaining = await client.query('SELECT count(*)::int AS count FROM storage_deletion_outbox');
    result.pending = Number(remaining.rows?.[0]?.count || 0);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { processPendingStorageDeletes };
