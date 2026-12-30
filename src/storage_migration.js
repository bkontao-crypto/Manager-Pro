'use strict';
// Inventaire, migration et retour arrière des anciens fichiers (octets PostgreSQL et chemins locaux)
// vers Supabase Storage. Relançable ; ne supprime jamais un fichier local.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { swallow } = require('./safe');
const defaultStorage = require('./supabase_storage');

const MAX_BYTES = 10 * 1024 * 1024; // contrainte stored_files (migration 143)
const EXT_MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', pdf: 'application/pdf',
  txt: 'text/plain', doc: 'application/msword', xls: 'application/vnd.ms-excel',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
};
const MIMES = new Set(Object.values(EXT_MIME));
const MIME_EXT = Object.fromEntries(Object.entries(EXT_MIME).reverse().map(([e, m]) => [m, e]));

// Colonnes qui portent un chemin ou une référence « stored_files: ».
const PATH_COLUMNS = [
  ['users', 'photo_path'], ['stations', 'photo_path'], ['stations', 'banner_path'], ['customers', 'photo_path'],
  ['suppliers', 'photo_path'], ['employees', 'photo_path'], ['products', 'photo_path'],
  ['client_signatures', 'image_path'], ['client_signatures', 'handwritten_path'],
  ['fiscal_documents', 'file_path'], ['employee_debts', 'attachment_path'], ['hr_documents', 'file_path'],
  ['hr_contracts', 'document_path'], ['hr_training_participants', 'certificate_path'],
  ['message_attachments', 'file_path']
];
const BYTEA_COLUMNS = [['purchase_attachments', 'data'], ['expense_receipts', 'data'], ['usage_reports', 'pdf']];
const SETTINGS_TABLES = ['app_settings', 'settings'];
// Chemins écrits par files.save() dans les réglages JSON (identité, bandeaux, publicité, page d'accueil).
const SETTING_PATH = /^(branding|client-ads|client-banners|banners|home)\/[A-Za-z0-9_./-]+\.(png|jpe?g|webp|pdf)$/i;

const ident = v => '"' + String(v).replace(/"/g, '""') + '"';
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

function sniff(b) {
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (b.length > 3 && b[0] === 255 && b[1] === 216 && b[2] === 255) return 'image/jpeg';
  if (b.length > 12 && b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  if (b.length > 4 && b.subarray(0, 4).toString() === 'GIF8') return 'image/gif';
  if (b.length > 5 && b.subarray(0, 5).toString() === '%PDF-') return 'application/pdf';
  return null;
}
// Le contenu prime ; le type déclaré ou l'extension ne servent qu'aux formats sans signature simple.
function mimeFor(bytes, declared, name) {
  const found = sniff(bytes);
  if (found) return found;
  for (const m of [String(declared || '').toLowerCase(), EXT_MIME[path.extname(String(name || '')).slice(1).toLowerCase()]]) {
    if (MIMES.has(m) && !m.startsWith('image/') && m !== 'application/pdf') return m;
  }
  return null;
}

// Identifiant stable : une reprise après interruption retrouve le même objet.
function stableId(parts) {
  const h = sha(Buffer.from(JSON.stringify(parts)));
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Lit un fichier historique sans jamais sortir de UPLOAD_DIR ni du dossier d'un autre client. */
function readLocal(value, uploadDir, clientId) {
  if (/^(https?:|data:)/i.test(value)) return { status: 'externe' };
  let root, real;
  try { root = fs.realpathSync(path.resolve(uploadDir)); } catch (_) { return { status: 'manquant' }; }
  try { real = fs.realpathSync(path.isAbsolute(value) ? value : path.resolve(root, value)); } catch (_) { return { status: 'manquant' }; }
  if (!real.startsWith(root + path.sep)) return { status: 'hors_dossier' };
  const parts = path.relative(root, real).split(path.sep);
  if (['messaging', 'fiscal'].includes(parts[0]) && clientId != null && parts[1] !== String(clientId)) return { status: 'suspect' };
  const stat = fs.statSync(real);
  if (!stat.isFile() || !stat.size) return { status: 'manquant' };
  if (stat.size > MAX_BYTES) return { status: 'trop_gros', size: stat.size };
  return { status: 'a_migrer', bytes: fs.readFileSync(real) };
}

async function columnsOf(db) {
  const { rows } = await db.query("SELECT table_name, column_name FROM information_schema.columns WHERE table_schema='public'");
  const map = new Map();
  for (const r of rows) (map.get(r.table_name) || map.set(r.table_name, new Set()).get(r.table_name)).add(r.column_name);
  return map;
}
async function primaryKey(db, table) {
  const { rows } = await db.query(
    `SELECT a.attname FROM pg_index i JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
      WHERE i.indrelid = to_regclass($1) AND i.indisprimary ORDER BY a.attnum`, ['public.' + table]);
  return rows.map(r => r.attname);
}
const where = (key, start = 1) => Object.keys(key).map((k, i) => `${ident(k)} = $${start + i}`).join(' AND ');
const keyOf = (row, pk) => Object.fromEntries(pk.map(k => [k, String(row[k])]));

function walkStrings(value, fn) {
  if (typeof value === 'string') return fn(value);
  if (Array.isArray(value)) return value.map(v => walkStrings(v, fn));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walkStrings(v, fn)]));
  return value;
}

