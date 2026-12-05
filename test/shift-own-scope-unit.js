// Un compte sans droit de gestion ne reçoit que ses chiffres. Sans base de données (pool simulé).
const assert = require('assert');
const { ownCurrent } = require('../src/shift_own_scope');
const pool = { query: async q => /^SELECT id FROM employees/.test(q) ? { rows: [{ id: 7 }] }
  : { rows: [{ id: 1, kind: 'carburant', total: 1000, pump_id: 1, product_id: 3, product: 'Super', amount: 1000, quantity: 1.5, credit: 200 }] } };
const data = { id: 9, number: 2, opening_cash: 50000, cash_gap: -10, counters: [{ pump_id: 1 }, { pump_id: 2 }],
  team: [{ id: 7, name: 'A', pump_ids: [1] }, { id: 8, name: 'B', pump_ids: [2] }],
  pumps: [{ pump_id: 1, recette: 9000 }, { pump_id: 2, recette: 8000 }],
  sales: { total: 99 }, expenses: { total: 77 }, credit: { total: 66 }, fuel_declared: { total: 17000 },
  anomalies: [{ employee_id: 7, created_by: 1 }, { employee_id: 8, created_by: 2 }] };
const req = perms => ({ sid: 1, user: { id: 5, perms: new Set(perms) } });
(async () => {
  const o = await ownCurrent(pool, req(['shift.open']), data);
  assert.deepStrictEqual(o.pumps.map(p => [p.pump_id, p.recette]), [[1, 1000]]);
  assert.strictEqual(o.fuel_declared.total, 1000); assert.strictEqual(o.credit.total, 200); assert.strictEqual(o.expenses.total, 0);
  assert(!('opening_cash' in o) && !('cash_gap' in o)); assert.strictEqual(o.team.length, 1); assert.strictEqual(o.counters.length, 1); assert.strictEqual(o.anomalies.length, 1);
  console.log('✓ ouverture seule : uniquement ses chiffres');
  const c = await ownCurrent(pool, req(['shift.close']), data);
  assert.strictEqual(c.counters.length, 2); assert.strictEqual(c.team.length, 2); assert.strictEqual(c.pumps.length, 1); assert.strictEqual(c.expenses.total, 0);
  console.log('✓ clôture : tous les compteurs et l’équipe, mais ses seuls montants');
})().catch(e => { console.error(e); process.exit(1); });
