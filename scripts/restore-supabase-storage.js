'use strict';
require('dotenv').config();
const path = require('path');
const { restoreObjects } = require('../src/supabase_storage_restore');

function readArg(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : '';
}

(async () => {
  const source = readArg('--source');
  const targetPrefix = readArg('--target-prefix');
  if (!source || !targetPrefix) {
    throw new Error('Usage : node scripts/restore-supabase-storage.js --source <dossier-sauvegarde> --target-prefix <nouveau-préfixe>');
  }
  const result = await restoreObjects(path.resolve(source), { targetPrefix });
  console.log('Restauration Storage vérifiée : ' + result.restored + ' transféré(s), ' + result.skipped + ' déjà conforme(s), ' + result.object_count + ' objet(s).');
  console.log('Préfixe de destination : ' + result.target_prefix);
})().catch(error => {
  console.error('Restauration Supabase Storage échouée : ' + error.message);
  process.exitCode = 1;
});
