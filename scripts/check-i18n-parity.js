#!/usr/bin/env node
/* Vérifie que chaque clé i18n existe en FR et en EN.
 * Usage : node scripts/check-i18n-parity.js
 */
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'public', 'i18n.js');
const src = fs.readFileSync(file, 'utf8');

const m = src.match(/fr:\s*\{([\s\S]*?)\n  \},\s*\n  en:\s*\{([\s\S]*?)\n  \}/);
if (!m) {
  console.error('Impossible de localiser les blocs fr/en dans public/i18n.js');
  process.exit(1);
}

const keysOf = (block) =>
  [...block.matchAll(/^\s{4}([A-Za-z0-9_]+)\s*:/gm)].map((x) => x[1]);

const fr = keysOf(m[1]);
const en = keysOf(m[2]);
const setFr = new Set(fr);
const setEn = new Set(en);

const onlyFr = fr.filter((k) => !setEn.has(k));
const onlyEn = en.filter((k) => !setFr.has(k));

console.log('Clés FR : ' + fr.length);
console.log('Clés EN : ' + en.length);
console.log('Présentes seulement en FR : ' + onlyFr.length);
if (onlyFr.length) console.log('  ' + onlyFr.join(', '));
console.log('Présentes seulement en EN : ' + onlyEn.length);
if (onlyEn.length) console.log('  ' + onlyEn.join(', '));

if (onlyFr.length || onlyEn.length) {
  console.error('\nECHEC : parité FR/EN incomplète.');
  process.exit(1);
}
console.log('\nOK : parité FR/EN complète.');
