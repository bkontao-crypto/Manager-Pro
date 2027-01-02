// Lance le serveur sur un port de test puis exécute tous les tests : npm test
// Prérequis : base de TEST migrée et initialisée (voir README) ; ne jamais lancer sur la base de production.
require('dotenv').config();
const { spawn } = require('child_process');
// Les tests d'intégration créent/modifient des comptes : bloquer par défaut toute base distante.
const databaseUrl = process.env.DATABASE_URL;
let dbUrl;
try { dbUrl = new URL(databaseUrl || ''); } catch {
  console.error('REFUS : DATABASE_URL local de test requis.');
  process.exit(1);
}
const localHosts = new Set(['localhost', '127.0.0.1', '::1']);
const databaseName = decodeURIComponent(dbUrl.pathname.replace(/^\//, ''));
if (!localHosts.has(dbUrl.hostname.replace(/^\[|\]$/g, '')) || !/(^|[_-])(test|ci)([_-]|$)/i.test(databaseName)) {
  console.error('REFUS : npm test est réservé à une base PostgreSQL locale dédiée, nommée avec test ou ci.');
  process.exit(1);
}
if (process.env.ALLOW_DESTRUCTIVE_TESTS !== '1') {
  console.error('REFUS : définir ALLOW_DESTRUCTIVE_TESTS=1 après vérification que la base locale est jetable.');
  process.exit(1);
}
const PORT = process.env.TEST_PORT || 3999, login = process.env.TEST_LOGIN || 'admin', pass = process.env.TEST_PASSWORD || 'MotDePasse123';
const env = { ...process.env, PORT, MAIL_MODE: 'json', CLIENT_DELETE_ENABLED: '1', API: `http://localhost:${PORT}/api`, BASE: `http://localhost:${PORT}` };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const run = (file) => new Promise(res => { console.log('\n=== ' + file + ' ==='); const p = spawn('node', [file, login, pass], { env, stdio: 'inherit' }); p.on('close', c => res(c)); });
(async () => {
  // Un serveur neuf par fichier : les limites de tentatives de connexion sont en mémoire et, partagées entre tous les tests,
  // provoquaient de faux échecs (429) sur les derniers.
  const start = async () => {
    const srv = spawn('node', ['src/server.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
    for (let i = 0; i < 40; i++) { await sleep(300); if (await fetch(env.API + '/health').then(r => r.ok).catch(() => false)) return srv; }
    console.error('Le serveur de test ne démarre pas (DATABASE_URL, JWT_SECRET ?)'); srv.kill(); process.exit(1);
  };
  const res = {};
  for (const f of ['test/smoke.js', 'test/hr-finance.js', 'test/hr-payroll-security.js', 'test/hr-v2.js', 'test/contracts.js', 'test/contract-guard.js', 'test/payroll-isolation.js', 'test/periode-cloturee.js', 'test/messagerie-et-droits.js', 'test/build-a-jour-static.js', 'test/sauvegarde-copie-static.js', 'test/licenses.js', 'test/superadmin.js', 'test/security.js', 'test/ui.js', 'test/client-permanent-delete.js', 'test/shift-cancel.js', 'test/station-refs.js', 'test/gaps-space.js', 'test/excel.js', 'test/sales-reminder.js']) {
    const srv = await start();
    res[f] = await run(f);
    const closed = new Promise(r => srv.once('close', r)); srv.kill(); await closed;
  }
  console.log('\n=== Résultat ===\n' + Object.entries(res).map(([f, c]) => `${c === 0 ? '✔' : '✖'} ${f}`).join('\n'));
  process.exit(Object.values(res).every(c => c === 0) ? 0 : 1);
})();
