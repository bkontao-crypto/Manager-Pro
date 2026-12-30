'use strict';
// Rattachement des ventes carburant aux employés (quart partagé) + gabarit du message individuel de fin de quart. Sans base de données.
const assert = require('assert');
const { resolveFuelSaleEmployee, checkFuelSalesAttribution, SaleAttributionError } = require('../src/shift_sales_check');
const { individualMessage } = require('../src/shift_message');
let n = 0; const check = (l, f) => { f(); n++; console.log('✓ ' + l); };
const names = new Map([[1, 'Kontao Amadou'], [2, 'Traoré Fanta']]);
const thr = (fn, re) => assert.throws(fn, e => e instanceof SaleAttributionError && re.test(e.message));

check('la pompe fait foi : sans employé demandé → responsable de la pompe, même si l\'utilisateur connecté est un autre employé', () =>
  assert.strictEqual(resolveFuelSaleEmployee({ owners: [2], bodyEmpId: null, userEmpId: 1, pumpName: 'Pompe 2', names }), 2));
check('employé demandé = responsable : accepté', () => assert.strictEqual(resolveFuelSaleEmployee({ owners: [2], bodyEmpId: 2, userEmpId: 1, names }), 2));
check('BUG signalé : vente demandée au nom de l\'employé 1 sur la pompe de l\'employé 2 → refusée (409) avec les deux noms', () =>
  thr(() => resolveFuelSaleEmployee({ owners: [2], bodyEmpId: 1, userEmpId: 1, pumpName: 'Pompe 2', names }), /Pompe 2.*Traoré Fanta.*Kontao Amadou/));
check('pompe sans responsable : repli historique (demandé, puis utilisateur)', () => {
  assert.strictEqual(resolveFuelSaleEmployee({ owners: [], bodyEmpId: 2, userEmpId: 1, names }), 2);
  assert.strictEqual(resolveFuelSaleEmployee({ owners: [], bodyEmpId: null, userEmpId: 1, names }), 1);
  assert.strictEqual(resolveFuelSaleEmployee({ owners: [], bodyEmpId: null, userEmpId: null, names }), null);
});
check('pompe partagée par deux employés : choix explicite et valide exigé', () => {
  thr(() => resolveFuelSaleEmployee({ owners: [1, 2], bodyEmpId: null, names }), /partagée/);
  thr(() => resolveFuelSaleEmployee({ owners: [1, 2], bodyEmpId: 3, names }), /pas responsable/);
  assert.strictEqual(resolveFuelSaleEmployee({ owners: [1, 2, 2], bodyEmpId: 2, names }), 2);
});
check('fermeture : détecte les ventes mal rattachées et propose le responsable de la pompe', () => {
  const owners = new Map([[10, new Set([1])], [20, new Set([2])]]);
  const r = checkFuelSalesAttribution([
    { id: 1, pump_id: 10, employee_id: 1, total: 100 },   // correcte
    { id: 2, pump_id: 20, employee_id: 1, total: 58150 }, // mal rattachée
    { id: 3, pump_id: 20, employee_id: null, total: 500 }, // sans employé
    { id: 4, pump_id: 30, employee_id: 1, total: 900 },   // pompe sans responsable : ignorée
    { id: 5, pump_id: null, employee_id: 2, total: 50 }   // sans pompe : ignorée
  ], owners);
  assert.strictEqual(r.checked, 3); assert.deepStrictEqual(r.fixes.map(x => [x.sale_id, x.from, x.to]), [[2, 1, 2], [3, null, 2]]); assert.strictEqual(r.ambiguous.length, 0);
});
check('fermeture : tout est correct → aucune correction', () => assert.strictEqual(checkFuelSalesAttribution([{ id: 1, pump_id: 10, employee_id: 1, total: 1 }], new Map([[10, [1]]])).fixes.length, 0));

