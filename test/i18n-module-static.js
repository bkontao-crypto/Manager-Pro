'use strict';
// Phase 3 : i18n.js est un MODULE ES, et la traduction fonctionne toujours.
//
// Ce que ce test prouve, et qu'une simple lecture de texte ne prouverait pas :
//  1) le fichier est un module (export explicite, plus d'IIFE) et il est chargé comme tel
//     par index.html — sinon les `export` casseraient le script ;
//  2) les dictionnaires FR et EN ont EXACTEMENT les mêmes clés (une clé ajoutée d'un seul
//     côté est une régression silencieuse : l'écran anglais retomberait sur le français) ;
//  3) le repli fonctionne : clé absente de la langue courante → français → clé brute ;
//  4) l'interpolation `{{nom}}` remplace bien les valeurs ;
//  5) setLang() émet `langchange` — c'est le seul couplage avec app.js, et c'est ce qui
//     répare le bug d'origine (setLang testait `global.cur`, toujours undefined).
//
// Le module est évalué dans un vrai DOM (jsdom) : on vérifie le comportement, pas le source.
//
// Usage : node test/i18n-module-static.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM } = require('jsdom');

const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'public', 'i18n.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');

let n = 0;
const check = (label, fn) => { fn(); n++; console.log('✔ ' + label); };