/** Liste toutes les sources historiques. Les octets ne sont gardés en mémoire que le temps d'un élément. */
async function* sources(db, uploadDir) {
  const columns = await columnsOf(db);
  const has = (t, ...c) => c.every(x => columns.get(t)?.has(x));

  if (has('stored_files', 'content', 'storage_provider')) {
    const { rows } = await db.query("SELECT id FROM stored_files WHERE storage_provider='postgres' ORDER BY id");
    for (const { id } of rows) {
      const { rows: [f] } = await db.query('SELECT storage_key, mime_type, content FROM stored_files WHERE id=$1', [id]);
      if (f?.content) yield { kind: 'stored', table: 'stored_files', column: 'content', key: { id }, objectKey: f.storage_key, mime: f.mime_type, bytes: f.content, status: 'a_migrer' };
    }
  }

  for (const [table, column] of BYTEA_COLUMNS) {
    if (!has(table, column, 'storage_ref')) continue;
    const { rows } = await db.query(`SELECT id FROM ${ident(table)} WHERE ${ident(column)} IS NOT NULL ORDER BY id`);
    const meta = has(table, 'mime', 'filename') ? 'mime, filename' : "'application/pdf' AS mime, 'rapport.pdf' AS filename";
    for (const { id } of rows) {
      const { rows: [r] } = await db.query(`SELECT ${ident(column)} AS bytes, ${meta} FROM ${ident(table)} WHERE id=$1`, [id]);
      if (!r?.bytes) continue;
      const mime = mimeFor(r.bytes, r.mime, r.filename);
      const status = !mime ? 'type_refuse' : r.bytes.length > MAX_BYTES ? 'trop_gros' : 'a_migrer';
      yield { kind: 'bytea', table, column, key: { id: String(id) }, mime, bytes: r.bytes, status };
    }
  }

  for (const [table, column] of PATH_COLUMNS) {
    if (!has(table, column)) continue;
    const pk = await primaryKey(db, table);
    if (!pk.length) continue;
    let client = 'NULL';
    if (has(table, 'client_id')) client = 't.client_id';
    else if (has(table, 'station_id')) client = '(SELECT s.client_id FROM stations s WHERE s.id = t.station_id)';
    const { rows } = await db.query(
      `SELECT ${pk.map(k => 't.' + ident(k)).join(', ')}, t.${ident(column)} AS value, ${client} AS owner
         FROM ${ident(table)} t WHERE t.${ident(column)} IS NOT NULL AND t.${ident(column)} <> ''`);
    for (const row of rows) {
      const base = { kind: 'path', table, column, key: keyOf(row, pk), value: row.value };
      if (row.value.startsWith('stored_files:')) {
        const id = row.value.slice(13).split('.')[0];
        const { rows: [f] } = await db.query('SELECT storage_key, storage_provider FROM stored_files WHERE id::text=$1', [id]);
        // Une référence fiscale ou messagerie doit pointer vers un objet rangé sous le même client.
        const m = f && /^(?:migrated\/)?(fiscal|messaging)\/(\d+)\//.exec(f.storage_key);
        const foreign = m && row.owner != null && m[2] !== String(row.owner);
        yield { ...base, status: !f ? 'manquant' : foreign ? 'suspect' : 'deja_reference' };
        continue;
      }
      const local = readLocal(row.value, uploadDir, row.owner);
      if (local.status !== 'a_migrer') { yield { ...base, status: local.status }; continue; }
      let declared, name = row.value;
      if (table === 'message_attachments') {
        ({ rows: [{ mime_type: declared, file_name: name }] } = await db.query('SELECT mime_type, file_name FROM message_attachments WHERE id=$1', [row.id]));
      }
      const mime = mimeFor(local.bytes, declared, name);
      yield { ...base, client: row.owner, mime, bytes: local.bytes, status: mime ? 'a_migrer' : 'type_refuse' };
    }
  }

  for (const table of SETTINGS_TABLES) {
    if (!has(table, 'value', 'key')) continue;
    const pk = await primaryKey(db, table);
    const { rows } = await db.query(`SELECT ${pk.map(ident).join(', ')}, value FROM ${ident(table)}`);
    for (const row of rows) {
      const found = new Set();
      walkStrings(row.value, s => { if (SETTING_PATH.test(s)) found.add(s); return s; });
      for (const value of found) {
        const base = { kind: 'setting', table, column: 'value', key: keyOf(row, pk), value };
        const local = readLocal(value, uploadDir, null);
        if (local.status !== 'a_migrer') { yield { ...base, status: local.status }; continue; }
        const mime = mimeFor(local.bytes, null, value);
        yield { ...base, mime, bytes: local.bytes, status: mime ? 'a_migrer' : 'type_refuse' };
      }
    }
  }
}

