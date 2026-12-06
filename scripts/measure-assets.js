'use strict';
// Mesure du poids des ressources de l'interface (P-01..P-03, phase 1).
// Usage : node scripts/measure-assets.js [--git <ref>]   (--git : compte les fichiers cités par index.html à cette révision)
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');
const { execSync } = require('child_process');

const pub = path.join(__dirname, '..', 'public');

function urls(html) {
  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(m => m[1]);
  const links = [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)].map(m => m[1]);
  return { scripts, links };
}

function sizeOf(list, readFile) {
  let raw = 0, gz = 0, n = 0;
  for (const u of list) {
    if (!u.startsWith('/') || u.startsWith('//') || u.startsWith('/api/')) continue;
    const b = readFile(u);
    if (!b) continue;
    raw += b.length; gz += zlib.gzipSync(b, { level: 9 }).length; n++;
  }
  return { n, raw, gz };
}

function report(html, readFile) {
  const { scripts, links } = urls(html);
  const s = sizeOf(scripts, readFile), c = sizeOf(links, readFile);
  return {
    scripts: s.n, css: c.n, requests: s.n + c.n,
    raw_kb: Math.round((s.raw + c.raw) / 1024), gz_kb: Math.round((s.gz + c.gz) / 1024)
  };
}

const ref = (() => { const i = process.argv.indexOf('--git'); return i > 0 ? process.argv[i + 1] : null; })();

if (ref) {
  const html = execSync('git show ' + ref + ':public/index.html', { cwd: path.join(__dirname, '..'), maxBuffer: 1 << 26 }).toString();
  const r = report(html, u => {
    const f = u.split('?')[0].replace(/^\//, '');
    try { return execSync('git show ' + ref + ':public/' + f, { cwd: path.join(__dirname, '..'), maxBuffer: 1 << 26 }); } catch (_) { return null; }
  });
  console.log(JSON.stringify(r));
} else {
  const html = fs.readFileSync(path.join(pub, 'index.html'), 'utf8');
  const r = report(html, u => {
    const f = path.join(pub, u.split('?')[0].replace(/^\//, ''));
    return fs.existsSync(f) ? fs.readFileSync(f) : null;
  });
  console.log(JSON.stringify(r));
}
