'use strict';
const assert = require('assert');
const { findSharedStoredFileIds } = require('../src/storage-reference-audit');

(async () => {
  const sharedId = '00000000-0000-4000-8000-000000000001';
  const ownedId = '00000000-0000-4000-8000-000000000002';
  const calls = [];
  const client = {
    async query(sql, args = []) {
      calls.push({ sql, args });
      if (sql.includes('information_schema.columns')) return { rows: [
        { table_name: 'app_settings', column_name: 'value' },
        { table_name: 'customers', column_name: 'photo_path' }
      ] };
      if (sql.includes('FROM public."app_settings"')) return { rows: [{ file_id: sharedId, row_count: 2 }] };
      if (sql.includes('FROM public."customers"')) return { rows: [{ file_id: ownedId, row_count: 1 }] };
      throw new Error('SQL inattendu : ' + sql);
    }
  };
  const shared = await findSharedStoredFileIds(client, [sharedId, ownedId], {
    app_settings: { rows: [{ value: { image: 'stored_files:' + sharedId + '.png' } }] },
    customers: { rows: [{ photo_path: 'stored_files:' + ownedId + '.png' }] }
  });
  assert.deepStrictEqual(shared, [sharedId], 'une référence externe conserve le fichier partagé');
  assert.ok(calls.length >= 3);
  console.log('storage-reference-audit-unit : fichier partagé conservé, fichier propre non partagé OK');
})().catch(error => { console.error(error); process.exit(1); });
