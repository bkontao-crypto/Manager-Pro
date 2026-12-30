#!/usr/bin/env node
// P-03 (phase 1) : regroupe les scripts de l'interface en bundles ORDONNÉS.
//
// Pourquoi : public/index.html chargeait 111 fichiers <script>. Chaque fichier coûte un
// aller-retour réseau ; en 4G simulée, c'est ce qui domine le temps de chargement
// (docs/MESURE_PERFORMANCE_2026-11-21.md : 123 requêtes, 3 906 ms).
//
// Comment, sans casser l'ordre de chargement (c'est ce qui avait fait échouer le premier
// chantier de regroupement) :
//  - l'ordre est DÉCLARÉ ici, une fois, dans BUNDLES ; il reprend exactement l'ordre de
//    index.html. Le script refuse de tourner si un fichier de index.html n'est dans aucun
//    groupe, ou si un groupe cite un fichier absent : aucun script ne peut être oublié ;
//  - les fichiers sont concaténés tels quels, séparés par « ;\n » (un fichier qui se termine
//    sans point-virgule ne peut pas fusionner avec le suivant) ;
//  - les fichiers SOURCES restent en place : les tests statiques les lisent, et un correctif
//    se fait toujours dans le fichier d'origine, jamais dans le bundle généré ;
//  - les fichiers sensibles à l'ordre ou au moment d'exécution (amorçage, délégation
//    d'événements, i18n, chargement différé) restent chargés individuellement.
//
// Usage : node scripts/build-bundle.js          (écrit les bundles + réécrit index.html)
//         node scripts/build-bundle.js --check  (échoue si les bundles ne sont pas à jour)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const pub = path.resolve(__dirname, '..', 'public');
const htmlPath = path.join(pub, 'index.html');

// Fichiers chargés individuellement : leur position dans le document compte (amorçage avant
// le rendu, délégation posée avant les handlers, i18n avant les vues, defer volontaire).
// Les modules ES ne figurent PAS ici : ils sont déclarés dans MODULES ci-dessous, qui est
// la seule source de vérité pour eux (verify() couvre les deux listes).
const STANDALONE = [
  '/boot-1.js', '/boot-2.js', '/ext-time24.js', '/native-bridge.js', '/boot-3.js'
];

// Modules ES chargés en type="module" (différés). Déclarés ici pour que rewriteHtml sache
// lesquels doivent apparaître dans index.html et que verify() les couvre.
const MODULES = ['/table-fit.js', '/responsive-v3.js', '/i18n.js', '/i18n-auto.js'];

