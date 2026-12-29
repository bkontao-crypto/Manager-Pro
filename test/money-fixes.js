// Corrections « argent » du 2026-12-29 — test d'intégration (base de TEST, serveur démarré).
// Usage : node test/money-fixes.js <login> <mot_de_passe>
const boot = require('./_bootstrap-client');
const BASE = process.env.API || 'http://localhost:3000/api';
const [login, password] = process.argv.slice(2);
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(BASE) || !password) { console.error('API locale et identifiants requis.'); process.exit(2); }
let token, sid;
const call = async (method, p, body, o = {}) => {
  const tk = o.token !== undefined ? o.token : token, s = o.sid !== undefined ? o.sid : sid;
  const r = await fetch(BASE + p, { method, headers: { 'Content-Type': 'application/json', ...(tk && { Authorization: 'Bearer ' + tk }), ...(s && { 'X-Station-Id': String(s) }) }, body: body ? JSON.stringify(body) : undefined });
  return { s: r.status, j: await r.json().catch(() => null) };
};
const ok = (c, m, r) => { if (!c) throw new Error(m + (r ? ' → ' + r.s + ' ' + JSON.stringify(r.j) : '')); console.log('  ✔ ' + m); };
(async () => {
  const t = Date.now() % 1000000, month = new Date().toISOString().slice(0, 7);
  let r = await call('POST', '/auth/login', { login, password }); token = r.j.token;
  const b = await boot(call, { tag: 'argent' }); token = b.token; sid = b.sid;
  r = await call('POST', '/products', { category: 'BOUTIQUE', name: 'Eau' + t, buy_price: 300, sell_price: 500, initial_stock: 100, min_stock: 1, unit: 'pce' }); ok(r.s < 300, 'produit', r); const eau = r.j;
  const fuel = (await call('POST', '/products', { category: 'CARBURANT', name: 'Ess' + t, buy_price: 700, sell_price: 775, initial_stock: 5000, min_stock: 1, unit: 'L' })).j;
  r = await call('POST', '/pumps', { number: 1, name: 'P1', counters: [{ counter_number: 1, product_id: fuel.id }] }); ok(r.s === 201, 'pompe', r);
  const counters = (await call('GET', '/pumps')).j.flatMap(p => p.counters);
  const emp = (await call('POST', '/employees', { matricule: 'M' + t, last_name: 'T', first_name: 'P', position: 'pompiste' })).j;
  ok((await call('PATCH', `/hr/employees/${emp.id}`, { base_salary: 100000, contract_type: 'CDI', status: 'actif' })).s === 200, 'salaire de base');
  const mkCu = async name => (await call('POST', '/customers', { kind: 'particulier', name: name + t, credit_limit: 500000 })).j;
  const archived = await mkCu('Archive'), blocked = await mkCu('Bloque');
  ok((await call('PATCH', `/customers/${archived.id}/status`, { active: false })).s === 200, 'client archivé');
  ok((await call('PATCH', `/customers/${blocked.id}`, { credit_blocked: true })).s === 200, 'client bloqué');
  const reg = (await call('GET', '/cash/registers')).j[0];
  const cash = async () => Number((await call('GET', '/cash/registers')).j[0].balance);
  const events = async () => (await call('GET', '/finance/events/summary')).j.by_type.filter(x => x.event_type === 'VENTE').reduce((a, x) => a + Number(x.total), 0);
  const salaries = async id => (await call('GET', `/shifts/${id}/full`)).j.expenses.filter(x => x.category === 'Salaires').reduce((a, x) => a + Number(x.amount), 0);

  r = await call('POST', '/cash/movements', { kind: 'encaissement', amount: 500000, label: 'Fonds de départ' }); ok(r.s < 300, 'caisse approvisionnée', r);
  r = await call('POST', '/shifts/open', { kind: 'Matin', cash_register_id: reg.id, opening_cash: 500000, employee_ids: [emp.id], counters: counters.map(c => ({ counter_id: c.id, index_start: c.current_index })) });
  ok(r.s === 201, 'quart ouvert', r); const shift = r.j;

  // Ventes annulées : hors du journal financier
  const s1 = await call('POST', '/sales', { employee_id: emp.id, items: [{ product_id: eau.id, quantity: 4 }], payments: [{ method: 'especes', amount: 2000 }] }); ok(s1.s === 201, 'vente boutique', s1);
  const s2 = await call('POST', '/sales/fuel', { mode: 'litres', counter_id: counters[0].id, liters: 10, employee_id: emp.id }); ok(s2.s === 201, 'vente carburant', s2);
  ok(await events() === 9750, 'journal financier : 9750');
  ok((await call('POST', `/sales/${s1.j.id}/cancel`, { reason: 'erreur' })).s === 200, 'annulation de la vente boutique');
  ok(await events() === 7750, 'journal financier : la vente annulée ne compte plus');

  // Crédit refusé au client archivé ou bloqué, à la pompe comme à la clôture
  r = await call('POST', '/sales/fuel', { mode: 'litres', counter_id: counters[0].id, liters: 5, employee_id: emp.id, customer_id: archived.id, payments: [{ method: 'credit', amount: 3875 }] });
  ok(r.s === 409 && /archivé/.test(r.j.error), 'carburant à crédit refusé au client archivé', r);
  const start = Number(counters[0].current_index);
  for (const [cu, word] of [[archived, /archivé/], [blocked, /bloqué/]]) {
    r = await call('POST', `/shifts/${shift.id}/close?preview=1`, { counters: [{ counter_id: counters[0].id, index_end: start + 100 }], counted_cash: 0, non_cash: { credit: 3875, credit_customer_id: cu.id } });
    ok(r.s === 409 && word.test(r.j.error), 'clôture : crédit refusé (' + cu.name + ')', r);
  }

  // Salaire payé pendant le quart puis quart annulé : la charge reste ; une dépense saisie à la main est bien annulée
  r = await call('POST', '/hr/advances', { employee_id: emp.id, amount: 30000, method: 'especes', pay_month: month }); ok(r.s === 201, 'avance', r);
  const slip = await call('POST', '/hr/payroll', { employee_id: emp.id, month }); ok(slip.s === 201, 'bulletin', slip);
  ok((await call('POST', `/hr/payroll/${slip.j.id}/validate`)).s === 200, 'validation');
  ok((await call('POST', `/hr/payroll/${slip.j.id}/pay`, { method: 'especes' })).s === 200, 'paiement (net 70000)');
  r = await call('POST', '/expenses', { category: 'Salaires', amount: 4000, method: 'especes', comment: 'Bulletin ' + slip.j.number, responsible_employee_id: emp.id }); ok(r.s === 201, 'dépense manuelle « Salaires »', r);
  ok(await salaries(shift.id) === 104000, 'charges Salaires : 104000');
  r = await call('POST', `/shifts/${shift.id}/cancel`, { reason: 'ouvert par erreur' }); ok(r.s === 200 && r.j.expenses === 1, 'quart annulé (1 seule dépense annulée)', r);
  ok(await salaries(shift.id) === 100000, 'le salaire payé reste dans les dépenses');
  ok(await events() === 0, 'journal financier : ventes du quart annulé à zéro');
  ok(await cash() === 400000, 'caisse : avance et salaire restent sortis (400000)', { s: 0, j: await cash() });
  // Règlement depuis la fiche client : les factures sont soldées, de la plus ancienne à la plus récente
  const cu = await mkCu('Facture');
  const mkInv = async q => {
    const i = await call('POST', '/invoices', { customer_id: cu.id, lines: [{ product_id: eau.id, description: 'Eau', quantity: q, unit_price: 500 }] }); ok(i.s === 201, 'facture ' + q * 500, i);
    r = await call('POST', `/invoices/${i.j.id}/issue`, { no_shift_ack: true }); ok(r.s === 200, 'facture validée', r); return i.j.id;
  };
  const a = await mkInv(10), bb = await mkInv(8);
  const inv = async id => (await call('GET', `/invoices/${id}`)).j;
  r = await call('POST', `/invoices/${a}/pay`, { amount: 2000, method: 'especes' }); ok(r.s === 200, 'paiement partiel sur la facture', r);
  const c0 = await cash();
  r = await call('POST', `/customers/${cu.id}/payments`, { amount: 4000, method: 'especes' }); ok(r.s === 201 && Number(r.j.balance) === 3000, 'règlement 4000 depuis la fiche', r);
  let A = await inv(a), B = await inv(bb);
  ok(A.status === 'payee' && Number(A.amount_paid) === 5000, 'ancienne facture soldée', { s: 0, j: A });
  ok(B.status === 'partielle' && Number(B.amount_paid) === 1000, 'suivante réglée de 1000', { s: 0, j: B });
  ok(await cash() === c0 + 4000, 'encaissement compté une seule fois');
  ok((await call('POST', `/invoices/${a}/pay`, { amount: 1, method: 'especes' })).s === 409, 'facture soldée : plus d’encaissement');
  r = await call('POST', `/customers/${cu.id}/payments`, { amount: 3000, method: 'especes' }); ok(r.s === 201, 'solde réglé', r);
  B = await inv(bb); ok(B.status === 'payee' && Number(B.amount_paid) === 4000, 'toutes les factures soldées', { s: 0, j: B });
  console.log('✔ Corrections argent OK');
})().catch(e => { console.error('✖ ' + e.message); process.exit(1); });
