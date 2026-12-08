'use strict';
/** Créances d'un compte sans droit de gestion : uniquement ce qu'il a vendu (décision du propriétaire 2026-12-08).
 *  $1 = station, $2 = fiche employé du compte (NULL = aucune fiche : rien n'est renvoyé). */
const { myEmployeeId } = require('./shift_own_scope');

const cents = n => Math.round((Number(n) || 0) * 100);

/** Les règlements soldent d'abord les dettes les plus anciennes : le solde du client porte donc sur les plus récentes.
 *  items : dettes d'UN client, de la plus récente à la plus ancienne ({amount, mine}). Renvoie la part due sur mes ventes. */
function myShare(balance, items) {
  let left = Math.max(0, cents(balance)), mine = 0;
  for (const it of items) {
    if (left <= 0) break;
    const x = Math.min(left, cents(it.amount));
    if (it.mine) mine += x;
    left -= x;
  }
  return mine / 100;
}

// Facture « à moi » : à mon nom, ou issue d'une de mes ventes.
const MY_INVOICE = `(i.employee_id = $2 OR EXISTS (SELECT 1 FROM sales ms WHERE ms.id IN (i.sale_id, i.fuel_sale_id) AND ms.employee_id = $2))`;
const OPEN = `i.station_id = $1 AND i.status IN ('emise','partielle') AND i.total_ttc - i.amount_paid > 0`;

async function overview(pool, req) {
  const p = [req.sid, await myEmployeeId(pool, req)];
  const { rows: invoices } = await pool.query(
    `SELECT i.id, i.invoice_no, i.status, to_char(i.issued_on, 'YYYY-MM-DD') AS issued_on, to_char(i.due_date, 'YYYY-MM-DD') AS due_date,
            i.total_ttc, i.amount_paid, i.total_ttc - i.amount_paid AS remaining, i.customer_id, COALESCE(c.name, 'Client de passage') AS customer_name, c.phone,
            CASE WHEN i.due_date IS NOT NULL AND i.due_date < CURRENT_DATE THEN (CURRENT_DATE - i.due_date) ELSE 0 END AS days_late
       FROM invoices i LEFT JOIN customers c ON c.id = i.customer_id
      WHERE ${OPEN} AND ${MY_INVOICE} ORDER BY i.due_date NULLS LAST, i.id LIMIT 500`, p);
  // Toutes les dettes des clients débiteurs (nécessaire à l'imputation) ; seules mes parts sortent du serveur.
  const { rows: debts } = await pool.query(
    `SELECT c.id, c.name, c.phone, c.email, c.balance, d.amount, d.mine
       FROM customers c JOIN (
         SELECT s.customer_id, s.sold_at AS at, SUM(pm.amount) AS amount, (s.employee_id IS NOT DISTINCT FROM $2) AS mine
           FROM sales s JOIN payments pm ON pm.sale_id = s.id AND pm.method = 'credit'
          WHERE s.station_id = $1 AND s.status = 'valide' GROUP BY s.id
         UNION ALL
         SELECT i.customer_id, i.created_at, i.unlinked_amount, (i.employee_id IS NOT DISTINCT FROM $2)
           FROM invoices i WHERE i.station_id = $1 AND i.status <> 'annulee' AND i.unlinked_amount > 0
       ) d ON d.customer_id = c.id
      WHERE c.station_id = $1 AND c.deleted_at IS NULL AND c.balance > 0 ORDER BY c.id, d.at DESC`, p);
  const byClient = new Map();
  for (const x of debts) {
    if (!byClient.has(x.id)) byClient.set(x.id, { c: x, items: [] });
    byClient.get(x.id).items.push({ amount: x.amount, mine: p[1] != null && x.mine });
  }
  const customers = [...byClient.values()].map(({ c, items }) => {
    const due = invoices.filter(i => String(i.customer_id) === String(c.id) && i.due_date).map(i => i.due_date).sort();
    return { id: c.id, name: c.name, phone: c.phone, email: c.email, balance: myShare(c.balance, items), credit_limit: 0, credit_blocked: false, oldest_due: due[0] || null };
  }).filter(c => c.balance > 0).sort((a, b) => b.balance - a.balance);
  return { customers, invoices };
}

/** Règlements de mes ventes et factures, plus ceux que j'ai encaissés moi-même. */
async function payments(pool, req, from, to) {
  const p = [req.sid, await myEmployeeId(pool, req), from, to, req.user.id];
  const { rows: cp } = await pool.query(
    `SELECT p.id, p.paid_at, c.name AS party, p.amount, COALESCE(pm.label, p.method) AS method, NULL::text AS ref
       FROM customer_payments p JOIN customers c ON c.id = p.customer_id LEFT JOIN payment_methods pm ON pm.station_id = c.station_id AND pm.code = p.method
      WHERE c.station_id = $1 AND p.paid_at >= $3::date AND p.paid_at < $4::date + 1
        AND (p.created_by = $5 OR EXISTS (SELECT 1 FROM sales ms WHERE ms.id = p.sale_id AND ms.employee_id = $2))`, p);
  const { rows: ip } = await pool.query(
    `SELECT ip.id, ip.paid_at, COALESCE(c.name, 'Client de passage') AS party, ip.amount, COALESCE(pm.label, ip.method) AS method, i.invoice_no AS ref
       FROM invoice_payments ip JOIN invoices i ON i.id = ip.invoice_id LEFT JOIN customers c ON c.id = i.customer_id
       LEFT JOIN payment_methods pm ON pm.station_id = ip.station_id AND pm.code = ip.method
      WHERE ip.station_id = $1 AND ip.paid_at >= $3::date AND ip.paid_at < $4::date + 1 AND (ip.created_by = $5 OR ${MY_INVOICE})`, p);
  return cp.concat(ip);
}

/** Clients à relancer sur mes factures échues ; historique limité à mes propres relances. */
async function reminders(pool, req) {
  const p = [req.sid, await myEmployeeId(pool, req)];
  const { rows: pending } = await pool.query(
    `SELECT x.customer_id, x.name, x.phone, x.email, COUNT(*)::int AS invoices, SUM(x.remaining) AS due, MAX(x.late)::int AS max_late, MAX(x.last_rem) AS last_reminder
       FROM (SELECT i.customer_id, c.name, c.phone, c.email, i.total_ttc - i.amount_paid AS remaining, (CURRENT_DATE - i.due_date) AS late,
               (SELECT MAX(r.created_at) FROM payment_reminders r WHERE r.station_id = i.station_id AND r.customer_id = i.customer_id) AS last_rem
             FROM invoices i JOIN customers c ON c.id = i.customer_id
             WHERE ${OPEN} AND i.due_date < CURRENT_DATE AND ${MY_INVOICE}) x
      GROUP BY x.customer_id, x.name, x.phone, x.email
     HAVING MAX(x.last_rem) IS NULL OR MAX(x.last_rem) < now() - interval '7 days'
      ORDER BY max_late DESC`, p);
  const { rows: history } = await pool.query(
    `SELECT r.id, r.created_at, r.channel, r.amount, r.message, c.name AS customer, u.login
       FROM payment_reminders r JOIN customers c ON c.id = r.customer_id LEFT JOIN users u ON u.id = r.created_by
      WHERE r.station_id = $1 AND r.created_by = $2 ORDER BY r.created_at DESC LIMIT 100`, [req.sid, req.user.id]);
  return { pending, history };
}

module.exports = { myShare, overview, payments, reminders };