// --- 1. C'est un module ---------------------------------------------------------------
check('le fichier est un module ES (exports nommés, pas d\'IIFE auto-installée)', () => {
  assert.match(src, /^export const DICT/m, 'DICT doit être exporté');
  assert.match(src, /^export function t\(/m, 't doit être exporté');
  assert.match(src, /^export function setLang\(/m, 'setLang doit être exporté');
  assert.match(src, /^export function getLang\(/m, 'getLang doit être exporté');
  assert.doesNotMatch(src, /^\s*\(function\s*\(/m, 'plus d\'IIFE englobante');
});

check('index.html le charge en type="module", une seule fois', () => {
  const tags = [...html.matchAll(/<script\b[^>]*\bsrc="\/i18n\.js[^"]*"[^>]*><\/script>/g)].map(m => m[0]);
  assert.strictEqual(tags.length, 1, 'exactement une balise pour i18n.js');
  assert.match(tags[0], /type="module"/, 'la balise doit porter type="module"');
});

check('il est déclaré dans MODULES et absent des bundles classiques', () => {
  const { BUNDLES, MODULES, STANDALONE } = require('../scripts/build-bundle');
  assert.ok(MODULES.includes('/i18n.js'), 'présent dans MODULES');
  assert.ok(!STANDALONE.includes('/i18n.js'), 'retiré des scripts autonomes classiques');
  assert.ok(!BUNDLES.flatMap(([, files]) => files).includes('/i18n.js'), 'absent des BUNDLES');
});

// --- Évaluation du module dans un DOM réel --------------------------------------------
// On retire les `export` pour pouvoir l'évaluer comme un script, et on renvoie l'API.
function load(opts = {}) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://x.test/' });
  const { window } = dom;
  if (opts.lang) window.localStorage.setItem('smp-lang', opts.lang);
  // jsdom annonce « en-US » par défaut : sans ce réglage, tous les tests « par défaut »
  // tourneraient en anglais. On force fr-FR sauf quand le test veut justement l'anglais.
  const navLang = opts.navigatorLang || (opts.lang ? null : 'fr-FR');
  if (navLang) Object.defineProperty(window.navigator, 'language', { value: navLang, configurable: true });
  const body = src
    .replace(/^export (const|function) /gm, '$1 ')
    + '\n;return { DICT, t, setLang, getLang, available, locale };';
  const factory = new window.Function('window', 'document', 'localStorage', 'navigator', 'CustomEvent', body);
  const api = factory(window, window.document, window.localStorage, window.navigator, window.CustomEvent);
  return { dom, window, api };
}

// --- 2. Parité des clés ---------------------------------------------------------------
check('les dictionnaires FR et EN ont exactement les mêmes clés', () => {
  const { api } = load();
  const fr = Object.keys(api.DICT.fr).sort();
  const en = Object.keys(api.DICT.en).sort();
  const missingEn = fr.filter(k => !(k in api.DICT.en));
  const missingFr = en.filter(k => !(k in api.DICT.fr));
  assert.deepStrictEqual(missingEn, [], 'clés FR absentes de EN : ' + missingEn.join(', '));
  assert.deepStrictEqual(missingFr, [], 'clés EN absentes de FR : ' + missingFr.join(', '));
  assert.ok(fr.length >= 72, 'au moins les 72 clés d\'origine (' + fr.length + ')');
});

check('aucune valeur vide dans les deux langues', () => {
  const { api } = load();
  for (const l of ['fr', 'en']) {
    for (const [k, v] of Object.entries(api.DICT[l])) {
      assert.ok(typeof v === 'string' && v.trim().length, l + '.' + k + ' est vide');
    }
  }
});

// --- 3. Repli -------------------------------------------------------------------------
check('une clé absente de la langue courante retombe sur le français', () => {
  const { api } = load({ lang: 'en' });
  // On ajoute une clé uniquement en français, puis on la demande en anglais.
  api.DICT.fr.__test_only_fr = 'Seulement en français';
  assert.strictEqual(api.t('__test_only_fr'), 'Seulement en français');
  delete api.DICT.fr.__test_only_fr;
});

check('une clé inconnue des deux langues renvoie la clé elle-même', () => {
  const { api } = load();
  assert.strictEqual(api.t('__cle_qui_n_existe_pas'), '__cle_qui_n_existe_pas');
});

check('la langue enregistrée est respectée au chargement', () => {
  const { api } = load({ lang: 'en' });
  assert.strictEqual(api.getLang(), 'en');
  assert.strictEqual(api.t('dashboard'), 'Dashboard');
});

check('la langue du navigateur sert de défaut quand rien n\'est enregistré', () => {
  const { api } = load({ navigatorLang: 'en-US' });
  assert.strictEqual(api.getLang(), 'en');
});

// --- 4. Interpolation -----------------------------------------------------------------
check('l\'interpolation {{nom}} remplace les valeurs', () => {
  const { api } = load();
  api.DICT.fr.__greet = 'Bonjour {{name}}, vous avez {{n}} alertes';
  assert.strictEqual(api.t('__greet', { name: 'Awa', n: 3 }), 'Bonjour Awa, vous avez 3 alertes');
  delete api.DICT.fr.__greet;
});

check('une variable absente du texte ne casse rien', () => {
  const { api } = load({ lang: 'fr' });
  assert.strictEqual(api.t('dashboard', { unused: 'x' }), 'Tableau de bord');
});

// --- 5. setLang émet langchange -------------------------------------------------------
check('setLang() émet langchange (le re-rendu ne dépend plus de global.cur)', () => {
  const { window, api } = load();
  const seen = [];
  window.addEventListener('langchange', e => seen.push(e.detail && e.detail.lang));
  api.setLang('en');
  assert.deepStrictEqual(seen, ['en'], 'un événement langchange avec detail.lang = "en"');
  assert.strictEqual(api.getLang(), 'en');
  assert.strictEqual(window.localStorage.getItem('smp-lang'), 'en', 'la langue est persistée');
  assert.strictEqual(window.document.documentElement.lang, 'en', 'le document est marqué en');
});

check('setLang() ignore une langue inconnue', () => {
  const { window, api } = load();
  const seen = [];
  window.addEventListener('langchange', e => seen.push(e.detail && e.detail.lang));
  api.setLang('de');
  assert.strictEqual(api.getLang(), 'fr', 'la langue reste fr');
  assert.deepStrictEqual(seen, [], 'aucun événement émis');
});

check('le module ne lit plus global.cur (bug d\'origine corrigé)', () => {
  assert.doesNotMatch(src, /global\.cur/, 'plus de référence à global.cur');
  assert.doesNotMatch(src, /global\.go/, 'plus de référence à global.go');
});

// --- 6. Pont pour les scripts classiques ----------------------------------------------
check('le pont window.I18N / window.t est posé pour les scripts classiques', () => {
  const { window, api } = load({ lang: 'fr' });
  assert.strictEqual(typeof window.t, 'function', 'window.t');
  assert.strictEqual(typeof window.I18N, 'object', 'window.I18N');
  assert.strictEqual(window.I18N.t, api.t, 'window.I18N.t est la même fonction');
  assert.strictEqual(window.t('dashboard'), 'Tableau de bord');
});

check('locale() suit la langue (Intl)', () => {
  const { api } = load({ lang: 'fr' });
  assert.strictEqual(api.locale(), 'fr-FR');
  api.setLang('en');
  assert.strictEqual(api.locale(), 'en-GB');
});

// --- 7. Câblage de l'interface --------------------------------------------------------
check('app.js re-rend la vue au langchange et n\'appelle t() qu\'après le module', () => {
  const app = fs.readFileSync(path.join(root, 'public', 'app.js'), 'utf8');
  assert.match(app, /addEventListener\('langchange'/, 'app.js écoute langchange');
  assert.match(app, /typeof window\.t !== 'function'/, 'navLabel se protège tant que le module n\'est pas chargé');
  assert.match(app, /const navLabel = k =>/, 'navLabel existe');
});

check('les libellés de navigation traduits gardent le texte français d\'origine', () => {
  const { api } = load({ lang: 'fr' });
  // Le repli doit être identique au libellé codé en dur dans V : aucun écran ne change en FR.
  const expected = {
    nav_dashboard: 'Tableau de bord', nav_shifts: 'Quarts de service', nav_sales: 'Ventes',
    nav_stock: 'Produits et stock', nav_pumps: 'Pompes et compteurs', nav_customers: 'Clients',
    nav_suppliers: 'Fournisseurs et achats', nav_purchases: 'Achats',
    nav_sellers: 'Vendeurs & commissions', nav_stations: 'Mes stations',
    nav_employees: 'Employés', nav_cash: 'Caisse et dépenses', nav_alerts: 'Alertes',
    nav_audit: "Journal d'audit", nav_users: 'Utilisateurs'
  };
  for (const [k, v] of Object.entries(expected)) {
    assert.strictEqual(api.DICT.fr[k], v, 'fr.' + k);
    assert.ok(api.DICT.en[k] && api.DICT.en[k] !== v, 'en.' + k + ' doit être traduit');
  }
});

console.log('\n' + n + '/' + n + ' contrôles réussis.');
