'use strict';
// Phase 3 : les écrans principaux (tableau de bord, ventes, caisse) sont internationalisés.
//
// Le test extrait les fonctions de rendu RÉELLES de public/app.js (vDash, vVentes,
// vCaisse) et les exécute dans un bac à sable avec des données factices et l'API
// stubbée. Il vérifie ensuite le HTML produit en FR et en EN :
//   - en FR, les libellés français d'origine sont toujours là (aucune régression) ;
//   - en EN, les libellés anglais apparaissent et les français ont disparu ;
//   - aucune clé i18n brute (ex. « kpi_revenue ») ne fuit à l'écran ;
//   - les valeurs stockées (statuts, types de mouvement) ne sont pas modifiées.
//
// Usage : node test/screens-i18n-static.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM } = require('jsdom');

const root = path.join(__dirname, '..');
const appSrc = fs.readFileSync(path.join(root, 'public', 'app.js'), 'utf8');
const i18nSrc = fs.readFileSync(path.join(root, 'public', 'i18n.js'), 'utf8');

let n = 0;
const checks = [];
const check = (label, fn) => { checks.push([label, fn]); };

// --- Extraction d'un bloc source par équilibrage des accolades ---------------------
function extractBlock(src, startIdx) {
  // startIdx pointe sur le premier '{' ou '(' du bloc
  const open = src[startIdx];
  const close = open === '{' ? '}' : ')';
  let depth = 0, i = startIdx, inStr = null, inTpl = 0, inLine = false, inBlock = false;
  for (; i < src.length; i++) {
    const c = src[i], p = src[i - 1];
    if (inLine) { if (c === '\n') inLine = false; continue; }
    if (inBlock) { if (c === '/' && p === '*') { inBlock = false; i++; } continue; }
    if (inStr) { if (c === '\\') { i++; continue; } if (c === inStr) inStr = null; continue; }
    if (c === '/' && src[i + 1] === '/') { inLine = true; i++; continue; }
    if (c === '/' && src[i + 1] === '*') { inBlock = true; i++; continue; }
    if (c === '"' || c === "'") { inStr = c; continue; }
    if (c === '`') { inTpl++; continue; }
    if (c === '{' || c === '(' || c === '[') depth++;
    else if (c === '}' || c === ')' || c === ']') { depth--; if (depth === 0) return src.slice(startIdx, i + 1); }
  }
  throw new Error('bloc non fermé');
}

function grabFunction(name) {
  const re = new RegExp('(?:async\\s+)?function\\s+' + name + '\\s*\\(', 'g');
  const m = re.exec(appSrc);
  if (!m) throw new Error('fonction introuvable : ' + name);
  const parenIdx = appSrc.indexOf('(', m.index);
  const params = extractBlock(appSrc, parenIdx);
  const braceIdx = appSrc.indexOf('{', parenIdx + params.length);
  const body = extractBlock(appSrc, braceIdx);
  return 'async function ' + name + params + ' ' + body;
}

function grabConst(name) {
  const re = new RegExp('const\\s+' + name + '\\s*=', 'g');
  const m = re.exec(appSrc);
  if (!m) throw new Error('const introuvable : ' + name);
  const start = m.index + m[0].length;
  // jusqu'au ';' de fin de déclaration, en respectant les chaînes
  let i = start, inStr = null, depth = 0;
  for (; i < appSrc.length; i++) {
    const c = appSrc[i];
    if (inStr) { if (c === '\\') { i++; continue; } if (c === inStr) inStr = null; continue; }
    if (c === '"' || c === "'" || c === '`') { inStr = c; continue; }
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    else if (c === ';' && depth === 0) break;
  }
  return 'const ' + name + ' =' + appSrc.slice(start, i) + ';';
}

// --- Chargement d'i18n.js dans un DOM ---------------------------------------------
function loadI18n(lang) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://x.test/' });
  const { window } = dom;
  window.localStorage.setItem('smp-lang', lang);
  Object.defineProperty(window.navigator, 'language', { value: 'fr-FR', configurable: true });
  const body = i18nSrc.replace(/^export (const|function) /gm, '$1 ')
    + '\n;return { DICT, t, tf, setLang, getLang, available, locale };';
  const factory = new window.Function('window', 'document', 'localStorage', 'navigator', 'CustomEvent', body);
  return factory(window, window.document, window.localStorage, window.navigator, window.CustomEvent);
}

