'use strict';
// Règlement reçu depuis la fiche client : il solde aussi les factures ouvertes de ce client, de la plus ancienne à la
// plus récente (décision du propriétaire, 2026-12-29). L'argent est déjà enregistré par le règlement client : aucune
// ligne invoice_payments ni mouvement de caisse ici (ils seraient comptés deux fois). Seuls le montant payé et l'état
// de la facture changent, avec une mention sur la facture. À appeler dans la transaction, client déjà verrouillé.
const { fl } = require('./core');

async function settleInvoices(c, { station, customerId, amount, saleId = null }) {
  // Règlement d'une vente précise : seules les factures de cette vente sont concernées.
  const { rows } = await c.query(
    `SELECT id, invoice_no, total_ttc, amount_paid FROM invoices
      WHERE station_id = $1 AND customer_id = $2 AND status IN ('emise','partielle') AND total_ttc - amount_paid > 0.004
        AND ($3::bigint IS NULL OR sale_id = $3 OR fuel_sale_id = $3)
      ORDER BY issued_on NULLS LAST, id FOR UPDATE`, [station, customerId, saleId]);
  let left = fl(amount);
  const done = [];
  for (const i of rows) {
    if (left <= 0.004) break;
    const y = fl(Math.min(left, Number(i.total_ttc) - Number(i.amount_paid)));
    const paid = fl(Number(i.amount_paid) + y);
    await c.query(
      `UPDATE invoices SET amount_paid = $3, status = $4, notes = COALESCE(notes,'') || $5, updated_at = now() WHERE id = $1 AND station_id = $2`,
      [i.id, station, paid, paid >= Number(i.total_ttc) - 0.009 ? 'payee' : 'partielle',
        `\n[Réglé depuis la fiche client] ${y.toLocaleString('fr-FR')} le ${new Date().toLocaleDateString('fr-FR')}`]);
    done.push({ invoice_no: i.invoice_no, amount: y });
    left = fl(left - y);
  }
  return done;
}

module.exports = { settleInvoices };
