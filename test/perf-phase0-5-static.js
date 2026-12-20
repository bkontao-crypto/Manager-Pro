'use strict';
// Phases 0 et 5 de l'audit de performance : instrumentation et préférences groupées (contrôles statiques).
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let n = 0; const check = (label, fn) => { fn(); n++; console.log('✔ ' + label); };
const metrics = rd('src/metrics.js'), server = rd('src/server.js'), core = rd('src/core.js'), auth = rd('src/auth.js'), app = rd('public/app.js');
const bundleCore = rd('public/bundle-core.js'), bundleApp = rd('public/bundle-app.js');

check('le pool est instrumenté (compteur SQL) et peut être désactivé (PERF_METRICS=0)', () => {
  assert.ok(/require\('\.\/metrics'\)\.instrumentPool\(pool\)/.test(core));
  assert.ok(/PERF_METRICS !== '0'/.test(metrics));
});
check('en-têtes X-Response-Time et Server-Timing posés avant l\'envoi des en-têtes', () => {
  assert.ok(/X-Response-Time/.test(metrics) && /Server-Timing/.test(metrics) && /res\.headersSent/.test(metrics));
});
check('le middleware est monté sur /api APRÈS la lecture du corps (contexte de comptage)', () => {
  const i = server.indexOf('phoneMiddleware'), j = server.indexOf("app.use('/api', metrics.middleware)");
  assert.ok(i > 0 && j > i);
});
check('la route Web Vitals est publique, sans base de données et ne journalise ni URL ni identité', () => {
  assert.ok(/app\.post\('\/api\/metrics\/vitals'/.test(server));
  const h = metrics.slice(metrics.indexOf('function vitalsHandler'));
  assert.ok(!/pool\.|req\.user|req\.originalUrl|req\.headers/.test(h));
});
check('le journal des requêtes lentes ne contient pas les paramètres de requête', () => {
  assert.ok(/split\('\?'\)\[0\]/.test(metrics));
});
check('GET /me/preferences : une requête, isolée par user_id, formes identiques aux routes unitaires', () => {
  const s = auth.slice(auth.indexOf("priv.get('/me/preferences', "), auth.indexOf("priv.get('/me/preferences/theme'"));
  assert.ok(/user_id=\$1 AND key IN \('theme','nav_colors','motion'\)/.test(s) && /\[req\.user\.id\]/.test(s));
  assert.ok(/allowed/.test(s) && /nav_colors/.test(s) && /motion/.test(s));
});
check('les trois routes unitaires existent toujours (compatibilité)', () => {
  for (const k of ['theme', 'nav-colors', 'motion']) assert.ok(auth.includes("priv.get('/me/preferences/" + k + "'") && auth.includes("priv.put('/me/preferences/" + k + "'"));
});
check('le démarrage client charge les préférences en un seul appel', () => {
  assert.ok(/api\('GET', '\/me\/preferences'\)/.test(app));
  assert.ok(!/prefetchBoot\(\[[^\]]*\/me\/preferences\/theme/.test(app));
});
check('le plafond par utilisateur exempte aussi la route groupée', () => {
  assert.ok(server.includes('/^\\/me\\/preferences(\\/|$)/'));
});
check('les bundles régénérés contiennent le module Web Vitals et le préchargement groupé', () => {
  assert.ok(bundleApp.includes('/api/metrics/vitals'));
  assert.ok(bundleCore.includes('/me/preferences'));
});
console.log('\n' + n + '/' + n + ' contrôles réussis.');
