'use strict';
// Vérifie le branchement du moteur stored_files vers l'adaptateur avec des doubles isolés.
const assert = require('assert');
const corePath = require.resolve('../src/core');
const storagePath = require.resolve('../src/supabase_storage');
const filesPath = require.resolve('../src/files');
const calls = [];
let row = null;
let removeCalls = [];
const fakePool = { async query(sql, params = []) {
  calls.push({sql,params});
  if (/^INSERT INTO stored_files/.test(sql)) { row={id:params[0],key:params[1],mime:params[2],content:params[4],provider:params[5],sha:params[6]}; return {rows:[],rowCount:1}; }
  if (/^SELECT content,storage_key,storage_provider/.test(sql)) return {rows:row&&row.id===params[0]?[{content:row.content,storage_key:row.key,storage_provider:row.provider}]:[]};
  if (/^SELECT storage_key,storage_provider/.test(sql)) return {rows:row&&row.id===params[0]?[{storage_key:row.key,storage_provider:row.provider}]:[]};
  if (/^SELECT mime_type/.test(sql)) return {rows:row?[{mime_type:row.mime}]:[]};
  if (/^DELETE FROM stored_files/.test(sql)) {row=null;return {rows:[],rowCount:1};}
  throw new Error('SQL inattendu : '+sql);
}};
const fakeStorage={isEnabled:()=>true,upload:async(key,bytes,mime)=>({path:key,size:bytes.length,sha256:'a'.repeat(64)}),download:async key=>Buffer.from('downloaded:'+key),remove:async key=>{removeCalls.push(key);}};
const originalCore=require.cache[corePath],originalStorage=require.cache[storagePath];
require.cache[corePath]={id:corePath,filename:corePath,loaded:true,exports:{pool:fakePool,HttpError:class HttpError extends Error{constructor(status,message){super(message);this.status=status;}}}};
require.cache[storagePath]={id:storagePath,filename:storagePath,loaded:true,exports:fakeStorage};
delete require.cache[filesPath];
const files=require('../src/files');
const png=Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0,0,0,0,0]);
(async()=>{
 try{
  const ref=await files.save('station-1/photo','data:image/png;base64,'+png.toString('base64'));
  assert.match(ref,/^stored_files:[0-9a-f-]{36}\.png$/i);
  assert.strictEqual(row.provider,'supabase');
  assert.strictEqual(row.content,null);
  assert.strictEqual(row.sha,'a'.repeat(64));
  assert.strictEqual((await files.read(ref)).toString(),'downloaded:'+row.key);
  assert.strictEqual(await files.typeOf(ref),'image/png');
  const key=row.key;
  await files.remove(ref);
  assert.strictEqual(row,null);
  assert.deepStrictEqual(removeCalls,[key]);
  assert.ok(calls.some(c=>/storage_provider,sha256/.test(c.sql)));
  console.log('7/7 tests branchement moteur fichiers réussis');
 }finally{
  delete require.cache[filesPath];
  if(originalCore)require.cache[corePath]=originalCore;else delete require.cache[corePath];
  if(originalStorage)require.cache[storagePath]=originalStorage;else delete require.cache[storagePath];
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
