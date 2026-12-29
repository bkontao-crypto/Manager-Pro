// Règles de paie communes : un client qui les modifie ne change rien chez les autres (node test/payroll-isolation.js <admin> <motdepasse>)
const BASE = process.env.API || 'http://localhost:3000/api';
const [login, password] = process.argv.slice(2);
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? '  ✔ ' : '  ✖ ') + m); };
const call = async (m, p, body, t, s) => {
  const r = await fetch(BASE + p, { method: m, headers: { 'Content-Type': 'application/json', ...(t && { Authorization: 'Bearer ' + t }), ...(s && { 'X-Station-Id': String(s) }) }, body: body && JSON.stringify(body) });
  return { s: r.status, j: await r.json().catch(() => null) };
};
(async () => {
  const signIn = async (l, p) => (await call('POST', '/auth/login', { login: l, password: p })).j?.token;
  const admin = await signIn(login, password);
  const n = Date.now() % 100000;
  const client = async k => {
    const r = await call('POST', '/admin/clients', { name: 'Paie ' + k + n, code: 'P' + k + n, owner_login: 'paie' + k + n, owner_password: 'GerantTest1!' }, admin);
    return { t: await signIn('paie' + k + n, 'GerantTest1!'), sid: r.j.station_id };
  };
  const A = await client('A'), B = await client('B');
  for (const kind of ['payroll-items', 'its-brackets', 'inps-branches', 'amo-branches', 'employer-charges']) {
    const list = async c => (await call('GET', '/hr/' + kind, null, c.t, c.sid)).j;
    const before = await list(B), count = (await list(A)).length;
    const shared = before.find(x => x.station_id == null);
    if (!shared) { ok(false, kind + ' : aucune règle commune à tester'); continue; }
    const act = a => call('POST', `/hr/${kind}/${shared.id}/${a}`, { reason: 'essai isolation', source_ref: 'ESSAI-A' }, A.t, A.sid);
    const c = await act('confirm'), on = await act('activate');
    ok(c.s === 200 && on.s === 200, kind + ' : A confirme et active (' + c.s + '/' + on.s + ')');
    const mine = await list(A), copy = mine.find(x => String(x.id) === String(c.j?.id));
    ok(copy && String(copy.station_id) === String(A.sid) && copy.technical_status === 'active', kind + ' : A voit sa copie active');
    ok(mine.length === count && !mine.some(x => String(x.id) === String(shared.id)), kind + ' : la règle commune n’est pas en double chez A');
    const off = await act('deactivate');
    ok(off.s === 200 && String(off.j?.id) === String(copy?.id), kind + ' : un second essai réutilise la même copie');
    ok(JSON.stringify(await list(B)) === JSON.stringify(before), kind + ' : rien n’a changé chez B');
  }
  console.log(fails ? '\n' + fails + ' échec(s)' : '\nIsolation des règles de paie OK');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
