// Sauvegardes logiques isolées par client et sauvegarde distincte de la plateforme.
// Les archives de client ne contiennent jamais les lignes d'un autre client.
const express = require('express');
const fs = require('fs');
const path = require('path');
const os = require('os');
const zlib = require('zlib');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { pool, HttpError, wrap, audit } = require('./core');
const storage = require('./supabase_storage');
const { findSharedStoredFileIds } = require('./storage-reference-audit');
const { processPendingStorageDeletes } = require('./storage-deletion-queue');
const r = express.Router();
const ROOT = () => path.resolve(process.env.BACKUP_DIR || './backups');
const CLIENT_DIR = id => path.join(ROOT(), 'clients', `client-${Number(id)}`);
const PLATFORM_DIR = () => path.join(ROOT(), 'platform');
const NAME = /^smp-(client-\d+|platform)-\d{4}-\d{2}-\d{2}T[\dTZ-]+\.json\.gz$/;
const EXCLUDE = new Set(['user_sessions', 'backup_logs', 'schema_migrations', 'migrations', 'app_migrations', 'client_contracts', 'license_history', 'license_settings', 'subscription_packs']);
const PRESERVE_RESET = new Set(['clients','client_contracts','stations','users','roles','permissions','role_permissions','schema_migrations','migrations','app_migrations','app_settings','settings','licenses','client_licenses']);
const needGlobal = (req,res,next) => req.user?.is_global ? next() : next(new HttpError(403, 'Réservé au Super Admin.'));
async function verifyPassword(req, supplied) {
  const password = String(supplied || '');
  if (!password) throw new HttpError(400, 'Le mot de passe du Super Admin est requis.');
  const { rows:[u] } = await pool.query('SELECT password_hash,is_global,active FROM users WHERE id=$1 AND deleted_at IS NULL',[req.user.id]);
  if (!u || !u.is_global || !u.active || !(await bcrypt.compare(password,u.password_hash))) throw new HttpError(403,'Mot de passe Super Admin incorrect.');
}
const ident = s => '"' + String(s).replace(/"/g,'""') + '"';
async function schema(client) {
  const { rows: cols } = await client.query(`SELECT c.table_name,c.column_name,c.ordinal_position,c.is_nullable,c.data_type,c.udt_name FROM information_schema.columns c JOIN information_schema.tables t ON t.table_schema=c.table_schema AND t.table_name=c.table_name WHERE c.table_schema='public' AND t.table_type='BASE TABLE' ORDER BY c.table_name,c.ordinal_position`);
  const { rows: pks } = await client.query(`SELECT tc.table_name,kcu.column_name,kcu.ordinal_position FROM information_schema.table_constraints tc JOIN information_schema.key_column_usage kcu ON kcu.constraint_name=tc.constraint_name AND kcu.constraint_schema=tc.constraint_schema WHERE tc.constraint_type='PRIMARY KEY' AND tc.table_schema='public' ORDER BY tc.table_name,kcu.ordinal_position`);
  const { rows: fks } = await client.query(`SELECT tc.table_name AS child,kcu.column_name AS child_col,ccu.table_name AS parent,ccu.column_name AS parent_col FROM information_schema.table_constraints tc JOIN information_schema.key_column_usage kcu ON kcu.constraint_name=tc.constraint_name AND kcu.constraint_schema=tc.constraint_schema JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name=tc.constraint_name AND ccu.constraint_schema=tc.constraint_schema WHERE tc.constraint_type='FOREIGN KEY' AND tc.table_schema='public' AND ccu.table_schema='public'`);
  const tables = new Map();
  for (const c of cols) { if (!tables.has(c.table_name)) tables.set(c.table_name,{name:c.table_name,cols:[],pk:[],fks:[],nullable:new Set(),types:new Map()}); tables.get(c.table_name).cols.push(c.column_name); tables.get(c.table_name).types.set(c.column_name,c.data_type); if(c.is_nullable==='YES')tables.get(c.table_name).nullable.add(c.column_name); }
  for (const p of pks) tables.get(p.table_name)?.pk.push(p.column_name);
  for (const f of fks) if (tables.has(f.child)&&tables.has(f.parent)) tables.get(f.child).fks.push(f);
  return tables;
}
async function scopedRows(client, clientId, {platform=false, keep=null}={}) {
  const tables = await schema(client), selected = new Map();
  const add = (name, rows) => { if (!rows.length) return false; if (!selected.has(name)) selected.set(name,new Map()); const dest=selected.get(name), t=tables.get(name); let changed=false; for(const row of rows){const key=JSON.stringify(t.pk.map(k=>row[k])); if(!dest.has(key)){dest.set(key,row);changed=true;}} return changed; };
  if (platform) {
    for (const name of ['users','roles','permissions','role_permissions','app_settings','settings','usage_reports']) {
      const t=tables.get(name); if(!t || !t.pk.length || EXCLUDE.has(name)) continue;
      let rows=[];
      if(name==='users') rows=(await client.query('SELECT * FROM public.users WHERE is_global=true')).rows;
      else if(['app_settings','settings'].includes(name) && t.cols.includes('client_id')) rows=(await client.query(`SELECT * FROM public.${ident(name)} WHERE client_id IS NULL`)).rows;
      else if(['app_settings','settings'].includes(name) && t.cols.includes('station_id')) rows=(await client.query(`SELECT * FROM public.${ident(name)} WHERE station_id IS NULL`)).rows;
      else if(name==='app_settings') rows=(await client.query('SELECT * FROM public.app_settings')).rows;
      else if(name==='roles') rows=(await client.query('SELECT r.* FROM public.roles r JOIN public.users u ON u.role_id=r.id WHERE u.is_global=true')).rows;
      else if(name==='permissions') rows=(await client.query('SELECT * FROM public.permissions')).rows;
      else if(name==='role_permissions') rows=(await client.query('SELECT rp.* FROM public.role_permissions rp JOIN public.roles r ON r.id=rp.role_id JOIN public.users u ON u.role_id=r.id WHERE u.is_global=true')).rows;
      else if(name==='usage_reports') rows=(await client.query('SELECT * FROM public.usage_reports ORDER BY id')).rows;
      add(name,rows);
    }
  } else {
    const c = (await client.query('SELECT * FROM public.clients WHERE id=$1',[clientId])).rows;
    if (!c.length) throw new HttpError(404,'Client introuvable.'); add('clients',c);
    for (const t of tables.values()) {
      if (EXCLUDE.has(t.name) || keep?.has(t.name) || ['clients','users','stations'].includes(t.name)) continue;
      if ((t.cols.includes('client_id') || t.cols.includes('station_id')) && !t.pk.length) throw new HttpError(409, `Sauvegarde isolée refusée : la table ${t.name} n'a pas de clé primaire exploitable.`);
      if (!t.pk.length) continue;
      const cond=[]; const vals=[clientId];
      if(t.cols.includes('client_id') && t.cols.includes('station_id')) {
        cond.push(`(${ident('client_id')}=$1 OR (${ident('client_id')} IS NULL AND ${ident('station_id')} IN (SELECT id FROM public.stations WHERE client_id=$1)))`);
      } else if(t.cols.includes('client_id')) {
        cond.push(`${ident('client_id')}=$1`);
      } else if(t.cols.includes('station_id')) {
        cond.push(`${ident('station_id')} IN (SELECT id FROM public.stations WHERE client_id=$1)`);
      }
      if(cond.length) add(t.name,(await client.query(`SELECT * FROM public.${ident(t.name)} WHERE ${cond.join(' AND ')}`,vals)).rows);
    }
    const settingsTable = tables.get('app_settings');
    if (settingsTable?.pk.length && settingsTable.cols.includes('key')) {
      const settings = (await client.query("SELECT * FROM public.app_settings WHERE key LIKE 'client\\_%\\_' || $1::text", [String(clientId)])).rows;
      add('app_settings', settings);
    }
    const stations=(await client.query('SELECT * FROM public.stations WHERE client_id=$1',[clientId])).rows; add('stations',stations);
    const users=(await client.query('SELECT * FROM public.users WHERE client_id=$1 AND COALESCE(is_global,false)=false',[clientId])).rows; add('users',users);
    // Fermeture descendante des clés étrangères : ajoute les enfants des lignes déjà isolées.
    let changed=true, rounds=0;
    while(changed && rounds++<40){ changed=false;
      for(const [parent,rowsMap] of [...selected]){
        const pt=tables.get(parent); if(!pt?.pk || pt.pk.length!==1) continue;
        const ids=[...rowsMap.values()].map(x=>x[pt.pk[0]]).filter(x=>x!==null&&x!==undefined);
        if(!ids.length) continue;
        for(const child of tables.values()){
          if(EXCLUDE.has(child.name) || keep?.has(child.name)) continue;
          if(child.fks.some(f=>f.parent===parent&&f.parent_col===pt.pk[0]) && !child.pk.length) throw new HttpError(409, `Sauvegarde isolée refusée : la table dépendante ${child.name} n'a pas de clé primaire exploitable.`);
          for(const fk of child.fks.filter(f=>f.parent===parent&&f.parent_col===pt.pk[0])){
            // Les sessions et tables globales sont volontairement exclues. La sélection par FK
            // ne peut s'étendre qu'à partir d'une ligne déjà appartenant au client.
            const childFilter = [], childValues = [ids];
            if(child.cols.includes('client_id') && child.cols.includes('station_id')) {
              childValues.push(clientId);
              childFilter.push(`(${ident('client_id')}=$2 OR (${ident('client_id')} IS NULL AND ${ident('station_id')} IN (SELECT id FROM public.stations WHERE client_id=$2)))`);
            } else if(child.cols.includes('client_id')) {
              childValues.push(clientId);
              childFilter.push(`${ident('client_id')}=$2`);
            } else if(child.cols.includes('station_id')) {
              childValues.push(clientId);
              childFilter.push(`${ident('station_id')} IN (SELECT id FROM public.stations WHERE client_id=$2)`);
            }
            const rows=(await client.query(`SELECT * FROM public.${ident(child.name)} WHERE ${ident(fk.child_col)} = ANY($1)${childFilter.length ? ' AND ' + childFilter.join(' AND ') : ''}`,childValues)).rows;
            if(add(child.name,rows)) changed=true;
          }
        }
      }
    }
    if(rounds>=40 && changed) throw new HttpError(409,'Le graphe de dépendances dépasse la limite de sécurité; sauvegarde refusée.');
    // Ne jamais inclure les sessions ou les données de journal de sauvegarde dans un paquet client.
    selected.delete('user_sessions'); selected.delete('backup_logs');
  }
  const out={}; for(const [name,m] of selected){ const t=tables.get(name); out[name]={columns:t.cols,pk:t.pk,rows:[...m.values()]}; }
  return {tables:out, schemaVersion:1};
}
function fileName(scope,id){ return `smp-${scope==='platform'?'platform':`client-${id}`}-${new Date().toISOString().replace(/[:.]/g,'-')}.json.gz`; }
async function includeReferencedStoredFiles(client, data) {
  const ids = storedFileIds(data.tables);
  if (!ids.length) return;
  const result = await client.query('SELECT * FROM public.stored_files WHERE id = ANY($1::uuid[]) ORDER BY id', [ids]);
  if (result.rows.length !== ids.length) {
    throw new HttpError(409, 'Sauvegarde refusée : une référence de fichier ne possède pas de ligne stored_files.');
  }
  let totalBytes = 0;
  for (const row of result.rows) {
    if (row.storage_provider !== 'supabase') continue;
    if (!storage.isConfigured()) {
      throw new HttpError(409, 'Sauvegarde refusée : les fichiers Supabase référencés ne sont pas accessibles. Aucun paquet incomplet n’a été créé.');
    }
    const bytes = await storage.download(row.storage_key);
    if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length !== Number(row.file_size)) {
      throw new HttpError(409, 'Sauvegarde refusée : taille du fichier Storage incohérente (' + row.id + ').');
    }
    if (!/^[0-9a-f]{64}$/.test(String(row.sha256 || '')) || storage.sha256(bytes) !== row.sha256) {
      throw new HttpError(409, 'Sauvegarde refusée : empreinte SHA-256 absente ou incorrecte (' + row.id + ').');
    }
    totalBytes += bytes.length;
    if (totalBytes > MAX_LOGICAL_STORAGE_BYTES) {
      throw new HttpError(413, 'Sauvegarde logique refusée : les fichiers dépassent la limite de 70 Mio. Utilisez la sauvegarde complète PostgreSQL + Storage.');
    }
    // L'archive logique transporte les octets vérifiés et restaure ce fichier en BYTEA.
    row.content = { type: 'BufferBase64', data: bytes.toString('base64') };
    row.storage_provider = 'postgres';
  }
  const columns = Object.keys(result.rows[0] || {});
  data.tables.stored_files = { columns, pk: ['id'], rows: result.rows };
}
function reviveJsonBuffer(value) {
  if (value && typeof value === 'object' && !Array.isArray(value) && value.type === 'BufferBase64' && typeof value.data === 'string') {
    return Buffer.from(value.data, 'base64');
  }
  if (value && typeof value === 'object' && !Array.isArray(value) &&
      value.type === 'Buffer' && Array.isArray(value.data) &&
      value.data.every(n => Number.isInteger(n) && n >= 0 && n <= 255)) {
    return Buffer.from(value.data);
  }
  if (Array.isArray(value)) return value.map(reviveJsonBuffer);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, item] of Object.entries(value)) out[key] = reviveJsonBuffer(item);
    return out;
  }
  return value;
}
function restoreColumnValue(value, dataType) {
  const restored = reviveJsonBuffer(value);
  // node-postgres décode JSON/JSONB en valeurs JavaScript. Ré-encoder TOUTES
  // les valeurs, y compris null (qui sinon devient SQL NULL), préserve le JSON
  // scalaire : chaîne, nombre, booléen et null.
  return dataType === 'json' || dataType === 'jsonb'
    ? JSON.stringify(restored)
    : restored;
}
/** Remet uniquement les fichiers cités par les tables de plateforme restaurées, sans jamais écraser un fichier existant. */
async function restorePlatformFiles(client, live, pkg, names) {
  const source = pkg.tables.stored_files, target = live.get('stored_files');
  if (!source || !target) return 0;
  if (source.columns.some(col => !target.cols.includes(col))) throw new HttpError(400, 'Schéma incompatible : stored_files.');
  const wanted = new Set(storedFileIds(Object.fromEntries(names.map(n => [n, pkg.tables[n]]))).map(id => String(id).toLowerCase()));
  let count = 0;
  for (const row of source.rows || []) {
    if (!wanted.has(String(row.id).toLowerCase())) continue;
    const cols = source.columns;
    const result = await client.query(
      `INSERT INTO public.stored_files (${cols.map(ident).join(',')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(',')}) ON CONFLICT (id) DO NOTHING`,
      cols.map(col => restoreColumnValue(row[col] === undefined ? null : row[col], target.types.get(col))));
    count += result.rowCount;
  }
  return count;
}
async function createPackage(scope,id,suppliedClient=null) {
  const c=suppliedClient || await pool.connect();
  try {
    const data=await scopedRows(c,id,{platform:scope==='platform'});
    await includeReferencedStoredFiles(c,data);
    const client=scope==='platform'?null:(await c.query('SELECT id,name,code FROM clients WHERE id=$1',[id])).rows[0];
    const payload={format:'station-manager-pro-logical-backup',version:1,scope,client:client?{id:Number(client.id),name:client.name,code:client.code}:null,created_at:new Date().toISOString(),tables:data.tables};
    const buf=zlib.gzipSync(Buffer.from(JSON.stringify(payload)),{level:9});
    if(buf.length<50) throw new Error('Archive de sauvegarde vide.');
    const dir=scope==='platform'?PLATFORM_DIR():CLIENT_DIR(id);
    fs.mkdirSync(dir,{recursive:true,mode:0o700});
    const name=fileName(scope,id), file=path.join(dir,name);
    fs.writeFileSync(file,buf,{flag:'wx',mode:0o600});
    return {name,size:buf.length,created_at:new Date().toISOString(),table_count:Object.keys(data.tables).length,scope,client_id:id||null};
  } finally {
    if (!suppliedClient) c.release();
  }
}
function listFiles(scope,id){const dir=scope==='platform'?PLATFORM_DIR():CLIENT_DIR(id); if(!fs.existsSync(dir))return[];return fs.readdirSync(dir).filter(n=>NAME.test(n)).map(name=>{const p=path.join(dir,name);const s=fs.statSync(p);return{name,size:s.size,created_at:s.mtime.toISOString(),scope,client_id:id||null};}).sort((a,b)=>b.created_at.localeCompare(a.created_at));}
function readPackage(file){ let p; try{p=JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString('utf8'));}catch{throw new HttpError(400,'Archive de sauvegarde invalide ou endommagée.');} if(p.format!=='station-manager-pro-logical-backup'||p.version!==1||!p.tables||typeof p.tables!=='object')throw new HttpError(400,'Format de sauvegarde non reconnu.'); return p; }
function parsePackageBuffer(buf, expectedScope='client') {
  let text;
  try {
    // Détecter le vrai format par signature gzip, pas par l’extension du fichier.
    text = buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b
      ? zlib.gunzipSync(buf).toString('utf8')
      : buf.toString('utf8').replace(/^\uFEFF/, '').trim();
  } catch { throw new HttpError(400, 'Archive corrompue : la décompression gzip a échoué.'); }
  let pkg; try { pkg = JSON.parse(text); } catch { throw new HttpError(400, 'Fichier invalide : contenu ni JSON valide ni archive gzip JSON.'); }
  if (!pkg || pkg.format !== 'station-manager-pro-logical-backup' || pkg.version !== 1 || !pkg.tables || typeof pkg.tables !== 'object' || Array.isArray(pkg.tables)) throw new HttpError(400, 'Format ou version d’archive non pris en charge. Archive attendue : station-manager-pro-logical-backup version 1.');
  if (pkg.scope !== expectedScope) throw new HttpError(400, `Type d’archive incorrect : ${expectedScope === 'client' ? 'une sauvegarde isolée de client' : 'une sauvegarde de plateforme'} est requise.`);
  return pkg;
}
const { planOrder } = require('./fk_order');
const MAX_LOGICAL_STORAGE_BYTES = 70 * 1024 * 1024;
const pkWhere = (t, startAt = 1) => t.pk.map((k, i) => `${ident(k)}=$${i + startAt}`).join(' AND ');
const APPEND_ONLY = ['audit_logs', 'user_activity_log', 'qr_events'];
// L'archive est du JSON : on rend aux fichiers leur forme binaire et aux colonnes JSON leur texte.
function columnValue(value, t, col) {
  const type = t.types.get(col);
  // Un « null » JSON dans une colonne obligatoire reste un « null » JSON ; ailleurs, champ vide.
  if (value === null || value === undefined) return (type === 'json' || type === 'jsonb') && !t.nullable.has(col) ? 'null' : null;
  return restoreColumnValue(value, type);
}
const REWRITTEN_LAST = ['stock', 'hr_attendance'];
// Présences créées automatiquement par la réinsertion des ventes : l'archive fait foi.
const clearAutoAttendance = (client, clientId) => client.query('DELETE FROM public.hr_attendance WHERE station_id IN (SELECT id FROM public.stations WHERE client_id=$1)', [clientId]);
async function applyPackage(client, pkg, targetId, { reset = false } = {}) {
  if (pkg.scope !== 'client' || Number(pkg.client?.id)!==Number(targetId)) throw new HttpError(400, 'Cette sauvegarde n’appartient pas au client sélectionné.');
  const live = await schema(client), rowsByTable = pkg.tables, tableNames = Object.keys(rowsByTable);
  for (const name of tableNames) {
    if (!live.has(name) || !live.get(name).pk.length) throw new HttpError(400, `Table non compatible avec cette version : ${name}.`);
    const cols = rowsByTable[name].columns || [];
    if (cols.some(c => !live.get(name).cols.includes(c))) throw new HttpError(400, `Schéma incompatible pour la table ${name}.`);
  }
  const protectedTables = new Set(['clients','client_contracts','stations','users','roles','permissions','role_permissions','licenses','client_licenses','schema_migrations','migrations','app_migrations','app_settings','settings']);
  // Réglages : toujours conservés par une réinitialisation ; remplacés par une restauration seulement si l'archive les contient.
  for (const n of ['app_settings','settings']) if (!reset && rowsByTable[n]) protectedTables.delete(n);
  // Journaux en ajout seul : jamais effacés ni réécrits ; une restauration ne fait qu'ajouter les lignes absentes.
  for (const n of APPEND_ONLY) protectedTables.add(n);
  // Ordre sûr : les boucles de clés étrangères (A -> B -> A) sont résolues en différant une colonne optionnelle (NULL puis mise à jour).
  const fkList = tableNames.flatMap(n => live.get(n).fks);
  const plan = planOrder(tableNames, fkList, (t, c) => !!live.get(t)?.nullable.has(c));
  const deferredBy = new Map();
  for (const d of plan.deferred) { if (!deferredBy.has(d.child)) deferredBy.set(d.child, new Set()); deferredBy.get(d.child).add(d.child_col); }
  const current = await scopedRows(client, targetId);
  const currentTables = Object.keys(current.tables).filter(n => !protectedTables.has(n) && live.has(n));
  // 1. Casser les liens circulaires des lignes actuelles (colonne mise à NULL), puis supprimer enfant -> parent.
  //    Les données d'identité, les utilisateurs et le contrat restent en place : le Super Admin ne perd pas l'accès au client.
  for (const [name, cols] of deferredBy) {
    if (protectedTables.has(name) || !current.tables[name]) continue;
    const t = live.get(name); if (!t.pk.length) continue;
    for (const row of current.tables[name].rows) for (const col of cols) await client.query(`UPDATE public.${ident(name)} SET ${ident(col)}=NULL WHERE ${pkWhere(t)}`, t.pk.map(k => row[k]));
  }
  for (const name of plan.order) {
    if (protectedTables.has(name) || !current.tables[name]) continue;
    const t = live.get(name); if (!t.pk.length) continue;
    for (const row of current.tables[name].rows) await client.query(`DELETE FROM public.${ident(name)} WHERE ${pkWhere(t)}`, t.pk.map(k => row[k]));
  }
  if (reset) return { restored: false, deleted_tables: currentTables.length };
  // 2. Réinsertion parent -> enfant ; colonnes différées écrites à NULL puis mises à jour une fois toutes les lignes présentes.
  const later = [], closings = [];
  // Colonnes calculées par la base (ex. litres d'un index) : elles ne se réinsèrent pas.
  const { rows: gen } = await client.query("SELECT table_name, column_name FROM information_schema.columns WHERE table_schema='public' AND is_generated='ALWAYS'");
  const generated = new Set(gen.map(g => `${g.table_name}.${g.column_name}`));
  // Des déclencheurs modifient le stock et les présences pendant la réinsertion : ces deux tables passent en dernier.
  const order = [...plan.order].reverse().sort((x, y) => REWRITTEN_LAST.includes(x) - REWRITTEN_LAST.includes(y));
  let cleared = false;
  for (const name of order) {
    if (!cleared && REWRITTEN_LAST.includes(name)) { await clearAutoAttendance(client, targetId); cleared = true; }
    const pkgTable = rowsByTable[name]; if (!pkgTable || !pkgTable.rows.length) continue;
    const t = live.get(name), cols = pkgTable.columns.filter(c => t.cols.includes(c) && !generated.has(`${name}.${c}`)), def = deferredBy.get(name) || new Set();
    const updates = cols.filter(c => !t.pk.includes(c)).map(c => `${ident(c)}=EXCLUDED.${ident(c)}`);
    const placeholders = cols.map((_, i) => `$${i + 1}`).join(',');
    const conflict = t.pk.length ? `ON CONFLICT (${t.pk.map(ident).join(',')}) ${updates.length && !APPEND_ONLY.includes(name) ? 'DO UPDATE SET ' + updates.join(',') : 'DO NOTHING'}` : '';
    for (const row of pkgTable.rows) {
      const vals = cols.map(c => (def.has(c) ? null : columnValue(row[c], t, c)));
      // Un quart clôturé refuse ventes et index : il est réinséré non clôturé, puis reclôturé à la fin, dans la même transaction.
      if (name === 'shifts' && row.status === 'ferme') { vals[cols.indexOf('status')] = 'planifie'; closings.push(row.id); }
      await client.query(`INSERT INTO public.${ident(name)} (${cols.map(ident).join(',')}) VALUES (${placeholders}) ${conflict}`, vals);
      for (const c of def) if (cols.includes(c) && row[c] != null && !t.pk.includes(c)) later.push({ name, t, col: c, val: columnValue(row[c], t, c), pk: t.pk.map(k => row[k]) });
    }
  }
  if (!cleared) await clearAutoAttendance(client, targetId);
  for (const u of later) await client.query(`UPDATE public.${ident(u.name)} SET ${ident(u.col)}=$1 WHERE ${pkWhere(u.t, 2)}`, [u.val, ...u.pk]);
  if (closings.length) await client.query("UPDATE public.shifts SET status='ferme' WHERE id = ANY($1::bigint[])", [closings]);
  // 3. Réaligner les séquences des tables restaurées pour éviter les collisions d'identifiants.
  for (const name of [...plan.order].reverse()) {
    const t = live.get(name); if (!t || t.pk.length !== 1) continue; const pk = t.pk[0];
    const seq = (await client.query('SELECT pg_get_serial_sequence($1,$2) AS seq', [`public.${name}`, pk])).rows[0]?.seq;
    if (seq) await client.query(`SELECT setval($1, GREATEST(COALESCE((SELECT MAX(${ident(pk)}) FROM public.${ident(name)}),1),1), true)`, [seq]);
  }
  return { restored: true, restored_tables: tableNames.length, deferred_links: plan.deferred.length };
}
// ── Suppression définitive d'un compte client (Super Admin) ─────────────────────────────────────
// Factures de la plateforme : conservées (clé étrangère SET NULL), elles ne sont pas des données du client.
const KEEP_ON_DELETE = new Set(['platform_invoices']);
const DELETE_PHRASE = 'SUPPRIMER DEFINITIVEMENT CE CLIENT';
const REF_RE = /stored_files:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi;
const chunks = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
/** Identifiants des fichiers stockés (photos, logos, pièces jointes) cités dans un ensemble de valeurs. */
function storedFileIds(...values) {
  const ids = new Set();
  for (const v of values) for (const m of JSON.stringify(v ?? null).matchAll(REF_RE)) ids.add(m[1].toLowerCase());
  return [...ids];
}
/** Supprime TOUTES les lignes du client (fiche, stations, comptes, données) dans la transaction `c`. Ne touche à aucun autre client. */
async function purgeClientRows(c, id) {
  const live = await schema(c);
  const data = await scopedRows(c, id, { keep: KEEP_ON_DELETE });
  const names = Object.keys(data.tables);
  const plan = planOrder(names, names.flatMap(n => live.get(n).fks), (t, col) => !!live.get(t)?.nullable.has(col));
  // Les réglages client sont inclus dans scopedRows : leurs références participent à l'archive et à l'audit.
  const fileIds = storedFileIds(data.tables);
  const sharedFileIds = await findSharedStoredFileIds(c, fileIds, data.tables);
  const sharedSet = new Set(sharedFileIds);
  const fileRows = fileIds.length
    ? (await c.query('SELECT id,storage_key,file_size,storage_provider FROM public.stored_files WHERE id = ANY($1::uuid[])', [fileIds])).rows
    : [];
  if (fileRows.length !== fileIds.length) {
    throw new HttpError(409, 'Suppression refusée : une référence de fichier ne possède pas sa ligne stored_files.');
  }
  const exclusiveRows = fileRows.filter(row => !sharedSet.has(String(row.id).toLowerCase()));
  const remoteRows = exclusiveRows.filter(row => row.storage_provider === 'supabase');
  const localRows = exclusiveRows.filter(row => row.storage_provider !== 'supabase');
  await c.query(`DELETE FROM public.user_sessions WHERE user_id IN (SELECT id FROM public.users WHERE client_id=$1 AND COALESCE(is_global,false)=false)`, [id]);
  // 1. Casser les boucles de clés étrangères (colonne optionnelle mise à NULL), 2. supprimer enfants puis parents.
  for (const d of plan.deferred) {
    const t = live.get(d.child), rows = data.tables[d.child]?.rows || []; if (!t || !t.pk.length || !rows.length) continue;
    if (t.pk.length === 1) for (const part of chunks(rows.map(r => r[t.pk[0]]), 2000)) await c.query(`UPDATE public.${ident(d.child)} SET ${ident(d.child_col)}=NULL WHERE ${ident(t.pk[0])} = ANY($1)`, [part]);
    else for (const row of rows) await c.query(`UPDATE public.${ident(d.child)} SET ${ident(d.child_col)}=NULL WHERE ${pkWhere(t)}`, t.pk.map(k => row[k]));
  }
  const counts = {};
  for (const name of plan.order) {
    const t = live.get(name), rows = data.tables[name]?.rows || []; if (!rows.length) continue;
    if (!t.pk.length) throw new HttpError(409, `Suppression refusée : la table ${name} n'a pas de clé primaire exploitable.`);
    if (t.pk.length === 1) for (const part of chunks(rows.map(r => r[t.pk[0]]), 2000)) await c.query(`DELETE FROM public.${ident(name)} WHERE ${ident(t.pk[0])} = ANY($1)`, [part]);
    else for (const row of rows) await c.query(`DELETE FROM public.${ident(name)} WHERE ${pkWhere(t)}`, t.pk.map(k => row[k]));
    counts[name] = rows.length;
  }
  // Lignes liées sans clé étrangère (clé client_id seule) et réglages propres au client.
  for (const tn of ['error_log', 'license_reminders', 'usage_detail']) {
    const r = await c.query(`DELETE FROM public.${ident(tn)} WHERE client_id=$1`, [id]).catch(() => null);
    if (r?.rowCount) counts[tn] = (counts[tn] || 0) + r.rowCount;
  }
  // Dernière vérification : plus aucune ligne de la fiche client.
  if ((await c.query('SELECT 1 FROM public.clients WHERE id=$1', [id])).rowCount) throw new HttpError(409, 'Suppression incomplète : la fiche client existe encore. Aucune donnée modifiée.');
  let freed = 0, files = 0, queued = 0;
  if (localRows.length) {
    const localIds = localRows.map(row => row.id);
    const removed = await c.query('DELETE FROM public.stored_files WHERE id = ANY($1::uuid[]) RETURNING file_size', [localIds]);
    files = removed.rowCount;
    freed = removed.rows.reduce((sum, row) => sum + Number(row.file_size || 0), 0);
  }
  if (remoteRows.length) {
    const bucket = String(process.env.SUPABASE_STORAGE_BUCKET || '');
    if (!bucket) throw new HttpError(409, 'Suppression refusée : bucket Supabase absent, nettoyage distant impossible à préparer.');
    for (const row of remoteRows) {
      await c.query(
        `INSERT INTO public.storage_deletion_outbox(file_id,storage_key,bucket_name,project_url)
         VALUES ($1,$2,$3,$4) ON CONFLICT (file_id) DO NOTHING`,
        [row.id, row.storage_key, bucket, new URL(process.env.SUPABASE_URL).origin]
      );
      queued++;
    }
  }
  return {
    deleted_rows: Object.values(counts).reduce((a, b) => a + b, 0),
    deleted_tables: Object.keys(counts).length,
    deleted_files: files,
    preserved_shared_files: sharedFileIds.length,
    storage_cleanup_queued: queued,
    freed_file_bytes: freed
  };
}
async function logOperation({clientId=null,scope,kind,status,fileName=null,size=null,error=null,actorId}){try{await pool.query(`INSERT INTO backup_logs(kind,status,file_name,file_size,error_message,finished_at,meta) VALUES ($1,$2,$3,$4,$5,now(),$6::jsonb)`,[kind,status,fileName,size,error,JSON.stringify({scope,client_id:clientId,actor_id:actorId})]);}catch(e){console.warn('[tenant-backup] journal:',e.message);}}

