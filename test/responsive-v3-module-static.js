'use strict';
// Phase 2 : responsive-v3.js est un MODULE ES, et il fait toujours son travail.
//
// Deux choses à prouver, et une seule ne suffit pas :
//  1) le fichier est bien un module (export explicite, aucune globale créée) et il est chargé
//     comme tel par index.html — sinon les `export` casseraient le script ;
//  2) le comportement d'origine est intact : un tableau non protégé est enveloppé dans un
//     conteneur à défilement, un tableau déjà protégé ne l'est pas deux fois, et les
//     conteneurs exclus (.tw, .wa-app, #app-header) sont laissés tranquilles.
//
// Le point 2 s'exécute dans un vrai DOM (jsdom), pas sur une lecture de texte : c'est le seul
// moyen de voir que la conversion n'a pas changé ce que fait le fichier.
//
// Usage : node test/responsive-v3-module-static.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM } = require('jsdom');

const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'public', 'responsive-v3.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');

let n = 0;
const check = (label, fn) => { fn(); n++; console.log('✔ ' + label); };

check('le fichier est un module ES (export nommé, pas d\'IIFE auto-installée)', () => {
  assert.match(src, /^export function installTableWrap/m, 'installTableWrap doit être exporté');
  assert.doesNotMatch(src, /^\s*\(function\s*\(/m, 'plus d\'IIFE englobante');
});

check('aucune globale n\'est créée par le module', () => {
  assert.doesNotMatch(src, /window\.__rwd|window\.responsiveV3|globalThis\./, 'le module ne doit rien poser sur window');
});

check('index.html le charge en type="module"', () => {
  const tag = [...html.matchAll(/<script\b[^>]*\bsrc="\/responsive-v3\.js[^"]*"[^>]*><\/script>/g)].map(m => m[0]);
  assert.strictEqual(tag.length, 1, 'exactement une balise pour responsive-v3.js');
  assert.match(tag[0], /type="module"/, 'la balise doit porter type="module"');
});

check('il n\'est plus concaténé dans bundle-app.js (un module ne peut pas l\'être)', () => {
  const bundle = fs.readFileSync(path.join(root, 'public', 'bundle-app.js'), 'utf8');
  assert.ok(!bundle.includes('/* ==== /responsive-v3.js ==== */'), 'responsive-v3.js ne doit plus être dans le bundle');
  const { BUNDLES, MODULES } = require('../scripts/build-bundle');
  assert.ok(!BUNDLES.flatMap(([, files]) => files).includes('/responsive-v3.js'), 'absent des BUNDLES');
  assert.ok(MODULES.includes('/responsive-v3.js'), 'présent dans MODULES');
});

// --- Comportement, dans un vrai DOM -------------------------------------------------------
// jsdom reste en readyState « loading » tant que la page n'a pas fini de charger : le module
// attend alors DOMContentLoaded et ne scanne pas tout de suite. On appelle donc scan()
// explicitement, ce qui est exactement ce que fait le module une fois la page prête.
function run(dom) {
  const { window } = dom;
  // Le module est chargé par le navigateur ; ici on l'évalue dans le contexte de la page.
  const factory = new window.Function('document', 'MutationObserver', 'requestAnimationFrame',
    src.replace(/^export function installTableWrap/m, 'function installTableWrap')
       .replace(/^if \(typeof document[\s\S]*$/m, 'return installTableWrap;'));
  const install = factory(window.document, window.MutationObserver, window.requestAnimationFrame);
  return doc => { const api = install(doc); api.scan(); return api; };
}

check('un tableau non protégé est enveloppé dans .tw-auto', () => {
  const dom = new JSDOM('<!doctype html><body><div id="pg"><table><tr><td>1</td></tr></table></div></body>');
  const install = run(dom);
  install(dom.window.document);
  const t = dom.window.document.querySelector('table');
  assert.strictEqual(t.parentElement.className, 'tw-auto', 'le parent doit être .tw-auto');
  assert.strictEqual(t.dataset.rwd, '1', 'le tableau doit être marqué');
});

check('un tableau déjà protégé n\'est pas enveloppé deux fois', () => {
  const dom = new JSDOM('<!doctype html><body><div id="pg"><div class="tw"><table><tr><td>1</td></tr></table></div></div></body>');
  const install = run(dom);
  install(dom.window.document);
  const t = dom.window.document.querySelector('table');
  assert.strictEqual(t.parentElement.className, 'tw', 'le conteneur .tw existant est conservé');
  assert.strictEqual(dom.window.document.querySelectorAll('.tw-auto').length, 0, 'aucun .tw-auto ajouté');
});

check('les tableaux de #app-header et .wa-app sont laissés tranquilles', () => {
  const dom = new JSDOM('<!doctype html><body><header id="app-header"><table><tr><td>a</td></tr></table></header>' +
    '<div class="wa-app"><table><tr><td>b</td></tr></table></div></body>');
  const install = run(dom);
  install(dom.window.document);
  assert.strictEqual(dom.window.document.querySelectorAll('.tw-auto').length, 0, 'aucun enveloppement');
});

check('installTableWrap() renvoie scan et stop (nouvelle capacité du module)', () => {
  const dom = new JSDOM('<!doctype html><body><div id="pg"></div></body>');
  const install = run(dom);
  const api = install(dom.window.document);
  assert.strictEqual(typeof api.scan, 'function');
  assert.strictEqual(typeof api.stop, 'function');
  api.stop();
});

console.log('\n' + n + '/' + n + ' contrôles réussis.');
