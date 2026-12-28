// Annulation du quart en cours — test d'intégration (base de TEST, serveur démarré).
// Usage : node test/shift-cancel.js <login> <mot_de_passe>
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
  const t = Date.now() % 1000000;
  let r = await call('POST', '/auth/login', { login, password }); token = r.j.token;
  r = await call('POST', '/admin/clients', { name: 'Annul ' + t, owner_login: 'own' + t, owner_password: 'OwnerPass#2026x', invoice_amount: 1 });
  const r0 = r;
  ok(r.s < 300, 'client de test', r);
  token = null; r = await call('POST', '/auth/login', { login: 'own' + t, password: 'OwnerPass#2026x' }); ok(r.s === 200, 'connexion administrateur', r); token = r.j.token;
  sid = r0.j.station_id;
  r = await call('POST', '/products', { category: 'BOUTIQUE', name: 'Eau' + t, buy_price: 300, sell_price: 500, initial_stock: 50, min_stock: 1, unit: 'pce' }); ok(r.s < 300, 'produit', r); const eau = r.j;
  const fuel = (await call('POST', '/products', { category: 'CARBURANT', name: 'Ess' + t, buy_price: 700, sell_price: 775, initial_stock: 500, min_stock: 1, unit: 'L' })).j;
  r = await call('POST', '/pumps', { number: 1, name: 'P1', counters: [{ counter_number: 1, product_id: fuel.id }] }); ok(r.s === 201, 'pompe', r);
  const emp = (await call('POST', '/employees', { matricule: 'A' + t, last_name: 'T', first_name: 'P', position: 'pompiste' })).j;
  const cust = await call('POST', '/customers', { kind: 'particulier', name: 'Cli' + t, credit_limit: 100000 }); ok(cust.s < 300, 'client à crédit', cust);
  const counters = (await call('GET', '/pumps')).j.flatMap(p => p.counters);
  const reg = (await call('GET', '/cash/registers')).j[0];
  const stock = async () => Number((await call('GET', '/products')).j.find(p => p.id === eau.id).stock);
  const cash = async () => Number((await call('GET', '/cash/registers')).j[0].balance);
  const debt = async () => Number((await call('GET', '/customers')).j.find(x => x.id === cust.j.id).balance);
  const cash0 = await cash(), stock0 = await stock();
  r = await call('POST', '/shifts/open', { kind: 'Matin', cash_register_id: reg.id, opening_cash: 10000, opening_reason: 'Essai', employee_ids: [emp.id], counters: counters.map(c => ({ counter_id: c.id, index_start: c.current_index })) });
  ok(r.s === 201, 'quart ouvert', r); const shift = r.j;
  r = await call('POST', '/sales', { employee_id: emp.id, items: [{ product_id: eau.id, quantity: 4 }], payments: [{ method: 'especes', amount: 2000 }] }); ok(r.s === 201, 'vente espèces', r);
  r = await call('POST', '/sales', { employee_id: emp.id, customer_id: cust.j.id, items: [{ product_id: eau.id, quantity: 2 }], payments: [{ method: 'credit', amount: 1000 }] }); ok(r.s === 201, 'vente à crédit', r);
  r = await call('POST', '/expenses', { category: 'divers', amount: 3000, method: 'especes', comment: 'essai', responsible_employee_id: emp.id, employee_id: emp.id }); ok(r.s === 201, 'dépense', r);
  ok((await call('POST', `/shifts/${shift.id}/cancel`, { reason: '' })).s === 400, 'motif obligatoire');
  r = await call('POST', `/shifts/${shift.id}/cancel`, { reason: 'ouvert par erreur' });
  ok(r.s === 200 && r.j.sales === 2 && r.j.expenses === 1, 'quart annulé (2 ventes, 1 dépense)', r);
  ok(await stock() === stock0, 'stock rétabli');
  ok(await cash() === cash0, 'caisse rétablie (' + cash0 + ')');
  ok(await debt() === 0, 'crédit client rétabli');
  ok((await call('GET', '/shifts/current')).j === null, 'plus de quart en cours');
  ok((await call('GET', '/shifts')).j.find(x => x.id === shift.id).status === 'annule', 'quart conservé dans l’historique');
  ok((await call('POST', `/shifts/${shift.id}/cancel`, { reason: 'encore' })).s === 409, 'double annulation refusée');
  r = await call('POST', '/shifts/open', { kind: 'Nuit', cash_register_id: reg.id, opening_cash: cash0, opening_reason: 'Essai', counters: counters.map(c => ({ counter_id: c.id, index_start: c.current_index })) });
  ok(r.s === 400 && /employé/.test(r.j.error), 'ouverture sans employé refusée', r);
  r = await call('POST', '/shifts/open', { kind: 'Nuit', cash_register_id: reg.id, opening_cash: cash0, opening_reason: 'Essai', employee_ids: [emp.id], counters: counters.map(c => ({ counter_id: c.id, index_start: c.current_index })) });
  ok(r.s === 201, 'nouveau quart ouvrable ensuite', r);
  console.log('✔ Annulation de quart OK');
})().catch(e => { console.error('✖ ' + e.message); process.exit(1); });