// --- Bac à sable : rendu réel d'un écran ------------------------------------------
const HELPERS = ['tr', 'stTr', 'STATUS_FR', 'STATUS_KEY', 'hb', 'cashKindLabel',
  'CASH_KIND_KEY', 'CASH_KIND_FR', 'T'];

// `esc`, `fl`, `nfr`, `f`, `dt`, `loc` sont déclarés dans une ligne `const a = …, b = …`
// (non extractible par grabConst) : on les redéfinit à l'identique ici.
const PRELUDE = `
const esc = s => String(s ?? '').replace(/[&<>\"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;' }[c]));
const fl = n => Math.round((+n || 0) * 100) / 100;
const loc = () => (typeof I18N !== 'undefined' ? I18N.locale() : 'fr-FR');
const nfr = (n, max) => new Intl.NumberFormat(loc(), { maximumFractionDigits: max }).format(+n || 0).replace(/^-/, '−');
const f = n => nfr(fl(n), 2) + ' ' + CUR;
const dt = t => t ? new Date(t).toLocaleString(loc(), { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
`;

// `range` est une déclaration de fonction (pas un const) : on l'extrait à part.
function grabRange() {
  const m = /function\s+range\s*\(/.exec(appSrc);
  if (!m) throw new Error('range introuvable');
  const parenIdx = appSrc.indexOf('(', m.index);
  const params = extractBlock(appSrc, parenIdx);
  const braceIdx = appSrc.indexOf('{', parenIdx + params.length);
  return 'function range' + params + ' ' + extractBlock(appSrc, braceIdx);
}

function renderScreen(fnName, lang, data) {
  const api = loadI18n(lang);
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://x.test/' });
  const { window } = dom;
  window.tf = api.tf;
  window.t = api.t;
  window.I18N = { t: api.t, tf: api.tf, getLang: api.getLang, setLang: api.setLang, locale: api.locale };

  const parts = PRELUDE + HELPERS.map(grabConst).join('\n') + '\n' + grabRange();
  const fn = grabFunction(fnName);
  const src = parts + '\n' + fn + '\n;return ' + fnName + ';';

  const G = async (url) => {
    if (url.startsWith('/dashboard/daily')) return data.daily;
    if (url.startsWith('/dashboard/pilotage')) return data.pilot;
    if (url.startsWith('/dashboard')) return data.dash;
    if (url.startsWith('/sales')) return data.sales;
    if (url.startsWith('/shifts/current')) return data.shift;
    if (url.startsWith('/cash/registers')) return data.registers;
    if (url.startsWith('/cash/movements')) return data.movements;
    return [];
  };
  const factory = new window.Function('window', 'document', 'G', 'can', 'ME', 'CUR', 'P', 'CA', 'CB',
    'RT', 'Chart', 'chartTask', 'billFromSale', 'setTimeout', 'Intl', 'Date', 'Math', 'JSON', 'String', 'Number', 'Array', 'Object',
    src);
  const run = factory(window, window.document, G, () => true,
    { id: 1, is_global: false }, 'FCFA', 'today', '', '',
    null, function () {}, (f) => f(), (f) => f(), function () {}, Intl, Date, Math, JSON, String, Number, Array, Object);
  return run();
}

const DATA = {
  dash: {
    revenue: 1250000, fuel_revenue: 900000, product_revenue: 350000, expenses: 210000,
    gross_margin: 180000, margin_reliable: false, margin_pct_label: '14,4 %',
    operating_result: 1040000, cash_balance: 480000,
    open_shift: { number: 12, kind: 'jour' },
    receivables: 45000, payables: 12000, connected_users: 3,
    fuel_by_product: [{ name: 'Gasoil', amount: 600000, liters: 1200 }],
    payments_by_method: [{ method: 'Espèces', amount: 800000 }],
    low_stock: [{ name: 'Huile 5W30', quantity: 4, min_stock: 10 }]
  },
  daily: [{ day: '2026-12-01', revenue: 100000 }, { day: '2026-12-02', revenue: 150000 }],
  pilot: {
    period: { previous_from: '2026-11-01', previous_to: '2026-11-30' },
    kpis: {
      revenue: { change_pct: 12.5 }, expenses: { change_pct: null },
      fuel_liters: 1200.5, product_sales_count: 34, cash_gaps: 1, hr_alerts: 2
    },
    actions: [{ level: 'critical', label: 'Écart de caisse', advice: 'Vérifier le quart 12' }],
    note: 'Contrôles disponibles : caisse, stock, RH.'
  },
  sales: [
    { id: 1, invoice_no: 'F-001', shift_id: 12, kind: 'carburant', input_mode: 'litres', sold_at: '2026-12-07T10:00:00Z', total: 25000, status: 'valide' },
    { id: 2, invoice_no: 'F-002', shift_id: 12, kind: 'produit', sold_at: '2026-12-07T11:00:00Z', total: 5000, status: 'annule' }
  ],
  shift: { number: 12 },
  registers: [{ name: 'Caisse principale', balance: 480000 }],
  movements: [
    { created_at: '2026-12-07T09:00:00Z', kind: 'encaissement', label: 'Vente carburant', amount: 25000 },
    { created_at: '2026-12-07T12:00:00Z', kind: 'depot_bancaire', label: 'Dépôt', amount: 100000 }
  ]
};

// --- 1. Tableau de bord -----------------------------------------------------------
check('tableau de bord FR : libellés français d\'origine conservés', async () => {
  const html = await renderScreen('vDash', 'fr', DATA);
  for (const t of ["Aujourd'hui", 'Hier', 'Semaine', 'Mois', 'Trimestre', 'Année',
    'Période personnalisée', "Chiffre d'affaires", 'Ventes carburant', 'Ventes produits',
    'Dépenses', 'CA moins dépenses', 'Marge brute', '(partielle)', 'Taux de marge brute',
    'Résultat de gestion', 'Caisse', 'Quart ouvert', 'Créances clients', 'Dettes fournisseurs',
    'Utilisateurs connectés', 'Centre de pilotage', 'Actions prioritaires',
    'Carburant par produit', 'Encaissements par mode', 'Stock sous le seuil', 'seuil']) {
    assert.ok(html.includes(t), 'libellé FR manquant : ' + t);
  }
});

check('tableau de bord EN : libellés anglais et plus de français', async () => {
  const html = await renderScreen('vDash', 'en', DATA);
  for (const t of ['Today', 'Yesterday', 'Week', 'Month', 'Quarter', 'Year', 'Custom period',
    'Revenue', 'Fuel sales', 'Product sales', 'Expenses', 'Revenue minus expenses',
    'Gross margin', '(partial)', 'Gross margin rate', 'Operating result', 'Cash', 'Open shift',
    'Customer receivables', 'Supplier payables', 'Connected users', 'Management cockpit',
    'Priority actions', 'Fuel by product', 'Payments by method', 'Stock below threshold',
    'threshold']) {
    assert.ok(html.includes(t), 'libellé EN manquant : ' + t);
  }
  for (const t of ["Aujourd'hui", 'Semaine', "Chiffre d'affaires", 'Centre de pilotage',
    'Actions prioritaires', 'Stock sous le seuil']) {
    assert.ok(!html.includes(t), 'libellé FR encore présent en EN : ' + t);
  }
});

check('tableau de bord : le numéro de quart est interpolé dans les deux langues', async () => {
  assert.ok((await renderScreen('vDash', 'fr', DATA)).includes('N° 12'), 'FR : N° 12');
  assert.ok((await renderScreen('vDash', 'en', DATA)).includes('No. 12'), 'EN : No. 12');
});

check('tableau de bord : la période de comparaison est interpolée', async () => {
  const fr = await renderScreen('vDash', 'fr', DATA);
  assert.ok(fr.includes('2026-11-01') && fr.includes('2026-11-30'), 'dates de référence');
  assert.ok(fr.includes('Référence indisponible'), 'variation sans référence');
  assert.ok((await renderScreen('vDash', 'en', DATA)).includes('Reference unavailable'), 'EN');
});

// --- 2. Ventes --------------------------------------------------------------------
check('ventes FR : barre d\'actions, colonnes et statuts traduits', async () => {
  const html = await renderScreen('vVentes', 'fr', DATA);
  for (const t of ['Nouvelle vente', 'Produit', 'Carburant', 'Dépense', 'Vente par scan',
    'Quart N° 12', '(En cours…)', 'Facture', 'Quart', 'Type', 'Date', 'Total', 'Statut',
    'Carburant (litres)', 'Produits', 'Validé', 'Annulé', 'Annuler', 'Facturer']) {
    assert.ok(html.includes(t), 'libellé FR manquant : ' + t);
  }
});

check('ventes EN : libellés anglais et plus de français', async () => {
  const html = await renderScreen('vVentes', 'en', DATA);
  for (const t of ['New sale', 'Product', 'Fuel', 'Expense', 'Scan sale', 'Shift No. 12',
    '(In progress…)', 'Invoice', 'Shift', 'Type', 'Date', 'Total', 'Status',
    'Fuel (litres)', 'Products', 'Validated', 'Cancelled', 'Cancel']) {
    assert.ok(html.includes(t), 'libellé EN manquant : ' + t);
  }
  for (const t of ['Nouvelle vente', 'Vente par scan', 'Validé', 'Annulé', 'Quart N°']) {
    assert.ok(!html.includes(t), 'libellé FR encore présent en EN : ' + t);
  }
});

check('ventes : aucun quart ouvert est traduit', async () => {
  const d = { ...DATA, shift: null };
  assert.ok((await renderScreen('vVentes', 'fr', d)).includes('Aucun quart ouvert'), 'FR');
  assert.ok((await renderScreen('vVentes', 'en', d)).includes('No open shift'), 'EN');
});

// --- 3. Caisse --------------------------------------------------------------------
check('caisse FR : actions, colonnes et types de mouvement traduits', async () => {
  const html = await renderScreen('vCaisse', 'fr', DATA);
  for (const t of ['Nouvelle dépense', 'Mouvement de caisse', 'Date', 'Type', 'Libellé',
    'Montant', 'Encaissement', 'Dépôt bancaire']) {
    assert.ok(html.includes(t), 'libellé FR manquant : ' + t);
  }
});

check('caisse EN : libellés anglais et plus de français', async () => {
  const html = await renderScreen('vCaisse', 'en', DATA);
  for (const t of ['New expense', 'Cash movement', 'Date', 'Type', 'Label', 'Amount',
    'Cash in', 'Bank deposit']) {
    assert.ok(html.includes(t), 'libellé EN manquant : ' + t);
  }
  for (const t of ['Nouvelle dépense', 'Mouvement de caisse', 'Libellé', 'Encaissement']) {
    assert.ok(!html.includes(t), 'libellé FR encore présent en EN : ' + t);
  }
});

// --- 4. Garanties transverses -----------------------------------------------------
check('aucune clé i18n brute ne fuit dans le HTML rendu (FR et EN)', async () => {
  const keyRe = /\b(?:kpi|period|pilot|chart|sales|col|status|cash|expense|nav|profile)_[a-z0-9_]+\b/;
  for (const lang of ['fr', 'en']) {
    for (const fn of ['vDash', 'vVentes', 'vCaisse']) {
      const html = await renderScreen(fn, lang, DATA);
      const m = html.match(keyRe);
      assert.ok(!m, fn + ' (' + lang + ') : clé brute affichée → ' + (m && m[0]));
    }
  }
});

check('les valeurs stockées ne sont pas modifiées par la traduction', async () => {
  // stTr / cashKindLabel ne servent qu'à l'affichage : les fonctions d'écriture
  // reçoivent toujours les valeurs d'origine ('valide', 'depot_bancaire'…).
  assert.match(appSrc, /const stTr = s => \{/);
  assert.match(appSrc, /const cashKindLabel = k =>/);
  assert.ok(!/STATUS_FR\s*=\s*\{[^}]*Validated/.test(appSrc), 'STATUS_FR reste la table française');
});

check('les trois écrans utilisent tr() et non des libellés codés en dur', async () => {
  for (const fn of ['vDash', 'vVentes', 'vCaisse']) {
    const body = grabFunction(fn);
    const calls = (body.match(/tr\('/g) || []).length;
    assert.ok(calls >= 5, fn + ' : seulement ' + calls + ' appels à tr()');
  }
});

(async () => {
  for (const [label, fn] of checks) {
    await fn();
    n++;
    console.log('✔ ' + label);
  }
  console.log('\n' + n + '/' + n + ' contrôles réussis.');
})().catch(e => { console.error('\n✘ ' + e.message); process.exit(1); });
