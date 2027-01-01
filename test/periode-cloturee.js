// Un mois de paie clôturé ne se modifie plus (node test/periode-cloturee.js <admin> <motdepasse>)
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
  const c = await call('POST', '/admin/clients', { name: 'Clot ' + n, code: 'CL' + n, owner_login: 'clot' + n, owner_password: 'GerantTest1!' }, admin);
  const t = await signIn('clot' + n, 'GerantTest1!'), sid = c.j.station_id;
  const go = (m, p, b) => call(m, p, b, t, sid);
  const emp = await go('POST', '/employees', { matricule: 'A' + n, position: 'pompiste', first_name: 'Awa', last_name: 'Essai', base_salary: 100000 });
  const e = emp.j?.id;
  ok(!!e, 'employé créé (' + emp.s + ')');
  const now = new Date(), ym = d => d.toISOString().slice(0, 7);
  const month = ym(now), next = ym(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)));

  // le salaire vient d'une prime : la fiche créée n'a pas encore de salaire de base
  await go('POST', '/hr/adjustments', { employee_id: e, month, kind: 'prime', label: 'gain essai', amount: 50000 });
  const draft = await go('POST', '/hr/payroll', { employee_id: e, month });
  if (draft.s !== 201) console.log(draft.j);
  const val = await go('POST', '/hr/payroll/' + draft.j?.id + '/validate', {});
  ok(draft.s === 201 && val.s === 200, 'bulletin préparé et validé (' + draft.s + '/' + val.s + ')');
  const other = (await go('POST', '/employees', { matricule: 'B' + n, position: 'pompiste', first_name: 'Ali', last_name: 'Essai', base_salary: 100000 })).j?.id;
  const adj = { employee_id: other, month, kind: 'prime', label: 'avant clôture', amount: 100 };
  const before = await go('POST', '/hr/adjustments', adj);
  ok(before.s === 201, 'prime acceptée avant la clôture (' + before.s + ')');

  ok((await go('POST', '/hr/v2/periods/close', { month: next })).s === 409, 'un mois à venir ne se clôture pas');
  ok((await go('POST', '/hr/v2/periods/close', { month })).s === 200, 'le mois courant se clôture');

  const refused = async (m, p, b, label) => {
    const r = await go(m, p, b);
    ok(r.s === 409 && /clôturée/.test(r.j?.error || ''), label + ' refusé après clôture (' + r.s + ' ' + (r.j?.error || '') + ')');
  };
  await refused('POST', '/hr/payroll', { employee_id: other, month }, 'bulletin');
  await refused('POST', '/hr/adjustments', { ...adj, label: 'après clôture' }, 'prime');
  await refused('DELETE', '/hr/adjustments/' + before.j?.id, undefined, 'suppression de prime');
  await refused('POST', '/hr/advances', { employee_id: other, amount: 500, method: 'especes', pay_month: month }, 'avance');
  await refused('POST', '/hr/payroll/' + draft.j?.id + '/rectify', { reason: 'essai', lines: [{ label: 'prime', amount: 2000 }] }, 'rectification');

  ok((await go('POST', '/hr/v2/periods/reopen', { month, reason: 'correction à faire' })).s === 200, 'réouverture');
  ok((await go('POST', '/hr/adjustments', { ...adj, label: 'après réouverture' })).s === 201, 'prime de nouveau acceptée');
  console.log(fails ? '\n' + fails + ' échec(s)' : '\nPériode clôturée OK');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
