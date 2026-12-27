'use strict';
// Vérification de migration en environnement isolé uniquement. Aucun SQL n'est appliqué par ce fichier.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const migrationDir = path.join(__dirname, '..', 'migrations');
const names = fs.readdirSync(migrationDir).filter(n => /^\d{3}_.+\.sql$/.test(n)).sort();
const max = Math.max(0, ...names.map(n => Number(n.slice(0, 3))));
assert.ok(names.length, 'Aucune migration existante trouvée');
console.log('Dernier numéro présent dans ce checkout : ' + max);
console.log('Aucun numéro réservé : les suivis 093 / 103 / 135 doivent être réconciliés avant création du SQL.');
assert.ok(!fs.existsSync(path.join(migrationDir, '136_supabase_storage.sql')),
  'Ne pas créer une migration avant réconciliation du registre et des branches.');
