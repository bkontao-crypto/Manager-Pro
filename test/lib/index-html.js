'use strict';
// P-03 (phase 1) : vue « dépliée » de public/index.html et de public/sw.js pour les tests statiques.
//
// Depuis le regroupement, index.html ne cite plus chaque fichier : il cite /bundle-core.js et
// /bundle-app.js. Les contrôles existants (« ext-help.js est chargé après app.js », « le
// décodeur QR précède l'interface »…) restent pertinents : ils portent sur l'ORDRE de
// chargement, pas sur le nombre de balises. Ce module restitue donc index.html tel qu'il était
// avant regroupement — chaque balise de bundle remplacée par les fichiers qu'elle contient,
// dans l'ordre — pour que ces contrôles continuent de vérifier la même chose.
//
// P-02 : les versions manuelles (?v=5) sont devenues des empreintes de contenu (?v=<hash>).
// La vue dépliée les retire, pour que les contrôles qui citaient une version précise
// continuent de porter sur le fichier, pas sur son numéro de version.
//
// Un test qui veut la page réellement servie lit public/index.html directement.
const fs = require('fs');
const path = require('path');
const { BUNDLES, CSS_FILES, CSS_BUNDLE } = require('../../scripts/build-bundle');

const root = path.join(__dirname, '..', '..');
const htmlPath = path.join(root, 'public', 'index.html');
const swPath = path.join(root, 'public', 'sw.js');

const stripVersion = s => s.replace(/\?v=[0-9a-z]+/g, '');

function expand(html) {
  const byName = new Map(BUNDLES.map(([name, files]) => [name, files]));
  // Feuilles de style : la balise du bundle CSS redevient les 23 <link> d'origine, dans l'ordre.
  html = html.replace(/[ \t]*<link\b[^>]*\brel="stylesheet"[^>]*\bhref="\/bundle-ui\.css[^"]*"[^>]*>\n?/g,
    CSS_FILES.map(u => '  <link rel="stylesheet" href="' + u + '">\n').join(''));
  const out = html.replace(/[ \t]*<script\b[^>]*\bsrc="\/bundle-([a-z0-9-]+)\.js[^"]*"[^>]*><\/script>\n?/g, (all, name) => {
    const files = byName.get(name);
    if (!files) return all;
    return files.map(u => '  <script src="' + u + '"></script>\n').join('');
  });
  return stripVersion(out);
}

// Même principe pour public/sw.js : la liste de pré-chargement cite les bundles, pas les
// fichiers d'origine. Les contrôles « ce fichier est disponible hors ligne » restent valables :
// on restitue la liste dépliée.
function expandSw(src) {
  const byName = new Map(BUNDLES.map(([name, files]) => [name, files]));
  src = src.replace(/'\/bundle-ui\.css(?:\?[^']*)?'/g, CSS_FILES.map(u => "'" + u + "'").join(',\n  '));
  const out = src.replace(/'\/bundle-([a-z0-9-]+)\.js(?:\?[^']*)?'/g, (all, name) => {
    const files = byName.get(name);
    if (!files) return all;
    return files.map(u => "'" + u + "'").join(',\n  ');
  });
  return stripVersion(out);
}

module.exports = function readIndexExpanded() {
  return expand(fs.readFileSync(htmlPath, 'utf8'));
};
module.exports.expand = expand;
module.exports.expandSw = expandSw;
module.exports.readSwExpanded = function () {
  return expandSw(fs.readFileSync(swPath, 'utf8'));
};
