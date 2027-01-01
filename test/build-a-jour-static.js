// Les fichiers générés doivent être commités à jour : le serveur en production ne lance pas la compilation (node test/build-a-jour-static.js)
const { spawnSync } = require('child_process'), path = require('path');
let fails = 0;
for (const script of ['build-bundle.js', 'build-sw.js']) {
  const r = spawnSync('node', [path.join(__dirname, '..', 'scripts', script), '--check'], { encoding: 'utf8' });
  console.log((r.status === 0 ? '  ✔ ' : '  ✖ ') + script + ' : ' + (r.stdout + r.stderr).trim());
  if (r.status !== 0) fails++;
}
process.exit(fails ? 1 : 0);