const shift = { number: 1, kind: 'personnalise', opened_at: '2026-11-08T00:53:00Z', closed_at: '2026-11-08T01:03:00Z' };
const mine = { employee_id: 1, name: 'Kontao Amadou', pumps: ['Pompe 1'], fuel_amount: 58150, fuel_liters: 62, declared_fuel: 43750, undeclared: 14400, non_cash: { mobile_money: 0, card: 0, credit: 0 },
  expected_cash: 78150, counted_cash: 50000, cash_gap: -28150, stock_gaps: [{ product: 'Essence', amount: -4.71 }, { product: 'Gasoil', amount: -40 }] };
const EXPECTED = `📊 FIN DE QUART – STATION HALIMATOU SERVICE
📅 Date : 08/11/2026
🔖 Rapport N° : 000001
🕘 Quart : Personnalisé (00h53 – 01h03)
👤 Employé : Kontao Amadou
━━━━━━━━━━━━━━
⛽ VENTES
• Carburant : 58 150 FCFA
➡️ Total : 58 150 FCFA
💳 PAIEMENTS
• Espèces : 14 400 FCFA
• Mobile Money : 0 FCFA
• Carte : 0 FCFA
• Crédit : 0 FCFA
➡️ Total : 14 400 FCFA
💰 CAISSE
• Théorique : 78 150 FCFA
• Comptée : 50 000 FCFA
🔴 Déficit : 28 150 FCFA
⚠️ ALERTES
• Écart de caisse à vérifier.
• Écart de stock Essence : -4,71.
• Écart de stock Gasoil : -40.
✍️ Clôturé par : non disponible
🕒 Heure : 01h03
━━━━━━━━━━━━━━
FIN DU RAPPORT 📄`;
check('message individuel : format court « FIN DE QUART » (caractère pour caractère)', () => {
  assert.strictEqual(individualMessage({ stationName: 'Station Halimatou Service', shift, mine }), EXPECTED);
});
check('message : caisse équilibrée, aucune alerte', () => {
  const m = individualMessage({ stationName: 'X', shift, mine: { ...mine, cash_gap: 0, stock_gaps: [] } });
  assert.match(m, /🟢 Caisse équilibrée/); assert.match(m, /• Aucune alerte\./); assert.ok(!m.includes('OBSERVATION'));
});
check('message : excédent, paiements saisis, anomalie propre et vente réattribuée', () => {
  const m = individualMessage({ stationName: 'X', shift, mine: { ...mine, cash_gap: 1000, stock_gaps: [] },
    sales: { other: 2000, byMethod: [{ method: 'especes', amount: 43750 }, { method: 'mobile_money', amount: 2000 }] },
    anomalies: [{ kind: 'autre', description: 'Pompe en panne 10 min', employee_id: 1 }, { kind: 'ecart_caisse', description: 'doublon', employee_id: 1 }, { kind: 'autre', description: 'Autre employé', employee_id: 2 }],
    fixes: [{ total: 5000, from: 'Traoré Fanta', to: 'Kontao Amadou' }], justification: 'Monnaie' });
  assert.match(m, /🟠 Excédent : 1 000 FCFA/); assert.match(m, /Autres produits : 2 000 FCFA\n➡️ Total : 60 150 FCFA/);
  assert.match(m, /Crédit : 0 FCFA\n➡️ Total : 60 150 FCFA/); assert.match(m, /Pompe en panne 10 min\./); assert.match(m, /réattribuée à vous/); assert.match(m, /Justification : Monnaie/);
  assert.ok(!m.includes('doublon') && !m.includes('Autre employé'));
});
check('unités : un écart de stock n\'est jamais exprimé en FCFA', () => {
  const m = individualMessage({ stationName: 'X', shift, mine: { ...mine, stock_gaps: [{ product: 'Essence ', amount: -4.707 }] } });
  assert.ok(m.includes('• Écart de stock Essence : -4,71.') && !m.includes('-4,707'));
});
console.log(`\n${n} contrôles réussis.`);