// Groupes, dans l'ordre de chargement. Chaque entrée : [nom du bundle, fichiers dans l'ordre].
const BUNDLES = [
  // Le noyau : les trois fichiers en mode strict (app.js, ext-core.js, ext-fin.js).
  ['core', ['/app.js', '/ext-core.js', '/ext-fin.js']],
  // Le reste de l'interface, dans l'ordre exact de index.html.
  ['app', [
    '/droits-labels.js', '/ext-hr-v2.js', '/ext-sectioned-form.js', '/ext-contracts.js', '/ext-roles.js',
    '/ext-ops.js', '/ext-p3.js', '/ext-finance-p4.js', '/ext-p5.js',
    '/ext-p6.js', '/ext-p7.js', '/ext-p8.js', '/ext-p9.js', '/ext-p10.js',
    '/ext-p11.js', '/ext-p12.js', '/ext-premium.js', '/ext-improvements.js',
    '/ext-ux-v2.js', '/ext-brand-admin.js', '/ext-platform.js', '/ext-sa-dash.js',
    '/ext-platform-insights.js', '/ext-sa-rules.js', '/ext-manager-extras.js',
    '/ext-manager-screens.js', '/ext-archive.js', '/ext-period-range.js',
    '/ext-detail-pages.js', '/ext-client-usage.js', '/ext-profile-stats.js',
    '/ext-product-profile.js', '/ext-product-catalog.js', '/ext-categories.js', '/ext-parties.js',
    '/ext-branded-pdf.js', '/ext-report-tools.js', '/ext-shifts-sales-pdf.js',
    '/ext-treasury.js', '/ext-money-match.js', '/ext-market.js',
    '/ext-gaps.js', '/ext-skin-pro.js', '/ext-banner.js',
    '/ext-license-ticker.js', '/ext-accounting.js', '/ext-import.js',
    '/ext-multistation.js', '/ext-multistation-views.js', '/ext-profit.js',
    '/ext-map.js', '/ext-messaging.js', '/ext-modern-pack.js',
    '/ext-avenir.js', '/ext-billing.js', '/ext-purchase-order.js', '/ext-achats.js',
    '/ext-magasins.js', '/ext-vendeurs.js', '/ext-purchase-orders.js',
    '/ext-sale-shift.js', '/ext-stock-reports.js', '/ext-alert-config.js',
    '/ext-tanks.js', '/ext-fleet.js', '/ext-notif-rules.js', '/ext-fiscal.js',
    '/ext-fiscal-wizard.js', '/ext-fiscal-admin.js', '/ext-proposals.js', '/ext-shell.js',
    '/ext-nav-colors.js', '/ext-aggregates.js',
    '/ext-dash-range.js', '/ext-design.js', '/ext-direction.js',
    '/ext-pilotage-pdf.js', '/ext-export-all.js', '/ext-form-drafts.js',
    '/home-core.js', '/ext-home.js', '/home-editor.js', '/ext-teamroles.js',
    '/ext-my-profile.js', '/ext-myday.js', '/ext-push.js', '/ext-confort.js',
    '/ext-help.js', '/ext-sidebar-pub.js', '/ext-about.js', '/ext-aide-demo.js',
    '/ext-calc.js', '/ext-offline-sales.js', '/ext-offline-close.js', '/qr-decoder.js',
    '/ext-qr-scan.js', '/ext-quart-view.js', '/ext-pompiste-home.js', '/ext-pointage.js', '/ext-close-wizard.js',
    '/ext-debt-due.js', '/ext-nav-icons.js', '/ext-back.js', '/ext-deeplink.js', '/ext-mobile-saisie.js',
    '/pwa.js', '/ext-vitals.js'
  ]]
];

// Feuilles de style : concaténées dans l'ordre exact de index.html (la cascade CSS en dépend).
// Vérifié : aucune feuille ne contient d'@import, de @layer ni d'url() relatif — l'ordre de
// concaténation reproduit donc à l'identique ce que le navigateur appliquait fichier par fichier.
const CSS_BUNDLE = 'ui';
const CSS_FILES = [
  '/app.css', '/ext-shell.css', '/ext-about.css', '/design-v2.css', '/performance-motion.css',
  '/responsive-v3.css', '/ext-polish.css', '/ext-calc.css', '/ext-quart-view.css', '/ext-close-wizard.css',
  '/ext-sa-dash.css', '/ext-product-profile.css', '/ext-my-profile.css',
  '/ext-product-catalog.css', '/ext-parties.css', '/ext-treasury.css', '/ext-accounting.css',
  '/home-editor.css', '/responsive-phone.css', '/ext-banner.css', '/ext-license-ticker.css',
  '/ext-skin-pro.css', '/ext-tabs-motion.css', '/ext-profiles.css'
];

