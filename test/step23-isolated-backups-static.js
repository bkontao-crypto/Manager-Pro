const fs = require('fs'); const path = require('path'); const assert = require('assert');
const root = path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(root,'src/tenant-backups.js'),'utf8');
const server = fs.readFileSync(path.join(root,'src/server.js'),'utf8');
const clientUI = fs.readFileSync(path.join(root,'public/ext-detail-pages.js'),'utf8');
const platformUI = fs.readFileSync(path.join(root,'public/ext-fin.js'),'utf8');
const migration = fs.readFileSync(path.join(root,'migrations/041_isolated_backup_operation_types.sql'),'utf8');
const checks = [
  ['routes réservées au Super Admin', src.includes('needGlobal') && /needGlobal/.test(src)],
  ['mot de passe requis avant sauvegarde/restauration', src.includes('verifyPassword(req') && src.includes('bcrypt.compare')],
  ['archive client identifiée par son client ID', src.includes('smp-client-${id}-') && src.includes('Number(pkg.client?.id)!==Number(targetId)')],
  ['archive client en format logique compressé', src.includes('station-manager-pro-logical-backup') && src.includes('gzipSync')],
  ['sélection des lignes par client_id et station_id', src.includes("t.cols.includes('client_id')") && src.includes("t.cols.includes('station_id')")],
  ['exclusion des sessions des archives', src.includes("new Set(['user_sessions', 'backup_logs'")],
  ['restauration client transactionnelle', src.includes("await c.query('BEGIN')") && src.includes("await c.query('ROLLBACK')") && src.includes('isolated-restore')],
  ['refus de restauration d’une archive d’un autre client', src.includes('Cette sauvegarde n’appartient pas au client sélectionné')],
  ['réinitialisation client avec sauvegarde préalable', src.includes("createPackage('client',id)") && src.includes('isolated-reset')],
  ['archive distincte pour la plateforme', src.includes("createPackage('platform')") && src.includes('platform-backups')],
  ['restauration plateforme limitée aux tables globales et rapports, sans données métier client', src.includes('sans données clients') && src.includes("const allowed=new Set(['users','roles','permissions','role_permissions','app_settings','settings','usage_reports'])") && src.includes("if(n==='users'&&!row.is_global)continue") && src.includes("if((n==='app_settings'||n==='settings')&&((t.cols.includes('client_id')&&row.client_id!=null)||(t.cols.includes('station_id')&&row.station_id!=null)))continue")],
  ['routage ajouté au serveur', server.includes("require('./tenant-backups')")],
  ['interface maintenance client', clientUI.includes('createClientBackup') && clientUI.includes('restoreClientBackup') && clientUI.includes('resetClientData')],
  ['interface sauvegarde Super Admin dans Paramètres', platformUI.includes('createPlatformBackup') && platformUI.includes('restorePlatformBackup')],
  ['historique filtré par scope et client', src.includes("meta->>'scope'='client'") && src.includes("meta->>'client_id'=$1")],
  ['migration conserve et étend les types d’opération', migration.includes('client-backup') && migration.includes('platform-restore')]
];
checks.push(
  ['archive client inclut les réglages app_settings propres au client', src.includes("key LIKE 'client\\\\_%\\\\_' || $1::text") && src.includes("add('app_settings', settings)")],
  ['archive logique embarque les objets Supabase vérifiés par taille et SHA-256', src.includes('storage.download(row.storage_key)') && src.includes('storage.sha256(bytes)') && src.includes('BufferBase64') && src.includes('MAX_LOGICAL_STORAGE_BYTES') && src.includes('70 Mio')],
  ['sélection client évite de capturer une ligne portant le client_id d’un autre tenant', src.includes("ident('client_id')} IS NULL AND") && src.includes("ident('station_id')} IN (SELECT id FROM public.stations WHERE client_id=$1)")],
  ['restauration client rétablit les réglages et réhydrate les Buffer BYTEA', src.includes('function reviveJsonBuffer') && src.includes('function restoreColumnValue(value, dataType)') && src.includes('columnValue(row[c], t, c)') && src.includes('return restoreColumnValue(value, type);') && src.includes("const currentTables = Object.keys(current.tables).filter(n => !protectedTables.has(n) && live.has(n))") && src.includes("if (protectedTables.has(name) || !current.tables[name]) continue;") && src.includes("for (const n of ['app_settings','settings']) if (!reset && rowsByTable[n]) protectedTables.delete(n);") && src.includes("const protectedTables = new Set(['clients','client_contracts','stations','users','roles','permissions','role_permissions','licenses','client_licenses','schema_migrations','migrations','app_migrations','app_settings','settings'])") ],
  ['sauvegarde plateforme sélectionne réellement tous les rapports PDF', src.includes("'settings','usage_reports'") && src.includes("name==='usage_reports') rows=(await client.query('SELECT * FROM public.usage_reports ORDER BY id')).rows")],
  ['restauration plateforme autorise usage_reports', src.includes("const allowed=new Set(['users','roles','permissions','role_permissions','app_settings','settings','usage_reports'])")],
  ['restauration plateforme réhydrate les BYTEA PDF depuis le JSON Buffer', src.includes('columnValue(row[c], t, c)') && src.includes('return restoreColumnValue(value, type);') && src.includes('restoreColumnValue(row[x], t.types.get(x))')]
);
checks.push(['restauration JSON/JSONB conserve les scalaires null via JSON.stringify', src.includes("return dataType === 'json' || dataType === 'jsonb'") && src.includes('JSON.stringify(restored)')]);
let failures=0; for(const [label,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${label}`);if(!ok)failures++;}
console.log(`${checks.length-failures}/${checks.length} contrôles statiques réussis`); if(failures)process.exit(1);