/** Envoie puis relit l'objet : la base n'est modifiée que si taille et empreinte concordent. */
async function uploadVerified(storage, objectKey, bytes, mime) {
  let created = true;
  try { await storage.upload(objectKey, bytes, mime); }
  catch (error) {
    // Reprise : l'objet d'une exécution interrompue est accepté seulement s'il est identique.
    const existing = await storage.download(objectKey).catch(() => null);
    if (!existing) throw error;
    created = false;
  }
  const back = await storage.download(objectKey);
  if (back.length !== bytes.length || sha(back) !== sha(bytes)) throw new Error('Objet relu différent de la source (taille ou SHA-256).');
  return created;
}

async function migrateOne(db, storage, item) {
  const digest = sha(item.bytes);
  const bytes = Buffer.from(item.bytes);
  const id = item.kind === 'stored' ? item.key.id : stableId([item.table, item.column, item.key, item.value || null, digest]);
  const objectKey = item.kind === 'stored' ? item.objectKey
    : ['migrated', item.client != null && item.table === 'message_attachments' ? 'messaging/' + item.client
      : item.client != null && item.table === 'fiscal_documents' ? 'fiscal/' + item.client : item.table, id + '.' + MIME_EXT[item.mime]].join('/');
  const ref = `stored_files:${id}.${MIME_EXT[item.mime]}`;
  const created = await uploadVerified(storage, objectKey, bytes, item.mime);
  const c = await db.connect();
  try {
    await c.query('BEGIN');
    if (item.kind === 'stored') {
      const { rows: [f] } = await c.query("SELECT content FROM stored_files WHERE id=$1 AND storage_provider='postgres' FOR UPDATE", [id]);
      if (!f || sha(f.content) !== digest) throw new Error('Source modifiée pendant la migration.');
      await c.query("UPDATE stored_files SET storage_provider='supabase', sha256=$2, content=NULL, file_size=$3 WHERE id=$1", [id, digest, bytes.length]);
    } else {
      const params = Object.values(item.key);
      const { rows: [cur] } = await c.query(`SELECT ${ident(item.column)} AS v FROM ${ident(item.table)} WHERE ${where(item.key)} FOR UPDATE`, params);
      const unchanged = cur && (item.kind === 'bytea' ? cur.v && sha(cur.v) === digest
        : item.kind === 'path' ? cur.v === item.value : JSON.stringify(cur.v).includes(JSON.stringify(item.value)));
      if (!unchanged) throw new Error('Source modifiée pendant la migration.');
      await c.query(
        "INSERT INTO stored_files(id,storage_key,mime_type,file_size,content,storage_provider,sha256) VALUES($1,$2,$3,$4,NULL,'supabase',$5)",
        [id, objectKey, item.mime, bytes.length, digest]);
      const n = params.length;
      if (item.kind === 'bytea') {
        await c.query(`UPDATE ${ident(item.table)} SET ${ident(item.column)}=NULL, storage_ref=$${n + 1} WHERE ${where(item.key)}`, [...params, ref]);
      } else if (item.table === 'message_attachments') {
        await c.query(`UPDATE message_attachments SET file_path=NULL, storage_ref=$${n + 1} WHERE ${where(item.key)}`, [...params, ref]);
      } else if (item.kind === 'path') {
        await c.query(`UPDATE ${ident(item.table)} SET ${ident(item.column)}=$${n + 1} WHERE ${where(item.key)}`, [...params, ref]);
      } else {
        const next = walkStrings(cur.v, s => (s === item.value ? ref : s));
        await c.query(`UPDATE ${ident(item.table)} SET value=$${n + 1}::jsonb WHERE ${where(item.key)}`, [...params, JSON.stringify(next)]);
      }
    }
    await c.query(
      `INSERT INTO storage_migration_journal(file_id,source_table,source_column,source_key,source_path,source_bytes,size_bytes,sha256)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
      [id, item.table, item.column, JSON.stringify(item.key), item.value || null,
        item.kind === 'stored' || item.kind === 'bytea' ? bytes : null, bytes.length, digest]);
    await c.query('COMMIT');
  } catch (error) {
    await c.query('ROLLBACK').catch(() => {});
    if (created) await storage.remove(objectKey).catch(() => {});
    throw error;
  } finally { c.release(); }
}

/** Sans `apply`, ne fait qu'inventorier. `limit` borne le nombre de fichiers migrés par exécution. */
async function run(db, { storage = defaultStorage, uploadDir = process.env.UPLOAD_DIR || './uploads', apply = false, limit = Infinity } = {}) {
  const report = { mode: apply ? 'apply' : 'dry-run', totals: {}, by_source: {}, problems: [], migrated: 0, migrated_bytes: 0 };
  let attempted = 0;
  const count = (item, status) => {
    const name = item.table + '.' + item.column;
    const s = report.by_source[name] || (report.by_source[name] = {});
    s[status] = (s[status] || 0) + 1;
    report.totals[status] = (report.totals[status] || 0) + 1;
    if (item.bytes && status !== 'deja_reference') s.bytes = (s.bytes || 0) + item.bytes.length;
    if (!['a_migrer', 'migre', 'deja_reference'].includes(status)) report.problems.push({ source: name, key: item.key, status });
  };
  for await (const item of sources(db, uploadDir)) {
    if (!apply || item.status !== 'a_migrer' || attempted >= limit) { count(item, item.status); continue; }
    attempted++;
    try {
      await migrateOne(db, storage, item);
      report.migrated++; report.migrated_bytes += item.bytes.length;
      count(item, 'migre');
    } catch (error) {
      count(item, 'echec');
      report.problems[report.problems.length - 1].error = String(error.message || error).slice(0, 300);
    }
  }
  // Taux historique : migrés et vérifiés / historiques à conserver (restants, manquants et échecs compris).
  const { rows: [j] } = await db.query('SELECT count(*)::int AS n FROM storage_migration_journal').catch(swallow('storage_migration:journal', { rows: [{ n: 0 }] }));
  const t = report.totals;
  const open = ['a_migrer', 'echec', 'manquant', 'hors_dossier', 'suspect', 'trop_gros', 'type_refuse'].reduce((a, k) => a + (t[k] || 0), 0);
  report.historical = { migrated_verified: j.n, open, rate_percent: j.n + open ? Math.round((j.n / (j.n + open)) * 1000) / 10 : null };
  return report;
}

/** Remet les sources d'origine à partir du journal, puis retire l'objet distant. */
async function rollback(db, { storage = defaultStorage, uploadDir = process.env.UPLOAD_DIR || './uploads' } = {}) {
  const result = { restored: 0, failed: [] };
  const { rows: ids } = await db.query('SELECT id FROM storage_migration_journal ORDER BY id DESC');
  for (const { id } of ids) {
    const c = await db.connect();
    try {
      await c.query('BEGIN');
      const { rows: [j] } = await c.query('SELECT * FROM storage_migration_journal WHERE id=$1 FOR UPDATE', [id]);
      if (!j) { await c.query('ROLLBACK'); continue; }
      const { rows: [f] } = await c.query('SELECT storage_key FROM stored_files WHERE id=$1 FOR UPDATE', [j.file_id]);
      if (j.source_table === 'stored_files') {
        await c.query("UPDATE stored_files SET storage_provider='postgres', content=$2, sha256=NULL WHERE id=$1", [j.file_id, j.source_bytes]);
        await c.query('DELETE FROM storage_migration_journal WHERE id=$1', [id]);
      } else {
        const params = Object.values(j.source_key), n = params.length;
        if (j.source_path && readLocal(j.source_path, uploadDir, null).status !== 'a_migrer') throw new Error('Fichier local d’origine absent.');
        const binary = BYTEA_COLUMNS.some(([t, col]) => t === j.source_table && col === j.source_column);
        const column = binary || j.source_table === 'message_attachments' ? 'storage_ref' : j.source_column;
        const { rows: [cur] } = await c.query(`SELECT ${ident(column)} AS v FROM ${ident(j.source_table)} WHERE ${where(j.source_key)} FOR UPDATE`, params);
        if (!cur || !JSON.stringify(cur.v ?? null).includes(j.file_id)) throw new Error('Référence remplacée depuis la migration : retour arrière refusé.');
        if (binary) {
          await c.query(`UPDATE ${ident(j.source_table)} SET ${ident(j.source_column)}=$${n + 1}, storage_ref=NULL WHERE ${where(j.source_key)}`, [...params, j.source_bytes]);
        } else if (j.source_table === 'message_attachments') {
          await c.query(`UPDATE message_attachments SET file_path=$${n + 1}, storage_ref=NULL WHERE ${where(j.source_key)}`, [...params, j.source_path]);
        } else if (j.source_column === 'value') {
          const next = walkStrings(cur.v, s => (s.startsWith('stored_files:' + j.file_id) ? j.source_path : s));
          await c.query(`UPDATE ${ident(j.source_table)} SET value=$${n + 1}::jsonb WHERE ${where(j.source_key)}`, [...params, JSON.stringify(next)]);
        } else {
          await c.query(`UPDATE ${ident(j.source_table)} SET ${ident(column)}=$${n + 1} WHERE ${where(j.source_key)}`, [...params, j.source_path]);
        }
        await c.query('DELETE FROM stored_files WHERE id=$1', [j.file_id]); // le journal suit en cascade
      }
      await c.query('COMMIT');
      result.restored++;
      if (f) await storage.remove(f.storage_key).catch(error => result.failed.push({ journal: id, error: 'objet distant conservé : ' + error.message }));
    } catch (error) {
      await c.query('ROLLBACK').catch(() => {});
      result.failed.push({ journal: id, error: String(error.message || error).slice(0, 300) });
    } finally { c.release(); }
  }
  return result;
}

module.exports = { run, rollback };
