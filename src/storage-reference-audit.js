'use strict';

const ident = value => '"' + String(value).replace(/"/g, '""') + '"';
const REF_PREFIX = 'stored_files:';

/**
 * Repère les fichiers encore référencés hors des lignes du client supprimé.
 * Le comptage porte sur les lignes, colonne par colonne : une référence est
 * considérée partagée dès qu'une ligne non incluse dans le paquet client la cite.
 * Cette stratégie est volontairement conservatrice (faux positifs = conservation).
 */
async function findSharedStoredFileIds(client, ids, scopedTables = {}) {
  const unique = [...new Set((ids || []).map(value => String(value).toLowerCase()))];
  if (!unique.length) return [];
  const { rows: columns } = await client.query(
    `SELECT table_name, column_name
       FROM information_schema.columns
      WHERE table_schema='public'
        AND data_type IN ('text','character varying','character','json','jsonb')
      ORDER BY table_name, ordinal_position`
  );
  const shared = new Set();
  for (const id of unique) {
    const ref = REF_PREFIX + id;
    for (const column of columns) {
      const table = String(column.table_name || '');
      const name = String(column.column_name || '');
      if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(table) || !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) {
        throw new Error('Nom de colonne inattendu pendant le contrôle des références Storage.');
      }
      const result = await client.query(
        `SELECT count(*)::int AS count FROM public.${ident(table)}
          WHERE position($1 in ${ident(name)}::text) > 0`,
        [ref]
      );
      const totalRows = Number(result.rows?.[0]?.count || 0);
      if (!totalRows) continue;
      const ownedRows = scopedTables[table]?.rows || [];
      const ownedCount = ownedRows.reduce((count, row) => {
        const value = row[name];
        return count + (value != null && JSON.stringify(value).includes(ref) ? 1 : 0);
      }, 0);
      if (totalRows > ownedCount) {
        shared.add(id);
        break;
      }
    }
  }
  return [...shared];
}

module.exports = { findSharedStoredFileIds };
