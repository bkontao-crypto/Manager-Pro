'use strict';

const ident = value => '"' + String(value).replace(/"/g, '""') + '"';
const REF_PATTERN = 'stored_files:([0-9a-f-]{36})';

/**
 * Repère les fichiers encore référencés hors des lignes du client supprimé.
 * Une référence est partagée dès qu'une ligne hors du périmètre client la cite.
 * Le contrôle est conservateur : en cas de doute, le fichier est conservé.
 */
async function findSharedStoredFileIds(client, ids, scopedTables = {}) {
  const unique = [...new Set((ids || []).map(value => String(value).toLowerCase()))];
  if (!unique.length) return [];
  const wanted = new Set(unique);
  const { rows: columns } = await client.query(
    `SELECT c.table_name, c.column_name
       FROM information_schema.columns c
       JOIN information_schema.tables t
         ON t.table_schema=c.table_schema AND t.table_name=c.table_name
      WHERE c.table_schema='public'
        AND t.table_type='BASE TABLE'
        AND (c.data_type IN ('text','character varying','character','json','jsonb') OR c.data_type='ARRAY')
      ORDER BY c.table_name, c.ordinal_position`
  );
  const shared = new Set();
  for (const column of columns) {
    const table = String(column.table_name || '');
    const name = String(column.column_name || '');
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(table) || !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) {
      throw new Error('Nom de colonne inattendu pendant le contrôle des références Storage.');
    }
    const { rows } = await client.query(
      `SELECT m.match[1] AS file_id, count(DISTINCT t.ctid)::int AS row_count
         FROM public.${ident(table)} t
         CROSS JOIN LATERAL regexp_matches(t.${ident(name)}::text, $1, 'gi') AS m(match)
        GROUP BY m.match[1]`,
      [REF_PATTERN]
    );
    const ownedRows = scopedTables[table]?.rows || [];
    for (const row of rows) {
      const id = String(row.file_id || '').toLowerCase();
      if (!wanted.has(id) || shared.has(id)) continue;
      const ref = 'stored_files:' + id;
      const ownedCount = ownedRows.reduce((count, owned) => {
        const value = owned[name];
        return count + (value != null && JSON.stringify(value).toLowerCase().includes(ref) ? 1 : 0);
      }, 0);
      if (Number(row.row_count || 0) > ownedCount) shared.add(id);
    }
  }
  return [...shared];
}

module.exports = { findSharedStoredFileIds };
