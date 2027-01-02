// Un message ne se marque que par un membre de la conversation (node test/messagerie-et-droits.js <admin> <motdepasse>)
const BASE = process.env.API || 'http://localhost:3000/api';
const [login, password] = process.argv.slice(2);
(async () => {
  const call = async (m, p, body, t) => (await fetch(BASE + p, { method: m, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: body && JSON.stringify(body) })).status;
  const j = await (await fetch(BASE + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login, password }) })).json();
  let fails = 0;
  for (const a of ['read', 'archive']) {
    const s = await call('POST', '/messaging/messages/999999999/' + a, {}, j.token);
    const good = s === 404 || s === 403;
    if (!good) fails++;
    console.log((good ? '  ✔ ' : '  ✖ ') + a + ' d’un message étranger refusé (' + s + ')');
  }
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
