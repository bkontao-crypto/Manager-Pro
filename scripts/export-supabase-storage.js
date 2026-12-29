'use strict';
require('dotenv').config();
const path = require('path');
const { exportObjects } = require('../src/supabase_storage_backup');

function readArg(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : '';
}

(async () => {
  const prefix = readArg('--prefix');
  const destination = readArg('--destination');
  if (!prefix || !destination) {
    throw new Error('Usage : node scripts/export-supabase-storage.js --prefix <prefix-non-vide> --destination <nouveau-dossier>');
  }
  const result = await exportObjects(path.resolve(destination), { prefix });
  console.log('Export Supabase Storage vérifié localement : ' + result.object_count + ' objet(s), ' + result.total_bytes + ' octet(s).');
  console.log('Manifeste : ' + path.join(result.destination, 'MANIFEST.storage.json'));
})().catch(error => {
  console.error('Export Supabase Storage échoué : ' + error.message);
  process.exitCode = 1;
});
