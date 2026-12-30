// Annulation du quart en cours : tout ce qui a été saisi dans le quart (ventes, dépenses, leurs paiements)
// est annulé dans la même transaction. Rien n'est supprimé : le quart reste dans l'historique (« annule »).
// Les opérations indépendantes du quart (dépôt en banque, avance, règlement d'une dette…) sont conservées.
const { fl, HttpError, audit, cashMove } = require('./core');
const { cancelSale } = require('./operations');

async function cancelShift(c, req, shiftId, reason) {
  await c.query('SELECT id FROM stations WHERE id = $1 FOR UPDATE', [req.sid]); // même verrou que l'ouverture
  const { rows: [sh] } = await c.query('SELECT * FROM shifts WHERE id = $1 AND station_id = $2 FOR UPDATE', [shiftId, req.sid]);
  if (!sh) throw new HttpError(404, 'Quart introuvable');
  if (sh.status !== 'ouvert') throw new HttpError(409, 'Seul le quart en cours peut être annulé');

  // Une facture a ses propres règles d'annulation : elle doit être annulée d'abord.
  const { rows: inv } = await c.query(
    `SELECT invoice_no FROM invoices i WHERE i.station_id = $1 AND i.status <> 'annulee'
       AND (i.shift_id = $2 OR EXISTS (SELECT 1 FROM sales s WHERE s.shift_id = $2 AND s.status = 'valide' AND s.id IN (i.sale_id, i.fuel_sale_id)))
     ORDER BY i.id`, [req.sid, sh.id]);
  if (inv.length) throw new HttpError(409, 'Annulez d’abord les factures de ce quart : ' + inv.map(x => x.invoice_no || '(brouillon)').join(', '));

  const why = `Quart N° ${sh.number} annulé : ${reason}`;

  // 1. Dépenses (en premier : l'argent revient dans la caisse avant de retirer les ventes).
  // Le salaire d'un bulletin payé reste une dépense : le paiement n'est pas annulé avec le quart. On le reconnaît à son
  // libellé « Bulletin N° » et à l'absence de mouvement d'argent rattaché à la dépense (il est rattaché au bulletin).
  const { rows: exp } = await c.query(
    `UPDATE expenses e SET deleted_at = now() WHERE e.shift_id = $1 AND e.station_id = $2 AND e.deleted_at IS NULL
        AND NOT (e.category = 'Salaires'
          AND EXISTS (SELECT 1 FROM payslips p WHERE p.station_id = e.station_id AND p.status = 'paye' AND e.comment = 'Bulletin ' || p.number)
          AND NOT EXISTS (SELECT 1 FROM cash_movements m WHERE m.ref_table = 'expenses' AND m.ref_id = e.id)
          AND NOT EXISTS (SELECT 1 FROM money_movements m WHERE m.ref_table = 'expenses' AND m.ref_id = e.id))
      RETURNING e.id, e.amount`, [sh.id, req.sid]);
  const expIds = exp.map(e => e.id);
  if (expIds.length) {
    const { rows: cash } = await c.query(
      `SELECT cash_register_id AS reg, ref_id, SUM(amount) AS net FROM cash_movements
        WHERE ref_table = 'expenses' AND ref_id = ANY($1::bigint[]) GROUP BY 1, 2 HAVING SUM(amount) <> 0`, [expIds]);
    for (const m of cash) await cashMove(c, { reg: m.reg, shift: sh.id, kind: m.net < 0 ? 'encaissement' : 'decaissement', amount: -m.net, label: why, ref: ['expenses', m.ref_id], by: req.user.id });
    await c.query(
      `INSERT INTO money_movements(account_id, station_id, kind, amount, label, ref_table, ref_id, shift_id, created_by)
       SELECT account_id, station_id, CASE WHEN SUM(amount) < 0 THEN 'encaissement' ELSE 'virement_emis' END, -SUM(amount), $3, 'expenses', ref_id, $4, $5
         FROM money_movements WHERE station_id = $2 AND ref_table = 'expenses' AND ref_id = ANY($1::bigint[])
        GROUP BY account_id, station_id, ref_id HAVING SUM(amount) <> 0`, [expIds, req.sid, why, sh.id, req.user.id]);
    // Journal financier : la ligne reste, à zéro, pour ne plus compter dans les totaux.
    await c.query(`UPDATE financial_events SET amount = 0, label = label || ' (quart annulé)' WHERE station_id = $1 AND ref_table = 'expenses' AND ref_id = ANY($2::bigint[])`, [req.sid, expIds]);
  }

  // 2. Ventes : mêmes règles que l'annulation d'une vente (stock, caisse, comptes, crédit client).
  const { rows: sales } = await c.query("SELECT * FROM sales WHERE shift_id = $1 AND station_id = $2 AND status = 'valide' ORDER BY id DESC FOR UPDATE", [sh.id, req.sid]);
  for (const s of sales) await cancelSale(c, req, { ...s, cash_register_id: sh.cash_register_id }, why);

  // 3. Ajustement de la caisse initiale fait à l'ouverture.
  const { rows: [open] } = await c.query("SELECT COALESCE(SUM(amount), 0) AS net FROM cash_movements WHERE shift_id = $1 AND kind = 'ouverture'", [sh.id]);
  const net = fl(open.net);
  if (net) await cashMove(c, { reg: sh.cash_register_id, shift: sh.id, kind: net > 0 ? 'decaissement' : 'encaissement', amount: -net, label: why, by: req.user.id });

  // 4. Compteurs : retour à l'index de clôture précédent, sauf si un quart plus récent existe.
  // Les litres facturés hors quart depuis cette clôture ont bien été servis : ils restent ajoutés à l'index.
  await c.query(
    `UPDATE pump_counters pc SET current_index = prev.index_end + COALESCE((
            SELECT SUM((a->>'liters')::numeric)
              FROM invoices i CROSS JOIN LATERAL jsonb_array_elements(i.counter_advance) a
             WHERE i.station_id = $1 AND i.status <> 'annulee' AND (a->>'counter_id')::bigint = pc.id
               AND (a->>'last_reading_id')::bigint >= prev.id
               AND (a->>'last_reading_id')::bigint < (SELECT MIN(id) FROM meter_readings WHERE shift_id = $3 AND counter_id = pc.id)), 0)
       FROM (SELECT DISTINCT ON (m.counter_id) m.id, m.counter_id, m.index_end
               FROM meter_readings m JOIN shifts p ON p.id = m.shift_id
              WHERE p.station_id = $1 AND p.status = 'ferme' AND p.opened_at < $2 AND m.index_end IS NOT NULL
              ORDER BY m.counter_id, p.opened_at DESC) prev
      WHERE pc.id = prev.counter_id
        AND pc.id IN (SELECT counter_id FROM meter_readings WHERE shift_id = $3)
        AND NOT EXISTS (SELECT 1 FROM shifts n WHERE n.station_id = $1 AND n.status <> 'annule' AND n.opened_at > $2)`,
    [req.sid, sh.opened_at, sh.id]);

  // 5. Écarts signalés pendant ce quart : clos.
  await c.query("UPDATE employee_gaps SET status = 'cloture', manager_decision = $2, updated_at = now() WHERE shift_id = $1 AND status <> 'cloture'", [sh.id, why]);

  await c.query("UPDATE shifts SET status = 'annule' WHERE id = $1", [sh.id]);
  const result = { number: sh.number, sales: sales.length, expenses: exp.length };
  await audit(c, req, 'quarts', 'Annulation du quart N° ' + sh.number, 'shifts', sh.id, { statut: 'ouvert' }, { statut: 'annule', motif: reason, ...result });
  return result;
}

module.exports = { cancelShift };