r.get('/admin/clients/:id/isolated-backups',needGlobal,wrap(async(req,res)=>{const id=Number(req.params.id);if(!Number.isInteger(id)||id<1)throw new HttpError(400,'Identifiant client invalide.');const {rowCount}=await pool.query('SELECT 1 FROM clients WHERE id=$1',[id]);if(!rowCount)throw new HttpError(404,'Client introuvable.');res.json({client_id:id,backups:listFiles('client',id)});}));
r.post('/admin/clients/:id/isolated-backups',needGlobal,wrap(async(req,res)=>{const id=Number(req.params.id);await verifyPassword(req,req.body?.superadmin_password);const {rowCount}=await pool.query('SELECT 1 FROM clients WHERE id=$1',[id]);if(!rowCount)throw new HttpError(404,'Client introuvable.');try{const b=await createPackage('client',id);await logOperation({clientId:id,scope:'client',kind:'client-backup',status:'ok',fileName:b.name,size:b.size,actorId:req.user.id});await audit(pool,req,'maintenance',`Sauvegarde isolée du client ${id}: ${b.name}`);res.json({ok:true,...b});}catch(e){await logOperation({clientId:id,scope:'client',kind:'client-backup',status:'failed',error:e.message,actorId:req.user.id});throw e;}}));
r.get('/admin/clients/:id/isolated-backups/:name',needGlobal,wrap(async(req,res)=>{const id=Number(req.params.id),name=String(req.params.name);if(!NAME.test(name)||!name.startsWith(`smp-client-${id}-`))throw new HttpError(400,'Nom de fichier invalide pour ce client.');const file=path.join(CLIENT_DIR(id),name);if(!fs.existsSync(file))throw new HttpError(404,'Sauvegarde introuvable.');res.download(file,name);}));
r.post('/admin/clients/:id/isolated-restore',needGlobal,express.raw({type:['application/gzip','application/x-gzip','application/octet-stream','application/json','text/json','text/plain'],limit:Math.max(1,Math.min(200,+(process.env.RESTORE_MAX_MB||100)))*1024*1024}),wrap(async(req,res)=>{if(process.env.CLIENT_RESTORE_ENABLED!=='1')throw new HttpError(403,'Restauration client désactivée par sécurité. Activez CLIENT_RESTORE_ENABLED=1 uniquement après validation sur une base de test.');await verifyPassword(req,req.headers['x-superadmin-password']);const id=Number(req.params.id);if(!Number.isInteger(id)||id<1)throw new HttpError(400,'Identifiant client invalide.');const buf=req.body;if(!Buffer.isBuffer(buf)||buf.length<2)throw new HttpError(400,'Fichier de sauvegarde absent ou vide.');const pkg=parsePackageBuffer(buf,'client');if(Number(pkg.client?.id)!==id)throw new HttpError(400,`Cette archive appartient au client ${pkg.client?.id ?? 'inconnu'}, pas au client ${id}.`);const safety=await createPackage('client',id);await logOperation({clientId:id,scope:'client',kind:'client-backup',status:'ok',fileName:safety.name,size:safety.size,actorId:req.user.id});const c=await pool.connect();let result;try{await c.query('BEGIN');result=await applyPackage(c,pkg,id);await c.query('COMMIT');}catch(e){await c.query('ROLLBACK').catch(()=>{});await logOperation({clientId:id,scope:'client',kind:'client-restore',status:'failed',fileName:null,size:buf.length,error:e.message,actorId:req.user.id});throw e;}finally{c.release();}await logOperation({clientId:id,scope:'client',kind:'client-restore',status:'ok',fileName:null,size:buf.length,actorId:req.user.id});await audit(pool,req,'maintenance',`Restauration isolée du client ${id}; sauvegarde de sécurité ${safety.name}`);await pool.query('UPDATE user_sessions SET revoked_at=now() WHERE user_id IN (SELECT id FROM users WHERE client_id=$1)',[id]).catch(()=>{});res.json({ok:true,client_id:id,safety_backup:safety.name,...result,note:'Restauration du périmètre client terminée. Les utilisateurs, stations et contrat existants ont été conservés.'});}));
r.post('/admin/clients/:id/isolated-reset',needGlobal,wrap(async(req,res)=>{if(process.env.CLIENT_RESET_ENABLED!=='1')throw new HttpError(403,'Réinitialisation client désactivée par sécurité. Configurez CLIENT_RESET_ENABLED=1 après test isolé.');await verifyPassword(req,req.body?.superadmin_password);if(req.body?.confirmation!=='REINITIALISER CE CLIENT')throw new HttpError(400,'Saisissez exactement REINITIALISER CE CLIENT.');const id=Number(req.params.id);if(!Number.isInteger(id)||id<1)throw new HttpError(400,'Identifiant client invalide.');const {rowCount}=await pool.query('SELECT 1 FROM clients WHERE id=$1',[id]);if(!rowCount)throw new HttpError(404,'Client introuvable.');const b=await createPackage('client',id);const c=await pool.connect();let result;try{await c.query('BEGIN');await c.query("SELECT set_config('station_manager.audited_client_reset','on',true)");const pkg=readPackage(path.join(CLIENT_DIR(id),b.name));result=await applyPackage(c,pkg,id,{reset:true});await audit(c,req,'maintenance',`Réinitialisation isolée du client ${id}; sauvegarde préalable ${b.name}`,'clients',id,null,{backup:b.name,scope:'client',reset:true});await c.query('COMMIT');}catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}await logOperation({clientId:id,scope:'client',kind:'client-reset',status:'ok',fileName:b.name,size:b.size,actorId:req.user.id});res.json({ok:true,client_id:id,backup:b.name,...result});}));
r.post('/admin/clients/:id/permanent-delete', needGlobal, wrap(async (req, res) => {
  if (process.env.CLIENT_DELETE_ENABLED !== '1') throw new HttpError(403, 'Suppression définitive désactivée par sécurité. Configurez CLIENT_DELETE_ENABLED=1 après essai sur une base de test.');
  await verifyPassword(req, req.body?.superadmin_password);
  const id = Number(req.params.id); if (!Number.isInteger(id) || id < 1) throw new HttpError(400, 'Identifiant client invalide.');
  if (req.body?.confirmation !== DELETE_PHRASE) throw new HttpError(400, `Saisissez exactement ${DELETE_PHRASE}.`);
  const { rows: [cl] } = await pool.query('SELECT id,name,code FROM clients WHERE id=$1', [id]);
  if (!cl) throw new HttpError(404, 'Client introuvable.');
  if (String(req.body?.client_name || '').trim() !== String(cl.name || '').trim()) throw new HttpError(400, 'Le nom du client saisi ne correspond pas : suppression refusée.');
  if ((await pool.query('SELECT 1 FROM users WHERE client_id=$1 AND is_global=true LIMIT 1', [id])).rowCount || Number(req.user.client_id) === id) throw new HttpError(409, 'Ce compte contient un compte Super Admin : suppression refusée.');
  // Archive finale et suppression partagent la même transaction sérialisable :
  // aucun changement client ne peut se glisser entre la sauvegarde et la purge.
  const c = await pool.connect(); let result, b;
  try {
    await c.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
    await c.query('SELECT id FROM public.clients WHERE id=$1 FOR UPDATE', [id]);
    b = await createPackage('client', id, c);
    await c.query("SELECT set_config('station_manager.audited_client_reset','on',true)");
    await c.query("SELECT set_config('station_manager.audited_client_delete','on',true)");
    result = await purgeClientRows(c, id);
    await audit(c, { sid: null, user: req.user, ip: req.ip }, 'maintenance', `Suppression définitive du client ${id} (${cl.name}); archive finale ${b.name}`, 'clients', id, { name: cl.name, code: cl.code }, { archive: b.name, ...result });
    await c.query('COMMIT');
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    await logOperation({ clientId: id, scope: 'client', kind: 'client-delete', status: 'failed', fileName: b?.name || null, error: e.message, actorId: req.user.id });
    throw e;
  } finally { c.release(); }
  const storageCleanup = result.storage_cleanup_queued
    ? await processPendingStorageDeletes(pool, storage).catch(error => ({ deleted: 0, pending: result.storage_cleanup_queued, errors: [{ message: String(error.message || error).slice(0, 500) }] }))
    : { deleted: 0, pending: 0, errors: [] };
  await logOperation({ clientId: id, scope: 'client', kind: 'client-delete', status: 'ok', fileName: b.name, size: b.size, actorId: req.user.id, error: storageCleanup.pending ? 'Nettoyage Storage différé : ' + storageCleanup.pending + ' objet(s).' : null });
  // Ne garder que l'archive finale : les anciennes sauvegardes de ce client occupent du disque pour rien.
  let removed = 0; for (const f of listFiles('client', id)) if (f.name !== b.name) { try { fs.rmSync(path.join(CLIENT_DIR(id), f.name), { force: true }); removed++; } catch {} }
  res.json({ ok: true, client_id: id, archive: b.name, archive_size: b.size, old_backups_removed: removed, ...result, storage_cleanup: storageCleanup });
}));
r.post('/admin/maintenance/storage-deletions/retry', needGlobal, wrap(async (req, res) => {
  await verifyPassword(req, req.body?.superadmin_password);
  const result = await processPendingStorageDeletes(pool, storage);
  res.json({ ok: result.pending === 0, ...result });
}));
r.get('/admin/deleted-clients/:id/archives/:name', needGlobal, wrap(async (req, res) => {
  const id = Number(req.params.id), name = String(req.params.name);
  if (!Number.isInteger(id) || id < 1 || !NAME.test(name) || !name.startsWith(`smp-client-${id}-`)) throw new HttpError(400, 'Nom de fichier invalide pour ce client.');
  const file = path.join(CLIENT_DIR(id), name); if (!fs.existsSync(file)) throw new HttpError(404, 'Archive introuvable.');
  res.download(file, name);
}));
r.get('/admin/maintenance/platform-backup-history',needGlobal,wrap(async(_req,res)=>{const {rows}=await pool.query(`SELECT id,kind,status,file_name,file_size,error_message,email_sent,email_error,started_at,finished_at,meta FROM backup_logs WHERE meta->>'scope'='platform' ORDER BY started_at DESC LIMIT 50`);res.json({backups:listFiles('platform'),logs:rows});}));
r.get('/admin/clients/:id/isolated-backup-history',needGlobal,wrap(async(req,res)=>{const id=Number(req.params.id);const {rowCount}=await pool.query('SELECT 1 FROM clients WHERE id=$1',[id]);if(!rowCount)throw new HttpError(404,'Client introuvable.');const {rows}=await pool.query(`SELECT id,kind,status,file_name,file_size,error_message,email_sent,email_error,started_at,finished_at,meta FROM backup_logs WHERE meta->>'scope'='client' AND meta->>'client_id'=$1 ORDER BY started_at DESC LIMIT 50`,[String(id)]);res.json({backups:listFiles('client',id),logs:rows});}));
r.get('/admin/maintenance/platform-backups',needGlobal,wrap(async(_req,res)=>res.json({backups:listFiles('platform')})));
r.post('/admin/maintenance/platform-backups',needGlobal,wrap(async(req,res)=>{await verifyPassword(req,req.body?.superadmin_password);const b=await createPackage('platform');await logOperation({scope:'platform',kind:'platform-backup',status:'ok',fileName:b.name,size:b.size,actorId:req.user.id});await audit(pool,req,'maintenance',`Sauvegarde séparée de la plateforme: ${b.name}`);res.json({ok:true,...b});}));
r.get('/admin/maintenance/platform-backups/:name',needGlobal,wrap(async(req,res)=>{const name=String(req.params.name);if(!NAME.test(name)||!name.startsWith('smp-platform-'))throw new HttpError(400,'Nom de sauvegarde plateforme invalide.');const file=path.join(PLATFORM_DIR(),name);if(!fs.existsSync(file))throw new HttpError(404,'Sauvegarde plateforme introuvable.');res.download(file,name);}));
r.post('/admin/maintenance/platform-restore',needGlobal,express.raw({type:['application/gzip','application/x-gzip','application/octet-stream'],limit:Math.max(1,Math.min(200,+(process.env.RESTORE_MAX_MB||100)))*1024*1024}),wrap(async(req,res)=>{if(process.env.PLATFORM_RESTORE_ENABLED!=='1')throw new HttpError(403,'Restauration plateforme désactivée par sécurité. Configurez PLATFORM_RESTORE_ENABLED=1 après test isolé.');await verifyPassword(req,req.headers['x-superadmin-password']);if(!Buffer.isBuffer(req.body)||req.body.length<50)throw new HttpError(400,'Fichier de sauvegarde absent.');let pkg;try{pkg=JSON.parse(zlib.gunzipSync(req.body).toString('utf8'));}catch{throw new HttpError(400,'Archive gzip/JSON invalide.');}if(pkg.format!=='station-manager-pro-logical-backup'||pkg.version!==1||pkg.scope!=='platform'||!pkg.tables)throw new HttpError(400,'Cette archive n’est pas une sauvegarde de plateforme.');const safety=await createPackage('platform');await logOperation({scope:'platform',kind:'platform-backup',status:'ok',fileName:safety.name,size:safety.size,actorId:req.user.id});const c=await pool.connect();let count=0;try{await c.query('BEGIN');const live=await schema(c);const allowed=new Set(['users','roles','permissions','role_permissions','app_settings','settings','usage_reports']);const names=Object.keys(pkg.tables).filter(n=>allowed.has(n));for(const n of names){if(!live.has(n)||pkg.tables[n].columns.some(col=>!live.get(n).cols.includes(col)))throw new HttpError(400,`Schéma incompatible : ${n}.`);}
  // Ne remplacer que le compte global et les paramètres sans rattachement client/station.
  for(const n of names){const t=live.get(n);for(const row of pkg.tables[n].rows||[]){if(n==='users'&&!row.is_global)continue;if((n==='app_settings'||n==='settings')&&((t.cols.includes('client_id')&&row.client_id!=null)||(t.cols.includes('station_id')&&row.station_id!=null)))continue;const cols=pkg.tables[n].columns.filter(x=>t.cols.includes(x));const vals=cols.map(x=>row[x]===undefined?null:restoreColumnValue(row[x], t.types.get(x)));const updates=cols.filter(x=>!t.pk.includes(x)).map(x=>`${ident(x)}=EXCLUDED.${ident(x)}`);await c.query(`INSERT INTO public.${ident(n)} (${cols.map(ident).join(',')}) VALUES (${cols.map((_,i)=>`$${i+1}`).join(',')}) ON CONFLICT (${t.pk.map(ident).join(',')}) ${updates.length?'DO UPDATE SET '+updates.join(','):'DO NOTHING'}`,vals);count++;}}
  count+=await restorePlatformFiles(c,live,pkg,names);
  await c.query('COMMIT');}catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}await pool.query('UPDATE user_sessions SET revoked_at=now() WHERE user_id IN (SELECT id FROM users WHERE is_global=true)').catch(()=>{});await logOperation({scope:'platform',kind:'platform-restore',status:'ok',size:req.body.length,actorId:req.user.id});await audit(pool,req,'maintenance','Restauration de la configuration de plateforme (sans données clients)');res.json({ok:true,restored_records:count,safety_backup:safety.name,note:'Configuration plateforme restaurée. Aucune donnée métier client n’a été remplacée; reconnectez-vous.'});}));

module.exports=r;
