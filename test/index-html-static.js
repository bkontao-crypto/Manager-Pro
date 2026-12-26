// index.html : pas de reste de fusion, chaque script chargé une seule fois.
const assert = require('assert'), fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
const src = [...html.matchAll(/<script\b[^>]*\bsrc="([^"?]+)/g)].map(m => m[1]);
assert.deepStrictEqual(src.filter((s, i) => src.indexOf(s) !== i), [], 'script chargé deux fois');
const stray = html.split(/\r?\n/).filter(l => /^(<<<<<<<|=======|>>>>>>>)|^(main|(feat|fix|perf)\/[\w-]+)$/.test(l));
assert.deepStrictEqual(stray, [], 'reste de fusion');
console.log('✓ index.html propre');
