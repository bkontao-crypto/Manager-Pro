// Chaque sous-onglet du menu a une icône dédiée, et deux onglets n'ont jamais la même.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const read = f => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');

let icons;
new Function('NAV_ICONS', 'window', read('ext-nav-icons.js'))(icons = {}, {});
const keys = [...read('ext-shell.js').matchAll(/keys: \[([^\]]*)\]/g)]
  .flatMap(m => [...m[1].matchAll(/'(\w+)'/g)].map(x => x[1]));
assert(keys.length > 80, 'arbre du menu non lu');
const missing = [...new Set(keys)].filter(k => !icons[k]);
assert.deepStrictEqual(missing, [], 'onglets sans icône : ' + missing.join(', '));
const values = Object.values(icons);
const dup = values.filter((v, i) => values.indexOf(v) !== i);
assert.deepStrictEqual(dup, [], 'icônes en double : ' + dup.join(' '));
console.log('OK icônes du menu : ' + values.length + ' onglets');
