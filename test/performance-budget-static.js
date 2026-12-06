'use strict';
// P-05 (phase 1) : budget de performance bloquant, exécutable sans navigateur.
//
// Pourquoi sans Lighthouse : le projet n'a pas de Playwright en dépendance (les tests qui en
// ont besoin sont déjà optionnels) et la CI ne doit pas dépendre d'un navigateur pour un
// contrôle qui porte sur des faits mesurables ici — nombre de requêtes, poids transféré,
// présence des garde-fous de cache. Ces trois chiffres sont ceux que la feuille de route
// (docs/MESURE_PERFORMANCE_2026-11-21.md) désigne comme les leviers réels en 4G.
//
// Le budget est un PLAFOND : il échoue si on régresse, il ne récompense pas une amélioration.
// Usage : node test/performance-budget-static.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const assert = require('assert');

const root = path.join(__dirname, '..');
const pub = path.join(root, 'public');
const html = fs.readFileSync(path.join(pub, 'index.html'), 'utf8');

// Budgets (phase 1). Valeurs mesurées après P-01..P-03b, avec une marge volontairement faible :
// une régression de plus de ~10 % doit casser la CI, pas passer inaperçue.
const BUDGET = {
  requests: 20,        // cible de la feuille de route : < 20 requêtes au chargement
  gz_kb: 750,          // cible : < 500 Ko à terme ; plafond actuel mesuré 682 Ko
  script_tags: 15,     // balises <script> dans index.html
  css_tags: 2          // balises <link rel=stylesheet> dans index.html
};

let n = 0;
const check = (label, fn) => { fn(); n++; console.log('✔ ' + label); };

const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(m => m[1]);
const links = [...html.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"/g)].map(m => m[1]);

function weight(list) {
  let gz = 0;
  for (const u of list) {
    if (!u.startsWith('/') || u.startsWith('//') || u.startsWith('/api/')) continue;
    const f = path.join(pub, u.split('?')[0].replace(/^\//, ''));
    if (!fs.existsSync(f)) continue;
    gz += zlib.gzipSync(fs.readFileSync(f), { level: 9 }).length;
  }
  return Math.round(gz / 1024);
}

const requests = scripts.length + links.length;
const gzKb = weight(scripts) + weight(links);

check('requêtes au chargement sous le budget (' + requests + ' ≤ ' + BUDGET.requests + ')', () => {
  assert.ok(requests <= BUDGET.requests, requests + ' requêtes > budget ' + BUDGET.requests);
});
check('poids gzip sous le budget (' + gzKb + ' Ko ≤ ' + BUDGET.gz_kb + ' Ko)', () => {
  assert.ok(gzKb <= BUDGET.gz_kb, gzKb + ' Ko > budget ' + BUDGET.gz_kb + ' Ko');
});
check('balises <script> sous le budget (' + scripts.length + ' ≤ ' + BUDGET.script_tags + ')', () => {
  assert.ok(scripts.length <= BUDGET.script_tags, scripts.length + ' balises script');
});
check('balises <link rel=stylesheet> sous le budget (' + links.length + ' ≤ ' + BUDGET.css_tags + ')', () => {
  assert.ok(links.length <= BUDGET.css_tags, links.length + ' balises link');
});
check('chaque ressource locale citée existe (aucune 404 au chargement)', () => {
  const missing = [...scripts, ...links]
    .filter(u => u.startsWith('/') && !u.startsWith('//') && !u.startsWith('/api/'))
    .filter(u => !fs.existsSync(path.join(pub, u.split('?')[0].replace(/^\//, ''))));
  assert.deepStrictEqual(missing, [], 'absents : ' + missing.join(', '));
});
check('les URL versionnées portent une empreinte de contenu (P-02), pas un numéro manuel', () => {
  const manual = [...scripts, ...links].filter(u => /[?&]v=\d+$/.test(u));
  assert.deepStrictEqual(manual, [], 'versions manuelles restantes : ' + manual.join(', '));
});
check('le serveur applique un cache long aux URL versionnées (P-02)', () => {
  const gz = fs.readFileSync(path.join(root, 'src', 'static_gzip.js'), 'utf8');
  assert.match(gz, /max-age=31536000, immutable/);
  assert.match(gz, /VERSIONED/);
});
check('l\'emplacement du bandeau réserve sa hauteur (P-01, CLS)', () => {
  const css = fs.readFileSync(path.join(pub, 'ext-banner.css'), 'utf8');
  assert.match(css, /#hero-slot\s*\{[^}]*min-height/);
});
check('les bundles sont à jour (sinon : npm run build)', () => {
  const { build } = require('../scripts/build-bundle');
  const built = build();
  for (const [name, body] of Object.entries(built)) {
    const f = path.join(pub, 'bundle-' + name + (name.endsWith('.css') ? '' : '.js'));
    assert.ok(fs.existsSync(f), 'bundle absent : ' + f);
    assert.strictEqual(fs.readFileSync(f, 'utf8'), body, 'bundle périmé : ' + f);
  }
});

console.log('\n' + n + '/' + n + ' contrôles de budget réussis (' + requests + ' requêtes, ' + gzKb + ' Ko gzip).');
