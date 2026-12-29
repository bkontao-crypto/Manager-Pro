// Règles de paie : les lignes communes (station_id NULL) sont en lecture seule pour les clients.
// Toute modification se fait sur une copie propre à la station, qui masque alors la ligne commune pour elle seule.
const TABLES = new Set(['payroll_items', 'its_brackets', 'inps_branches', 'amo_branches', 'employer_charges']);
const VERSIONED = new Set(['inps_branches', 'amo_branches', 'employer_charges']);   // unicité (code, version, station)
const check = t => { if (!TABLES.has(t)) throw new Error('Table de paie inconnue : ' + t); return t; };

/** Condition SQL : lignes de la station, plus les lignes communes qu'elle n'a pas remplacées. */
function visible(table, alias, p = '$1') {
  const a = alias || check(table);
  return `(${a}.station_id = ${p} OR (${a}.station_id IS NULL AND NOT EXISTS (SELECT 1 FROM ${check(table)} own WHERE own.station_id = ${p} AND own.base_id = ${a}.id)))`;
}

/** Ligne modifiable par la station (dans une transaction) : la sienne, sinon sa copie de la ligne commune. */
async function ownRow(c, table, id, sid) {
  check(table);
  const one = async (sql, args) => (await c.query(sql, args)).rows[0];
  const row = await one(`SELECT * FROM ${table} WHERE id = $1 AND (station_id = $2 OR station_id IS NULL) FOR UPDATE`, [id, sid]);
  if (!row || row.station_id != null) return row;
  const copy = await one(`SELECT * FROM ${table} WHERE base_id = $1 AND station_id = $2 FOR UPDATE`, [row.id, sid]);
  if (copy) return copy;
  if (table === 'payroll_items') {   // la station a déjà sa rubrique de même code : c'est elle qui remplace la commune
    const same = await one('UPDATE payroll_items SET base_id = $1 WHERE station_id = $2 AND code = $3 RETURNING *', [row.id, sid, row.code]);
    if (same) return same;
  }
  const cols = (await c.query(`SELECT column_name AS n FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = $1 AND column_name NOT IN ('id', 'station_id', 'base_id')`, [table])).rows.map(x => x.n);
  const values = cols.map(n => (n === 'version' && VERSIONED.has(table)
    ? `CASE WHEN EXISTS (SELECT 1 FROM ${table} x WHERE x.station_id = $2 AND x.code = t.code AND x.version = t.version)
        THEN (SELECT MAX(version) + 1 FROM ${table} y WHERE y.station_id = $2 AND y.code = t.code) ELSE t.version END`
    : `t."${n}"`));
  const made = await one(`INSERT INTO ${table}(station_id, base_id, ${cols.map(n => `"${n}"`).join(', ')})
    SELECT $2::bigint, t.id, ${values.join(', ')} FROM ${table} t WHERE t.id = $1 RETURNING *`, [row.id, sid]);
  if (table === 'payroll_items') {
    const vc = (await c.query(`SELECT column_name AS n FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = 'payroll_rule_versions' AND column_name NOT IN ('id', 'item_id')`)).rows.map(x => `"${x.n}"`).join(', ');
    await c.query(`INSERT INTO payroll_rule_versions(item_id, ${vc}) SELECT $2::bigint, ${vc} FROM payroll_rule_versions WHERE item_id = $1`, [row.id, made.id]);
  }
  return made;
}
module.exports = { visible, ownRow };
