#!/usr/bin/env node
// P-02 (phase 1) : empreintes de contenu pour les fichiers statiques de l'interface.
//
// Problème corrigé : les versions étaient écrites à la main (`?v=5`, `?v=2`…) et oubliées lors
// d'un correctif — le navigateur servait alors l'ancien fichier depuis son cache, ou l'inverse
// (une version incrémentée sans que le contenu change cassait le cache pour rien).
//
// Ici l'empreinte est calculée sur le CONTENU du fichier (SHA-1 tronqué à 10 caractères) :
//  - contenu identique  -> même URL  -> cache navigateur réutilisé ;
//  - contenu modifié    -> URL neuve -> aucun risque de servir l'ancienne version.
// Le serveur (src/static_gzip.js) applique alors un cache long et immuable aux URL versionnées.
//
// Usage : node scripts/build-assets.js          (réécrit public/index.html)
//         node scripts/build-assets.js --check  (échoue si index.html n'est pas à jour)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const pub = path.resolve(__dirname, '..', 'public');
const htmlPath = path.join(pub, 'index.html');

// Attribut porteur d'une URL locale : src="…" des <script>, href="…" des <link rel=stylesheet>.
const ATTR = /(<(?:script|link)\b[^>]*?\b(?:src|href)=")(\/[^"?#]+)(?:\?[^"]*)?(")/g;

function hashOf(file) {
  return crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 10);
}

// Réécrit chaque URL locale en /fichier?v=<empreinte>. Les URL externes, l'API et les
// fichiers absents sont laissés tels quels (signalés, jamais inventés).
function rewrite(html) {
  const missing = [];
  const out = html.replace(ATTR, (all, pre, url, post) => {
    if (url.startsWith('//') || url.startsWith('/api/')) return all;
    const file = path.join(pub, url.replace(/^\//, ''));
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { missing.push(url); return all; }
    return pre + url + '?v=' + hashOf(file) + post;
  });
  return { out, missing };
}

function main() {
  const src = fs.readFileSync(htmlPath, 'utf8');
  const { out, missing } = rewrite(src);
  const check = process.argv.includes('--check');
  if (check) {
    if (out !== src) {
      console.error('public/index.html n\'est pas à jour (empreintes de contenu). Lancez : npm run build:assets');
      process.exit(1);
    }
    console.log('index.html à jour (empreintes de contenu)');
  } else {
    if (out !== src) fs.writeFileSync(htmlPath, out);
    console.log('index.html ' + (out === src ? 'déjà à jour' : 'mis à jour') + ' (empreintes de contenu)');
  }
  if (missing.length) console.warn('Fichiers référencés mais absents (non versionnés) : ' + missing.join(', '));
}

module.exports = { rewrite, hashOf, htmlPath };

if (require.main === module) main();
