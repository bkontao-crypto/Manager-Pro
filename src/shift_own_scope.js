// Compte sans droit de gestion : il ne reçoit que SES chiffres de quart, même s'il peut ouvrir ou clôturer (décision 2026-12-05).
// Module sans dépendance : la base (pool) est passée en paramètre.
async function myEmployeeId(pool, req) {
  const { rows: [e] } = await pool.query('SELECT id FROM employees WHERE user_id = $1 AND station_id = $2 AND deleted_at IS NULL LIMIT 1', [req.user.id, req.sid]);
  return e ? Number(e.id) : null;
}

const mine = (list, empId, userId) => (list || []).filter(a => (empId != null && Number(a.employee_id) === empId) || Number(a.created_by) === Number(userId));

/** Réduit la réponse de GET /shifts/current aux chiffres du compte connecté. Les compteurs restent complets pour qui doit clôturer. */
async function ownCurrent(pool, req, data) {
  const empId = await myEmployeeId(pool, req);
  const { rows } = await pool.query(
    `SELECT sa.id, sa.kind, sa.total, sa.pump_id, d.product_id, p.name AS product, d.amount, d.quantity,
            (SELECT COALESCE(SUM(pm.amount), 0) FROM payments pm WHERE pm.sale_id = sa.id AND pm.method = 'credit') AS credit
       FROM sales sa LEFT JOIN sale_details d ON d.sale_id = sa.id LEFT JOIN products p ON p.id = d.product_id
      WHERE sa.shift_id = $1 AND sa.employee_id = $2 AND sa.status = 'valide'`, [data.id, empId]);
  const sales = new Map(rows.map(x => [x.id, x]));
  const all = [...sales.values()];
  const sum = (l, k) => l.reduce((a, x) => a + Number(x[k] || 0), 0);
  const fuelRows = rows.filter(x => x.kind === 'carburant');
  const shop = all.filter(x => x.kind === 'produits'), credit = all.filter(x => Number(x.credit) > 0);
  const closer = req.user.perms.has('shift.close');
  const me = (data.team || []).filter(t => Number(t.id) === empId);
  const myPumps = new Set(me.flatMap(t => t.pump_ids || []).map(Number));
  const pumps = (data.pumps || []).filter(p => myPumps.has(Number(p.pump_id)) || fuelRows.some(x => Number(x.pump_id) === Number(p.pump_id))).map(p => {
    const l = fuelRows.filter(x => Number(x.pump_id) === Number(p.pump_id));
    const products = [...new Set(l.map(x => x.product_id))].map(id => {
      const k = l.filter(x => x.product_id === id);
      return { product_id: id, name: k[0].product, recette: sum(k, 'amount'), volume: sum(k, 'quantity') };
    });
    return { ...p, recette: sum(l, 'amount'), volume: sum(l, 'quantity'), n: new Set(l.map(x => x.id)).size, products, employees: me.map(t => ({ id: t.id, name: t.name, role: t.role })) };
  });
  const { opening_cash, cash_gap, ...shift } = data;
  const own = l => (l || []).filter(x => empId != null && Number(x.employee_id) === empId);
  return { ...shift, own_scope: true, pumps, sold_products: own(data.sold_products), sold_counts: own(data.sold_counts), debts: own(data.debts),
    counters: closer ? data.counters : (data.counters || []).filter(c => myPumps.has(Number(c.pump_id))),
    team: closer ? (data.team || []).map(t => Number(t.id) === empId ? t : (({ opening_float, ...x }) => x)(t)) : me,
    sales: { n: shop.length, total: sum(shop, 'total') },
    fuel_declared: { n: new Set(fuelRows.map(x => x.id)).size, total: sum(fuelRows, 'amount'), liters: sum(fuelRows, 'quantity') },
    credit: { n: credit.length, total: sum(credit, 'credit') },
    expenses: { n: 0, total: 0 },
    anomalies: mine(data.anomalies, empId, req.user.id) };
}

module.exports = { myEmployeeId, ownCurrent, mine };
