#!/usr/bin/env node
/* Compte de démonstration : crée un client « DÉMO » avec une station et des données FICTIVES.
 *
 * Principes :
 *  - Passe uniquement par l'API de l'application (comme les tests) : aucune écriture SQL directe, aucune suppression.
 *  - Le client est isolé comme tout autre client (multi-clients) ; aucun vrai client n'est lu ni modifié.
 *  - Aucune facture de licence n'est générée pour ce client ; licence sans échéance ; drapeau de contrat demo_mode = true.
 *  - Refuse de viser une API distante sans --autoriser-distant.
 *  - Rejouable : si le client DÉMO existe déjà, le script s'arrête (voir docs/COMPTE_DEMO.md pour réinitialiser puis relancer avec --reseed).
 *
 * Usage (serveur lancé) :
 *   node scripts/demo-seed.js --login <superadmin> --mot-de-passe <mdp> [--api http://localhost:3000/api]
 *        [--demo-login demo] [--demo-mot-de-passe <12+ car.>] [--reseed] [--autoriser-distant]
 * Variables possibles : SEED_API, SEED_ADMIN_LOGIN, SEED_ADMIN_PASSWORD.
 */
'use strict';
const crypto = require('node:crypto');

const argv = process.argv.slice(2);
const opt = (name, env, def) => { const i = argv.indexOf('--' + name); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : (env && process.env[env]) || def; };
const flag = name => argv.includes('--' + name);

const API = opt('api', 'SEED_API', 'http://localhost:3000/api').replace(/\/+$/, '');
const ADMIN_LOGIN = opt('login', 'SEED_ADMIN_LOGIN');
const ADMIN_PASS = opt('mot-de-passe', 'SEED_ADMIN_PASSWORD');
const DEMO_LOGIN = opt('demo-login', null, 'demo');
const DEMO_PASS = opt('demo-mot-de-passe', null, 'Demo-' + crypto.randomBytes(6).toString('hex') + '!');
const RESEED = flag('reseed');
const DEMO_CODE = 'DEMO';
const DEMO_NAME = 'DÉMO — Station Démonstration';

if (!ADMIN_LOGIN || !ADMIN_PASS) { console.error('Usage : node scripts/demo-seed.js --login <superadmin> --mot-de-passe <mdp> [--api URL] [--demo-login demo] [--demo-mot-de-passe …] [--reseed] [--autoriser-distant]'); process.exit(2); }
if (DEMO_PASS.length < 12) { console.error('Le mot de passe du compte démo doit avoir au moins 12 caractères.'); process.exit(2); }
let host;
try { host = new URL(API).hostname.replace(/^\[|\]$/g, ''); } catch { console.error('--api doit être une URL valide.'); process.exit(2); }
if (!['localhost', '127.0.0.1', '::1'].includes(host) && !flag('autoriser-distant')) {
  console.error('REFUS : l\'API visée (' + host + ') n\'est pas locale. Ajoutez --autoriser-distant seulement si vous voulez créer le compte de démo sur ce serveur.');
  process.exit(2);
}

let token = null, sid = null, warnings = 0;
const call = async (method, path, body, o = {}) => {
  const t = o.token !== undefined ? o.token : token, s = o.sid !== undefined ? o.sid : sid;
  const r = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(t && { Authorization: 'Bearer ' + t }), ...(s && { 'X-Station-Id': String(s) }) },
    body: body != null ? JSON.stringify(body) : undefined
  });
  return { s: r.status, j: await r.json().catch(() => null) };
};
const log = m => console.log('  ✔ ' + m);
const warn = m => { warnings++; console.log('  ⚠ ' + m); };
const must = (r, okCodes, label) => {
  if (!okCodes.includes(r.s)) throw new Error(label + ' : échec (' + r.s + ') ' + JSON.stringify(r.j));
  log(label); return r.j;
};
// Étape facultative : un échec est signalé mais n'arrête pas le remplissage.
const soft = async (label, fn) => {
  try { const out = await fn(); log(label); return out; } catch (e) { warn(label + ' : ' + e.message); return null; }
};
const expect = (r, okCodes, label) => { if (!okCodes.includes(r.s)) throw new Error('(' + r.s + ') ' + JSON.stringify(r.j)); return r.j; };

