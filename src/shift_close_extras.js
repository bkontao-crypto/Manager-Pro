// Données d'affichage de la clôture : détail des produits et dépenses, stocks disponibles, progrès des employés.
// Aucun calcul de caisse, de stock ou d'écart n'est modifié ici (lecture seule).
const { fl, f3 } = require('./core');
const HISTORY = 5; // nombre de quarts précédents servant de référence à chaque employé

async function closeData(db, stationId, shiftId) {
  const { rows: products } = await db.query(
    `SELECT pr.id AS product_id, pr.name AS product, pr.unit, pr.product_type, pr.brand, pr.pack_format, cat.label AS category,
            SUM(d.quantity) AS quantity, SUM(d.amount) AS amount
       FROM sale_details d JOIN sales sa ON sa.id = d.sale_id JOIN products pr ON pr.id = d.product_id JOIN categories cat ON cat.id = pr.category_id
      WHERE sa.shift_id = $1 AND sa.station_id = $2 AND sa.status = 'valide' AND sa.kind = 'produits'
      GROUP BY pr.id, cat.label ORDER BY cat.label, pr.name`, [shiftId, stationId]);
  const { rows: expenses } = await db.query(
    `SELECT e.category, e.amount, e.method, e.comment, e.beneficiary, (COALESCE(e.receipt_url, '') <> '') AS has_receipt,
            COALESCE(NULLIF(TRIM(CONCAT_WS(' ', re.first_name, re.last_name)), ''), NULLIF(TRIM(CONCAT_WS(' ', emp.first_name, emp.last_name)), ''), u.login) AS responsible
       FROM expenses e LEFT JOIN users u ON u.id = e.responsible_user_id
       LEFT JOIN employees emp ON emp.user_id = u.id AND emp.station_id = e.station_id AND emp.deleted_at IS NULL
       LEFT JOIN employees re ON re.id = e.responsible_employee_id
      WHERE e.shift_id = $1 AND e.station_id = $2 AND e.deleted_at IS NULL ORDER BY e.id`, [shiftId, stationId]);
  const { rows: unassigned } = await db.query(
    `SELECT COALESCE(pu.name, '—') AS pump, COALESCE(NULLIF(TRIM(u.full_name), ''), u.login) AS seller,
            COUNT(DISTINCT sa.id)::int AS sales, SUM(d.quantity) AS liters, SUM(d.amount) AS amount
       FROM sales sa JOIN users u ON u.id = sa.sold_by_user_id JOIN sale_details d ON d.sale_id = sa.id LEFT JOIN pumps pu ON pu.id = sa.pump_id
      WHERE sa.shift_id = $1 AND sa.station_id = $2 AND sa.status = 'valide' AND sa.employee_id IS NULL
      GROUP BY 1, 2 ORDER BY 1, 2`, [shiftId, stationId]);
  // Dettes déjà enregistrées par les ventes à crédit du quart : affichées à la clôture, jamais à ressaisir.
  const { rows: debts } = await db.query(
    `SELECT cu.name AS customer, to_char(sa.payment_due_date, 'YYYY-MM-DD') AS due_date, SUM(p.amount) AS amount
       FROM payments p JOIN sales sa ON sa.id = p.sale_id JOIN customers cu ON cu.id = sa.customer_id
       LEFT JOIN payment_methods pm ON pm.station_id = sa.station_id AND pm.code = p.method
      WHERE sa.shift_id = $1 AND sa.station_id = $2 AND sa.status = 'valide' AND COALESCE(pm.kind::text, p.method) = 'credit'
      GROUP BY cu.id, cu.name, sa.payment_due_date ORDER BY cu.name, sa.payment_due_date`, [shiftId, stationId]);
  return {
    debts: debts.map(x => ({ ...x, amount: fl(x.amount) })),
    unassigned: unassigned.map(x => ({ ...x, liters: Number(x.liters), amount: fl(x.amount) })),
    products: products.map(x => ({ ...x, quantity: Number(x.quantity), amount: fl(x.amount) })),
    expenses: expenses.map(x => ({ ...x, amount: fl(x.amount), comment: x.comment || '', responsible: x.responsible || '—' })),
  };
}

const average = a => a.reduce((s, v) => s + v, 0) / a.length;

async function performance(db, stationId, shiftId, openedAt, employees) {
  if (!employees.length) return [];
  const { rows: past } = await db.query(
    `SELECT r.shift_id, r.content->'employees' AS employees
       FROM reports r JOIN shifts sh ON sh.id = r.shift_id
      WHERE r.station_id = $1 AND r.kind = 'quart' AND sh.station_id = $1 AND sh.status = 'ferme' AND sh.id <> $2 AND sh.opened_at < $3
      ORDER BY sh.opened_at DESC, r.id DESC LIMIT 100`, [stationId, shiftId, openedAt]);
  const ids = [shiftId, ...past.map(p => p.shift_id)];
  const { rows: shop } = await db.query(
    `SELECT shift_id, employee_id, SUM(total) AS t FROM sales
      WHERE station_id = $1 AND shift_id = ANY($2) AND kind = 'produits' AND status = 'valide' AND employee_id IS NOT NULL
      GROUP BY shift_id, employee_id`, [stationId, ids]);
  const shopOf = (s, e) => Number((shop.find(x => Number(x.shift_id) === Number(s) && Number(x.employee_id) === Number(e)) || {}).t || 0);
  return employees.map(e => {
    const seen = new Set(), history = [];
    for (const p of past) {
      if (history.length >= HISTORY) break;
      if (seen.has(p.shift_id)) continue; seen.add(p.shift_id);
      const me = (p.employees || []).find(x => Number(x.employee_id) === Number(e.employee_id));
      if (me) history.push({ liters: Number(me.fuel_liters) || 0, sales: (Number(me.fuel_amount) || 0) + shopOf(p.shift_id, e.employee_id) });
    }
    return {
      employee_id: e.employee_id, name: e.name, liters: f3(e.fuel_liters || 0), sales: fl((e.fuel_amount || 0) + shopOf(shiftId, e.employee_id)),
      previous_shifts: history.length,
      avg_liters: history.length ? f3(average(history.map(h => h.liters))) : null,
      avg_sales: history.length ? fl(average(history.map(h => h.sales))) : null,
    };
  });
}

// Complète le rapport de quart (dans la transaction de clôture, après les mouvements de stock).
async function enrichReport(db, stationId, shift, report, stockCounts) {
  const data = await closeData(db, stationId, shift.id);
  report.unassigned_sales = data.unassigned;
  report.product_sales = data.products;
  report.expense_details = data.expenses;
  report.debts = data.debts;
  const { rows: stock } = await db.query(
    `SELECT p.id AS product_id, p.name AS product, p.unit, p.product_type, p.brand, p.pack_format, p.min_stock, cat.label AS category, COALESCE(st.quantity, 0) AS quantity
       FROM products p JOIN categories cat ON cat.id = p.category_id LEFT JOIN stock st ON st.product_id = p.id
      WHERE p.station_id = $1 AND p.deleted_at IS NULL AND p.active ORDER BY cat.label, p.name`, [stationId]);
  report.stock_available = stock.map(x => ({ ...x, quantity: Number(x.quantity), min_stock: Number(x.min_stock) || 0,
    counted: stockCounts.some(c => Number(c.product_id) === Number(x.product_id)) }));
  report.performance = await performance(db, stationId, shift.id, shift.opened_at, report.employees || []);
}

module.exports = { closeData, enrichReport };
