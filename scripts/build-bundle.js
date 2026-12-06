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
const STANDALONE = [
  '/boot-1.js', '/boot-2.js', '/ext-time24.js', '/native-bridge.js', '/boot-3.js',
  '/i18n.js', '/ext-loader.js', '/handlers.generated.js', '/action-delegate.js',
  '/table-fit.js'
];

// Groupes, dans l'ordre de chargement. Chaque entrée : [nom du bundle, fichiers dans l'ordre].
const BUNDLES = [
  // Le noyau : les trois fichiers en mode strict (app.js, ext-core.js, ext-fin.js).
  ['core', ['/app.js', '/ext-core.js', '/ext-fin.js']],
  // Le reste de l'interface, dans l'ordre exact de index.html.
  ['app', [
    '/ext-hr-v2.js', '/ext-sectioned-form.js', '/ext-contracts.js', '/ext-roles.js',
    '/ext-ops.js', '/ext-p3.js', '/ext-finance-p4.js', '/ext-p5.js',
    '/ext-p6.js', '/ext-p7.js', '/ext-p8.js', '/ext-p9.js', '/ext-p10.js',
    '/ext-p11.js', '/ext-p12.js', '/ext-premium.js', '/ext-improvements.js',
    '/ext-ux-v2.js', '/ext-brand-admin.js', '/ext-platform.js', '/ext-sa-dash.js',
    '/ext-platform-insights.js', '/ext-sa-rules.js', '/ext-manager-extras.js',
    '/ext-manager-screens.js', '/ext-archive.js', '/ext-period-range.js',
    '/ext-detail-pages.js', '/ext-client-usage.js', '/ext-profile-stats.js',
    '/ext-product-profile.js', '/ext-product-catalog.js', '/ext-parties.js',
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
    '/ext-nav-colors.js', '/responsive-v3.js', '/ext-aggregates.js',
    '/ext-dash-range.js', '/ext-design.js', '/ext-direction.js',
    '/ext-pilotage-pdf.js', '/ext-export-all.js', '/ext-form-drafts.js',
    '/home-core.js', '/ext-home.js', '/home-editor.js', '/ext-teamroles.js',
    '/ext-my-profile.js', '/ext-myday.js', '/ext-push.js', '/ext-confort.js',
    '/ext-help.js', '/ext-sidebar-pub.js', '/ext-about.js', '/ext-aide-demo.js',
    '/ext-calc.js', '/ext-offline-sales.js', '/ext-offline-close.js', '/qr-decoder.js',
    '/ext-qr-scan.js', '/ext-quart-view.js', '/ext-pompiste-home.js',
    '/pwa.js'
  ]]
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
  const declared = [...STANDALONE, ...BUNDLES.flatMap(([, files]) => files)].map(pathOf);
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
  for (const u of declared) if (!covered.has(u)) problems.push('déclaré mais absent de index.html : ' + u);
  return problems;
}

function build() {
  const out = {};
  for (const [name, files] of BUNDLES) {
    const parts = files.map(u => {
      const body = fs.readFileSync(fileOf(u), 'utf8');
      return '/* ==== ' + u + ' ==== */\n' + body.replace(/\s*$/, '');
    });
    out[name] = parts.join(';\n') + '\n';
  }
  return out;
}

// Réécrit index.html : chaque groupe de scripts consécutifs devient une seule balise.
// Les fichiers autonomes gardent leur place exacte.
function rewriteHtml(html) {
  const bundleOf = new Map();
  for (const [name, files] of BUNDLES) for (const u of files) bundleOf.set(pathOf(u), name);
  const emitted = new Set();
  return html.replace(/[ \t]*<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>\n?/g, (all, url) => {
    const name = bundleOf.get(pathOf(url));
    if (!name) return all;                       // autonome : inchangé
    if (emitted.has(name)) return '';            // déjà émis à la première occurrence
    emitted.add(name);
    return '  <script src="/bundle-' + name + '.js"></script>\n';
  });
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
  for (const [name, body] of Object.entries(bundles)) {
    const p = path.join(pub, 'bundle-' + name + '.js');
    if (!fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== body) stale.push('bundle-' + name + '.js');
  }
  if (newHtml !== html) stale.push('index.html');
  if (check) {
    if (stale.length) { console.error('Bundles non à jour : ' + stale.join(', ') + '. Lancez : npm run build:bundle'); process.exit(1); }
    console.log('bundles à jour');
    return;
  }
  for (const [name, body] of Object.entries(bundles)) fs.writeFileSync(path.join(pub, 'bundle-' + name + '.js'), body);
  if (newHtml !== html) fs.writeFileSync(htmlPath, newHtml);
  const before = scriptsOf(html).length, after = scriptsOf(newHtml).length;
  console.log('bundles générés : ' + Object.keys(bundles).join(', ') + ' — scripts dans index.html : ' + before + ' → ' + after);
}

module.exports = { BUNDLES, STANDALONE, build, rewriteHtml, verify, scriptsOf, htmlPath };

if (require.main === module) main();