const fileOf = url => path.join(pub, url.split('?')[0].replace(/^\//, ''));
// Les URL de index.html portent une empreinte (?v=hash, P-02) : la déclaration, elle, ne cite
// que le chemin. On compare donc toujours sur le chemin seul.
const pathOf = url => url.split('?')[0];

// Liste ordonnée des scripts locaux de index.html (hors API et URL externes).
function scriptsOf(html) {
  return [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)]
    .map(m => m[1])
    .filter(u => u.startsWith('/') && !u.startsWith('//') && !u.startsWith('/api/'));
}

// Vérifie que la déclaration couvre exactement les scripts de index.html : ni oubli, ni doublon.
function verify(html) {
  const declared = [...STANDALONE, ...MODULES, ...BUNDLES.flatMap(([, files]) => files)].map(pathOf);
  const all = scriptsOf(html).map(pathOf);
  // index.html peut être dans deux états : avant regroupement (chaque fichier cité) ou après
  // (le bundle cité à la place de ses fichiers). Les deux sont valides ; on vérifie que la
  // déclaration couvre exactement l'un ou l'autre.
  const bundled = new Set(all.filter(u => /^\/bundle-/.test(u)).map(u => u.replace(/^\/bundle-|\.js$/g, '')));
  const inHtml = all.filter(u => !/^\/bundle-/.test(u));
  const covered = new Set(inHtml);
  for (const [name, files] of BUNDLES) if (bundled.has(name)) for (const u of files) covered.add(pathOf(u));
  const problems = [];
  const seen = new Set();
  for (const u of declared) {
    if (seen.has(u)) problems.push('déclaré deux fois : ' + u);
    seen.add(u);
    if (!fs.existsSync(fileOf(u))) problems.push('fichier absent : ' + u);
  }
  for (const u of inHtml) if (!seen.has(u)) problems.push('non déclaré (serait perdu) : ' + u);
  // Phase 2 : un module ES peut manquer dans index.html — rewriteHtml l'y ajoute. On ne
  // l'exige donc pas ici, mais on vérifie qu'il existe bien sur le disque (boucle ci-dessus).
  for (const u of declared) if (!covered.has(u) && !MODULES.includes(u)) problems.push('déclaré mais absent de index.html : ' + u);
  // Feuilles de style : même exigence de couverture exacte.
  const cssInHtml = [...html.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="(\/[^"]+)"/g)].map(m => pathOf(m[1])).filter(u => !u.startsWith('/api/'));
  const cssBundled = cssInHtml.includes('/bundle-' + CSS_BUNDLE + '.css');
  if (cssBundled) {
    for (const u of cssInHtml) if (u !== '/bundle-' + CSS_BUNDLE + '.css') problems.push('feuille non regroupée : ' + u);
    for (const u of CSS_FILES) if (!fs.existsSync(fileOf(u))) problems.push('feuille absente : ' + u);
  } else {
    const set = new Set(cssInHtml);
    for (const u of CSS_FILES) if (!set.has(u)) problems.push('feuille déclarée mais absente de index.html : ' + u);
    for (const u of cssInHtml) if (!CSS_FILES.includes(u)) problems.push('feuille non déclarée (serait perdue) : ' + u);
  }
  return problems;
}

// Audit performance (phase 4) : minification des bundles (esbuild, sans renommage des
// identifiants de haut niveau — les scripts partagent des globals entre eux).
// Repli sans minification si esbuild est absent (le build reste possible).
let esbuild = null;
try { esbuild = require('esbuild'); } catch (_) { esbuild = null; }
function minify(code, loader) {
  if (!esbuild) return code;
  try {
    return esbuild.transformSync(code, { loader, minifyWhitespace: true, minifySyntax: true, minifyIdentifiers: false, legalComments: 'none' }).code;
  } catch (e) {
    console.warn('[build-bundle] minification ignorée (' + loader + ') : ' + e.message);
    return code;
  }
}

function build() {
  const out = {};
  for (const [name, files] of BUNDLES) {
    const parts = files.map(u => {
      const body = fs.readFileSync(fileOf(u), 'utf8');
      return '/* ==== ' + u + ' ==== */\n' + body.replace(/\s*$/, '');
    });
    out[name] = minify(parts.join(';\n') + '\n', 'js');
  }
  out['ui.css'] = minify(CSS_FILES.map(u => '/* ==== ' + u + ' ==== */\n' + fs.readFileSync(fileOf(u), 'utf8').replace(/\s*$/, '')).join('\n') + '\n', 'css');
  return out;
}

