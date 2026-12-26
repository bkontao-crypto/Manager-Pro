// Identifiants par station (Emp-/Clt-/Prd-001) — test d'intégration (base de TEST, serveur démarré).
// Usage : node test/station-refs.js <login> <mot_de_passe>
const BASE = process.env.API || 'http://localhost:3000/api';
const [login, password] = process.argv.slice(2);
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(BASE) || !password) { console.error('API locale et identifiants requis.'); process.exit(2); }
let token, sid;
const call = async (method, p, body) => {
  const r = await fetch(BASE + p, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }), ...(sid && { 'X-Station-Id': String(sid) }) }, body: body ? JSON.stringify(body) : undefined });
  return { s: r.status, j: await r.json().catch(() => null) };
};
const ok = (c, m, r) => { if (!c) throw new Error(m + (r ? ' → ' + r.s + ' ' + JSON.stringify(r.j) : '')); console.log('  ✔ ' + m); };
(async () => {
  const t = Date.now() % 1000000, stations = [];
  token = (await call('POST', '/auth/login', { login, password })).j.token;
  for (const n of [1, 2]) {
    const r = await call('POST', '/admin/clients', { name: `Ref${n} ${t}`, owner_login: `ref${n}${t}`, owner_password: 'OwnerPass#2026x', invoice_amount: 1 });
    ok(r.s < 300, 'compte de test ' + n, r); stations.push({ sid: r.j.station_id, login: `ref${n}${t}` });
  }
  for (const s of stations) {
    token = null; sid = null; token = (await call('POST', '/auth/login', { login: s.login, password: 'OwnerPass#2026x' })).j.token; sid = s.sid;
    // Cinq ajouts simultanés : numéros distincts et consécutifs
    const emps = await Promise.all([1, 2, 3, 4, 5].map(i => call('POST', '/employees', { matricule: 'SAISI', last_name: 'N' + i, first_name: 'P', position: 'pompiste' })));
    ok(emps.every(r => r.s === 201), 'cinq employés créés', emps.find(r => r.s !== 201));
    ok(emps.map(r => r.j.matricule).sort().join() === 'Emp-001,Emp-002,Emp-003,Emp-004,Emp-005', 'employés : Emp-001 à Emp-005 dans la station, saisie ignorée');
    let r = await call('POST', '/customers', { kind: 'particulier', name: 'C' + t, code: 'X' }); ok(r.j.code === 'Clt-001', 'client : Clt-001', r);
    const c = r.j;
    r = await call('POST', '/products', { category: 'BOUTIQUE', name: 'Eau' + t, sell_price: 500, unit: 'pce', sku: 'X' }); ok(r.j.sku === 'Prd-001', 'produit : Prd-001', r);
    await call('PATCH', '/customers/' + c.id, { code: 'Clt-999', name: 'C2' + t });
    r = await call('GET', '/customers/' + c.id); ok(r.j.code === 'Clt-001' && r.j.name === 'C2' + t, 'identifiant client non modifiable', r);
    const e = emps[0].j;
    await call('PATCH', '/employees/' + e.id, { matricule: 'Emp-999', phone: '1' });
    await call('PATCH', '/hr/employees/' + e.id, { matricule: 'Emp-999' });
    r = await call('GET', '/employees/' + e.id); ok(r.j.matricule === e.matricule, 'identifiant employé non modifiable', r);
    r = await call('POST', '/imports/employees', { rows: [{ matricule: 'ANC-7', last_name: 'Imp' + t, first_name: 'A', position: 'pompiste' }, { last_name: 'Imp2' + t, first_name: 'B', position: 'pompiste' }] });
    if (r.s < 300) { const l = (await call('GET', '/employees')).j.filter(x => x.last_name.startsWith('Imp')).map(x => x.matricule).sort().join(); ok(l === 'Emp-006,Emp-007', 'import avec ou sans ancien matricule : ' + l); } else console.log('  (import non testé : ' + r.s + ' ' + JSON.stringify(r.j) + ')');
    r = await call('GET', '/search?q=Clt-001'); ok(JSON.stringify(r.j).includes('Clt-001'), 'recherche par identifiant client', r);
  }
  console.log('✔ Identifiants par station OK');
})().catch(e => { console.error('✖ ' + e.message); process.exit(1); });
