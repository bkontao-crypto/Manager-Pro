'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const full = require('../scripts/restore-full-supabase-backup');

async function main() {
  assert.deepStrictEqual(full.parseArgs(['--dump','a.gz','--storage-export','storage','--target-prefix','ci-target-123']), {
    dump:'a.gz', storageExport:'storage', targetPrefix:'ci-target-123'
  });
  assert.throws(() => full.parseArgs(['--unknown','x']), /Argument inconnu/);
  assert.throws(() => full.validateTargetDatabaseUrl('postgres://u:p@example.com/db_test'), /local de test/);
  assert.throws(() => full.validateTargetDatabaseUrl('postgres://u:p@localhost/db_prod'), /contenir/);
  assert.throws(() => full.validateTargetDatabaseUrl('postgres://u:p@localhost/db_production_test'), /interdite/);
  assert.strictEqual(full.validateTargetDatabaseUrl('postgres://u:p@127.0.0.1:5432/managerpro_restore_test').database, 'managerpro_restore_test');

  const root = fs.mkdtempSync(path.join(os.tmpdir(),'manager-pro-full-restore-cli-'));
  try {
    const dump = path.join(root,'dump.sql.gz');
    fs.writeFileSync(dump,'synthetic dump');
    const storageDir = path.join(root,'storage');
    fs.mkdirSync(storageDir);
    fs.writeFileSync(path.join(storageDir,'MANIFEST.storage.json'), JSON.stringify({
      format:'manager-pro-supabase-storage-backup', version:1, prefix:'ci-source-123',
      object_count:0,total_bytes:0,objects:[]
    }));
    const env = {
      DATABASE_URL:'postgres://u:p@127.0.0.1:5432/managerpro_restore_test',
      SUPABASE_URL:'https://txherrsevhplpveskyhp.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY:'test-service-role-key-only',
      SUPABASE_STORAGE_BUCKET:'manager-pro-storage-test'
    };
    const args = {dump,storageExport:storageDir,targetPrefix:'ci-target-456'};
    assert.strictEqual(full.validateInputs(args,env).database,'managerpro_restore_test');
    assert.throws(() => full.validateInputs({...args,targetPrefix:'ci-source-123/sub'},env), /distinct et non imbriqué/);
    assert.throws(() => full.validateInputs(args,{...env,SUPABASE_STORAGE_BUCKET:'manager-pro-files'}), /bucket privé de test/);
    assert.throws(() => full.validateInputs(args,{...env,SUPABASE_URL:'https://other-project.supabase.co'}), /instance Supabase de test/);
    assert.throws(() => full.validateInputs(args,{...env,DATABASE_URL:'postgres://u:p@db.example.com/managerpro_restore_test'}), /local de test/);

    const emptyClient = {query: async () => ({rows:[{count:0}]})};
    const occupiedClient = {query: async () => ({rows:[{count:1}]})};
    await full.assertEmptyDatabase(emptyClient);
    await assert.rejects(() => full.assertEmptyDatabase(occupiedClient), /doit être vide/);

    const id = crypto.randomUUID();
    const sourceKey = 'ci-source-123/docs/a.pdf';
    const targetKey = 'ci-target-456/docs/a.pdf';
    const calls = [];
    const fakeClient = {query: async (sql, params) => {
      calls.push({sql,params});
      if (sql.startsWith('SELECT id,storage_key')) return {rows:[{id,storage_key:sourceKey,file_size:4,sha256:'a'.repeat(64)}],rowCount:1};
      if (sql.startsWith('UPDATE stored_files')) return {rowCount:1};
      return {rowCount:1,rows:[]};
    }};
    const changes = await full.remapDatabaseKeys(fakeClient,'ci-source-123','ci-target-456',{
      objects:[{key:'docs/a.pdf',size:4,sha256:'a'.repeat(64)}]
    });
    assert.strictEqual(changes.length,1);
    assert.strictEqual(changes[0].newKey,targetKey);
    assert.ok(calls.some(call => call.sql === 'BEGIN'));
    assert.ok(calls.some(call => call.sql === 'COMMIT'));

    const badClient = {query: async sql => sql.startsWith('SELECT id,storage_key')
      ? {rows:[{id,storage_key:'elsewhere/a.pdf',file_size:4,sha256:'a'.repeat(64)}],rowCount:1}
      : {rowCount:1,rows:[]}};
    await assert.rejects(() => full.remapDatabaseKeys(badClient,'ci-source-123','ci-target-456',{
      objects:[{key:'docs/a.pdf',size:4,sha256:'a'.repeat(64)}]
    }), /ne couvre pas chaque ligne/);
  } finally {
    fs.rmSync(root,{recursive:true,force:true});
  }
  // Inventaire exhaustif : chemins historiques, références normalisées et réglages JSON.
  const refId = crypto.randomUUID();
  const scanCalls = [];
  const scanClient = { query: async (sql) => {
    scanCalls.push(sql);
    if (sql.includes('information_schema.columns')) return { rows: [
      {table_schema:'public',table_name:'users',column_name:'photo_path'},
      {table_schema:'public',table_name:'message_attachments',column_name:'storage_ref'},
      {table_schema:'public',table_name:'app_settings',column_name:'value'}
    ]};
    if (sql.includes('"users"')) return { rows:[{reference_value:'stored_files:'+refId}] };
    if (sql.includes('"message_attachments"')) return { rows:[{reference_value:'stored_files:'+refId}] };
    if (sql.includes('"app_settings"')) return { rows:[{reference_value:JSON.stringify({banner:'stored_files:'+refId})}] };
    return { rows:[] };
  }};
  const refs = await full.collectStorageReferences(scanClient);
  assert.strictEqual(refs.length,3);
  assert.ok(refs.some(x => x.table==='users' && x.column==='photo_path'));
  assert.ok(refs.some(x => x.table==='message_attachments' && x.column==='storage_ref'));
  assert.ok(refs.some(x => x.table==='app_settings' && x.column==='value'));
  assert.strictEqual(refs[0].id,refId);
  assert.ok(scanCalls.some(sql => sql.includes("data_type IN ('text','character varying','character','json','jsonb')")));

  console.log('supabase-storage-full-restore-cli : arguments + destination guards + empty DB + atomic key remap OK');
}
main().catch(error => { console.error(error.stack || error.message); process.exitCode=1; });