// Réécrit index.html : chaque groupe de scripts consécutifs devient une seule balise.
// Les fichiers autonomes gardent leur place exacte.
function rewriteHtml(html) {
  // Feuilles de style : la première devient la feuille concaténée, les suivantes disparaissent.
  let cssDone = false;
  html = html.replace(/[ \t]*<link\b[^>]*\brel="stylesheet"[^>]*\bhref="(\/[^"]+)"[^>]*>\n?/g, (all, url) => {
    if (pathOf(url).startsWith('/api/')) return all;
    if (cssDone) return '';
    cssDone = true;
    // L'empreinte de contenu (?v=hash) est ajoutee par build-assets.js : on la conserve
    // pour que build-bundle soit idempotent et que --check reste valable apres build-assets.
    const q = url.includes('?') ? url.slice(url.indexOf('?')) : '';
    return '  <link rel="stylesheet" href="/bundle-' + CSS_BUNDLE + '.css' + q + '">\n';
  });
  const bundleOf = new Map();
  for (const [name, files] of BUNDLES) for (const u of files) bundleOf.set(pathOf(u), name);
  const emitted = new Set();
  html = html.replace(/[ \t]*<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>\n?/g, (all, url) => {
    const name = bundleOf.get(pathOf(url));
    if (!name) return all;                       // autonome : inchangé
    if (emitted.has(name)) return '';            // déjà émis à la première occurrence
    emitted.add(name);
    const q = url.includes('?') ? url.slice(url.indexOf('?')) : '';
    return '  <script src="/bundle-' + name + '.js' + q + '"></script>\n';
  });
  // Phase 2 : les modules ES gardent une balise propre, en type="module". Un module est
  // différé par le navigateur : il s'exécute après l'analyse du document, donc après tous les
  // scripts classiques. On retire les balises existantes puis on les réémet dans l'ordre de
  // MODULES, juste après le dernier bundle : l'ordre est ainsi déterministe et idempotent.
  const moduleTag = /[ \t]*<script\b[^>]*\btype="module"[^>]*\bsrc="([^"]+)"[^>]*><\/script>\n?/g;
  const present = new Map();
  for (const m of html.matchAll(moduleTag)) present.set(pathOf(m[1]), m[1]);
  html = html.replace(moduleTag, '');
  // Un module peut aussi traîner en balise classique (i18n.js l'était avant la phase 3) :
  // on la retire, sinon rewriteHtml en émettrait une seconde et le fichier serait chargé
  // deux fois — une fois en script classique, une fois en module.
  html = html.replace(/[ \t]*<script\b(?![^>]*\btype="module")[^>]*\bsrc="([^"]+)"[^>]*><\/script>\n?/g, (all, url) =>
    MODULES.includes(pathOf(url)) ? '' : all);
  const tags = MODULES.map(u => {
    const url = present.get(u) || u;             // conserve l'empreinte ?v= déjà posée
    return '  <script type="module" src="' + url + '"></script>\n';
  }).join('');
  const last = [...html.matchAll(/[ \t]*<script\b[^>]*\bsrc="\/bundle-[^"]+"[^>]*><\/script>\n?/g)].pop();
  if (last) {
    const at = last.index + last[0].length;
    html = html.slice(0, at) + tags + html.slice(at);
  } else {
    html = html.replace('</body>', tags + '</body>');
  }
  return html;
}

function main() {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const problems = verify(html);
  if (problems.length) {
    console.error('Déclaration des bundles incohérente :\n  - ' + problems.join('\n  - '));
    process.exit(1);
  }
  const bundles = build();
  const newHtml = rewriteHtml(html);
  const check = process.argv.includes('--check');
  const stale = [];
  const fileName = name => 'bundle-' + name + (name.endsWith('.css') ? '' : '.js');
  for (const [name, body] of Object.entries(bundles)) {
    const p = path.join(pub, fileName(name));
    if (!fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== body) stale.push(fileName(name));
  }
  if (newHtml !== html) stale.push('index.html');
  if (check) {
    if (stale.length) { console.error('Bundles non à jour : ' + stale.join(', ') + '. Lancez : npm run build:bundle'); process.exit(1); }
    console.log('bundles à jour');
    return;
  }
  for (const [name, body] of Object.entries(bundles)) fs.writeFileSync(path.join(pub, fileName(name)), body);
  if (newHtml !== html) fs.writeFileSync(htmlPath, newHtml);
  const before = scriptsOf(html).length, after = scriptsOf(newHtml).length;
  console.log('bundles générés : ' + Object.keys(bundles).join(', ') + ' — scripts dans index.html : ' + before + ' → ' + after);
}

module.exports = { BUNDLES, STANDALONE, MODULES, CSS_FILES, CSS_BUNDLE, build, rewriteHtml, verify, scriptsOf, htmlPath };

if (require.main === module) main();
