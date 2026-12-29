// Contrôles statiques de la suppression définitive d'un client (sans base ni serveur).
// Le comportement réel est vérifié par test/client-permanent-delete.js (base PostgreSQL de test).
const fs = require('fs'), path = require('path'), assert = require('assert');
const rd = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let n = 0; const check = (m, f) => { f(); n++; console.log('✔ ' + m); };
const src = rd('src/tenant-backups.js'), mig = rd('migrations/128_suppression_definitive_client.sql'), ui = rd('public/ext-detail-pages.js'), bundle = rd('public/bundle-app.js');
const route = src.slice(src.indexOf("r.post('/admin/clients/:id/permanent-delete'"), src.indexOf("r.get('/admin/deleted-clients/"));
check('la route existe, réservée au Super Admin', () => assert.ok(/permanent-delete', needGlobal/.test(route)));
check('désactivée tant que CLIENT_DELETE_ENABLED≠1, contrôle avant toute opération', () => { const a = route.indexOf("CLIENT_DELETE_ENABLED !== '1'"), b = route.indexOf('verifyPassword'); assert.ok(a > 0 && a < b); });
check('mot de passe, phrase exacte et nom du client exigés', () => { assert.ok(route.includes('verifyPassword(req')); assert.ok(route.includes('DELETE_PHRASE')); assert.ok(route.includes('client_name')); });
check('refus si le compte contient un Super Admin', () => assert.ok(/is_global=true/.test(route)));
check('archive finale créée dans la transaction sérialisable avant la purge', () => assert.ok(route.includes('BEGIN ISOLATION LEVEL SERIALIZABLE') && route.indexOf("createPackage('client', id, c)") < route.indexOf('purgeClientRows(c, id)')));
check('transaction : BEGIN, drapeaux audités, ROLLBACK en cas d\'erreur, audit avant COMMIT', () => { assert.ok(route.includes("audited_client_delete")); assert.ok(route.includes("ROLLBACK")); assert.ok(route.indexOf('await audit(') < route.indexOf("COMMIT")); });
check('factures de la plateforme conservées', () => assert.ok(/KEEP_ON_DELETE = new Set\(\['platform_invoices'\]\)/.test(src)));
check('les références partagées sont détectées avant suppression', () => assert.ok(src.includes('findSharedStoredFileIds(c, fileIds, data.tables') && src.includes('preserved_shared_files')));
check('les objets Supabase exclusifs sont placés dans une file transactionnelle', () => assert.ok(src.includes('storage_deletion_outbox') && src.includes('storage_cleanup_queued')));
check('les fichiers BYTEA exclusifs sont supprimés, les références partagées conservées', () => assert.ok(src.includes('localRows') && src.includes('sharedSet.has')));
check('le nettoyage distant peut être repris par une route Super Admin', () => assert.ok(src.includes('/admin/maintenance/storage-deletions/retry') && src.includes('processPendingStorageDeletes')));
check('migration 128 : suppression seule autorisée sur les journaux en ajout seul', () => { for (const f of ['audit_append_only', 'user_activity_append_only', 'qr_events_append_only']) assert.ok(mig.includes(f)); assert.ok((mig.match(/TG_OP = 'DELETE' AND current_setting\('station_manager\.audited_client_delete', true\) = 'on'/g) || []).length === 3); assert.ok(!/UPDATE' AND/.test(mig)); });
check('migration 128 : type client-delete accepté par backup_logs', () => assert.ok(mig.includes("'client-delete'")));
check('désactivée par défaut dans .env.example', () => assert.ok(/^CLIENT_DELETE_ENABLED=0$/m.test(rd('.env.example'))));
check('état exposé à l\'interface (backup-status)', () => assert.ok(rd('src/maintenance.js').includes('client_delete_enabled')));
check('interface : carte, 3 champs de confirmation et bouton (source et bundle)', () => { for (const t of [ui, bundle]) { assert.ok(t.includes('deleteClientPermanently')); assert.ok(t.includes('client_delete_name_')); assert.ok(t.includes('client_delete_confirmation_')); assert.ok(t.includes('client_delete_password_')); assert.ok(t.includes('/permanent-delete')); } });
console.log(`\n${n}/${n} contrôles réussis`);