(async () => {
  console.log('=== Compte de démonstration — ' + API + ' ===');
  let r = await call('POST', '/auth/login', { login: ADMIN_LOGIN, password: ADMIN_PASS }, { token: null, sid: null });
  if (r.s !== 200 || !r.j?.token) throw new Error('Connexion du compte de plateforme impossible (' + r.s + ')');
  const adminToken = r.j.token;
  if (!(await call('GET', '/me', null, { token: adminToken, sid: null })).j?.is_global) throw new Error('Ce compte n\'est pas un compte de plateforme.');
  log('connexion plateforme');

  const clients = must(await call('GET', '/admin/clients', null, { token: adminToken, sid: null }), [200], 'liste des clients') || [];
  const existing = (Array.isArray(clients) ? clients : clients.clients || []).find(c => c.code === DEMO_CODE);
  let stationId;

  if (existing && !RESEED) {
    console.log('\nLe client DÉMO existe déjà (n° ' + existing.id + '). Rien n\'a été créé.');
    console.log('Pour repartir de zéro : réinitialisez-le (docs/COMPTE_DEMO.md), puis relancez avec --reseed --demo-login <login> --demo-mot-de-passe <mdp>.');
    process.exit(0);
  }
  if (!existing && RESEED) throw new Error('--reseed demandé mais aucun client DÉMO n\'existe : lancez d\'abord sans --reseed.');

  if (!existing) {
    const created = must(await call('POST', '/admin/clients', {
      name: DEMO_NAME, code: DEMO_CODE, manager_name: 'Compte de démonstration',
      notes: 'COMPTE DE DÉMONSTRATION — données fictives, ne pas utiliser pour un vrai client.',
      is_indefinite: true, generate_invoice: false,
      owner_login: DEMO_LOGIN, owner_password: DEMO_PASS
    }, { token: adminToken, sid: null }), [201], 'client DÉMO créé');
    stationId = String(created.station_id);
    must(await call('PUT', `/admin/clients/${created.id}/contract`, {
      can_create_station: false, max_stations: 1, can_manage_users: true, max_users: 10,
      features: { can_access_hr: true, modules: { hr: true }, can_customize_signature: false, demo_mode: true }
    }, { token: adminToken, sid: null }), [200], 'contrat de démonstration (RH activée, drapeau démo)');
  } else {
    stationId = '';   // la station est lue après connexion du compte démo (--reseed)
  }

  r = await call('POST', '/auth/login', { login: DEMO_LOGIN, password: DEMO_PASS }, { token: null, sid: null });
  if (r.s !== 200 || !r.j?.token) throw new Error('Connexion du compte démo impossible (' + r.s + ')');
  token = r.j.token;
  const me = (await call('GET', '/me', null, { sid: null })).j;
  sid = stationId || String(me?.stations?.[0]?.id || '');
  if (!sid) throw new Error('Station du compte démo introuvable.');
  log('connexion du compte démo, station ' + sid);

  // ---------- Produits ----------
  const P = {};
  const mkProduct = async (key, name, category, buy, sell, stock, min, unit) => {
    const j = await soft('produit ' + name, async () => expect(await call('POST', '/products', { category, name, buy_price: buy, sell_price: sell, initial_stock: stock, min_stock: min, unit }), [201], name));
    if (j?.id) P[key] = { id: j.id, sell };
  };
  await mkProduct('gasoil', 'Gasoil', 'CARBURANT', 640, 775, 18450, 3000, 'L');
  await mkProduct('super', 'Super sans plomb', 'CARBURANT', 690, 800, 12650, 3000, 'L');
  await mkProduct('petrole', 'Pétrole lampant', 'CARBURANT', 520, 600, 6200, 1500, 'L');
  await mkProduct('huile1', 'Huile moteur 15W40 (1 L)', 'LUBRIFIANT', 2800, 3500, 64, 20, 'pce');
  await mkProduct('huile4', 'Huile moteur 20W50 (4 L)', 'LUBRIFIANT', 9500, 12000, 9, 12, 'pce');
  await mkProduct('eau', 'Eau minérale 1,5 L', 'BOUTIQUE', 300, 500, 240, 50, 'pce');
  await mkProduct('liquide', 'Liquide de refroidissement', 'ACCESSOIRES', 1800, 2500, 31, 10, 'pce');
  await mkProduct('recharge', 'Recharge téléphone 5 000', 'AUTRES', 4700, 5000, 120, 30, 'pce');
  if (!P.gasoil || !P.super || !P.petrole) throw new Error('Les trois carburants sont indispensables : arrêt.');

  // ---------- Pompes et compteurs ----------
  must(await call('POST', '/pumps', { number: 1, name: 'Pompe 1', counters: [
    { counter_number: 1, product_id: P.gasoil.id, current_index: 125400 }, { counter_number: 2, product_id: P.super.id, current_index: 98200 }] }), [201], 'pompe 1 (gasoil, super)');
  must(await call('POST', '/pumps', { number: 2, name: 'Pompe 2', counters: [
    { counter_number: 1, product_id: P.gasoil.id, current_index: 80350 }, { counter_number: 2, product_id: P.petrole.id, current_index: 15600 }] }), [201], 'pompe 2 (gasoil, pétrole)');

  // ---------- Employés, clients, fournisseurs ----------
  const staff = [['D001', 'Diarra', 'Moussa', 'pompiste'], ['D002', 'Traoré', 'Aminata', 'pompiste'], ['D003', 'Coulibaly', 'Fanta', 'caissier'], ['D004', 'Keïta', 'Ibrahim', 'gérant']];
  const emps = [];
  for (const [matricule, last_name, first_name, position] of staff) {
    const j = await soft('employé ' + first_name + ' ' + last_name, async () => expect(await call('POST', '/employees', { matricule, last_name, first_name, position }), [201], 'employé'));
    if (j?.id) emps.push(j.id);
  }
  if (!emps.length) throw new Error('Aucun employé créé : arrêt.');
  const custs = [];
  for (const [kind, name, phone, company] of [['credit', 'Bako Transport', '70000001', 'Bako Transport SARL'], ['entreprise', 'Société Sahel Logistique', '70000002', 'Sahel Logistique'], ['particulier', 'Oumar Sangaré', '70000003', null], ['professionnel', 'Garage Moderne de Badialan', '70000004', 'Garage Moderne']]) {
    const j = await soft('client ' + name, async () => expect(await call('POST', '/customers', { kind, name, phone, company }), [201], name));
    if (j?.id) custs.push(j.id);
  }
  const sups = [];
  for (const [name, phone] of [['Total Distribution Bamako', '66000001'], ['Grossiste Boissons du Mande', '66000002'], ['Lubrifiants du Sahel', '66000003']]) {
    const j = await soft('fournisseur ' + name, async () => expect(await call('POST', '/suppliers', { name, phone }), [201], name));
    if (j?.id) sups.push(j.id);
  }

  // ---------- Quart du matin : ventes boutique + carburant, puis clôture ----------
  const reg = (await call('GET', '/cash/registers')).j?.[0];
  if (!reg) throw new Error('Aucune caisse trouvée.');
  const pumpsList = async () => (await call('GET', '/pumps')).j.filter(p => p.status === 'active').flatMap(p => p.counters);
  let counters = await pumpsList();
  const pump = (await call('GET', '/pumps')).j.find(p => p.status === 'active');
  const E = emps[0];
  const shiftM = must(await call('POST', '/shifts/open', {
    kind: 'Matin', cash_register_id: reg.id, opening_cash: 25000, employee_ids: emps.slice(0, 2),
    counters: counters.map(c => ({ counter_id: c.id, index_start: c.current_index }))
  }), [201], 'quart du matin ouvert');

  const sell = async (label, items, customer_id, method) => soft('vente : ' + label, async () => {
    const total = items.reduce((s, i) => s + i.product.sell * i.quantity, 0);
    return expect(await call('POST', '/sales', {
      employee_id: E, items: items.map(i => ({ product_id: i.product.id, quantity: i.quantity })),
      payments: [{ method: method || 'especes', amount: total }], ...(customer_id ? { customer_id } : {})
    }), [201], label);
  });
  if (P.eau) await sell('3 bouteilles d\'eau', [{ product: P.eau, quantity: 3 }]);
  if (P.huile1) await sell('2 huiles 1 L', [{ product: P.huile1, quantity: 2 }]);
  if (P.recharge && P.eau) await sell('recharge + eau', [{ product: P.recharge, quantity: 2 }, { product: P.eau, quantity: 1 }]);
  if (P.huile4 && custs[0]) await sell('huile 4 L à crédit (Bako Transport)', [{ product: P.huile4, quantity: 1 }], custs[0], 'credit');

  const litres = [850, 620, 540, 180];   // par compteur, dans l'ordre des compteurs
  const closeBody = extra => ({ counters: counters.map((c, i) => ({ counter_id: c.id, index_end: c.current_index + (litres[i % litres.length]) })), counted_cash: 0, ...extra });
  const prev = must(await call('POST', `/shifts/${shiftM.id}/close?preview=1`, closeBody()), [200], 'aperçu de clôture');
  const th = prev.report?.cash?.theoretical;
  if (typeof th !== 'number') throw new Error('Caisse théorique introuvable dans l\'aperçu de clôture.');
  must(await call('POST', `/shifts/${shiftM.id}/close`, closeBody({ counted_cash: th })), [200], 'quart du matin clôturé (caisse juste : ' + th + ')');

  // ---------- Achats fournisseurs ----------
  if (sups[1] && P.eau) await soft('achat d\'eau : commande, réception, facture, paiement partiel', async () => {
    const po = expect(await call('POST', '/purchases', { supplier_id: sups[1], items: [{ product_id: P.eau.id, quantity: 100, unit_cost: 300 }] }), [201], 'commande');
    const det = (await call('GET', '/purchases/' + po.id)).j.details[0];
    expect(await call('POST', `/purchases/${po.id}/receive`, { lines: [{ detail_id: det.id, quantity: 100 }] }), [200, 201], 'réception');
    expect(await call('POST', `/purchases/${po.id}/invoice`, { invoice_no: 'FA-DEMO-001', due_date: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10) }), [200, 201], 'facture');
    expect(await call('POST', `/purchases/${po.id}/pay`, { amount: 10000, method: 'especes' }), [200, 201], 'paiement');
  });

  // ---------- Quart du soir : laissé ouvert pour la démonstration ----------
  counters = await pumpsList();
  const shiftS = must(await call('POST', '/shifts/open', {
    kind: 'Soir', cash_register_id: reg.id, opening_cash: 15000, employee_ids: emps.slice(0, 2),
    counters: counters.map(c => ({ counter_id: c.id, index_start: c.current_index }))
  }), [201], 'quart du soir ouvert (laissé ouvert)');
  if (P.eau) await sell('soir : 4 bouteilles d\'eau', [{ product: P.eau, quantity: 4 }]);
  if (P.liquide) await sell('soir : liquide de refroidissement', [{ product: P.liquide, quantity: 1 }]);
  if (P.huile1 && custs[1]) await sell('soir : 3 huiles à crédit (Sahel Logistique)', [{ product: P.huile1, quantity: 3 }], custs[1], 'credit');
  await soft('dépense : petit entretien', async () => expect(await call('POST', '/expenses', {
    category: 'Entretien', amount: 5000, method: 'especes', beneficiary: 'Atelier du quartier', comment: 'Dépense fictive de démonstration',
    responsible_user_id: me.id, client_ref: 'demo-dep-1'
  }), [201], 'dépense'));

  console.log('\n=== Terminé' + (warnings ? ' avec ' + warnings + ' avertissement(s) (⚠ ci-dessus)' : ' sans avertissement') + ' ===');
  console.log('Compte de démonstration :');
  console.log('  Adresse   : ' + API.replace(/\/api$/, '') + '/');
  console.log('  Identifiant : ' + DEMO_LOGIN);
  if (!RESEED) console.log('  Mot de passe : ' + DEMO_PASS + '   (affiché une seule fois : notez-le)');
  console.log('Quart du soir n° ' + (shiftS.number ?? shiftS.id) + ' laissé ouvert. Données de la journée en cours uniquement.');
})().catch(e => { console.error('\n✖ ' + e.message); process.exit(1); });
