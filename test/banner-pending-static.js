'use strict';
// Bandeau : l'ancien en-tête ne doit pas s'afficher avant la décision du bandeau (contrôle statique).
const fs = require('fs'), path = require('path'), assert = require('assert');
// P-03 : vue dépliée de index.html (les bundles sont remplacés par leurs fichiers).
const idxHtml = require('./lib/index-html');
const read = f => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');
const b = read('ext-banner.js'), css = read('ext-skin-pro.css'), bcss = read('ext-banner.css');
let n = 0; const check = (l, fn) => { fn(); n++; console.log('✔ ' + l); };
check('le marqueur data-hero-pending est posé dès le chargement', () => {
  assert(b.includes("d.dataset.heroPending = '1';"));
});
check('chaque décision (bandeau affiché ou non) retire le marqueur : 6 points', () => {
  assert.strictEqual(b.split('decided();').length - 1, 6);
  assert(b.includes("function decided() {") && b.includes("delete d.dataset.heroPending"));
  assert(b.includes("getElementById('hero-slot')") && b.includes("mountHero(host, hd, h)"));
});
check("l'ancien en-tête est masqué tant que le marqueur est présent", () => {
  assert(bcss.includes('html[data-hero-pending] #app-header { display: none;'));
  assert(!css.includes('html[data-hero-pending] #app-header'), 'la règle ne doit pas rester dans le thème Pro (test skin-pro-static)');
});
check("pas de repli temporisé : l'en-tête reste masqué tant que le bandeau n'est pas posé", () => {
  assert(!css.includes('heroPendingReveal'));
});
check('feuilles et scripts chargés (versions par empreinte de contenu, P-02)', () => {
  const html = idxHtml();
  assert(html.includes('/ext-skin-pro.css') && html.includes('/ext-banner.js'));
});
console.log(`\n${n}/5 contrôles réussis.`);
