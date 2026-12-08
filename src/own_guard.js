'use strict';
/** Compte sans droit de gestion : il n'accède qu'à ce qu'il a vendu ou créé (décision du propriétaire 2026-12-08). */
const { pool, HttpError, hasManagerView } = require('./core');
const { myEmployeeId } = require('./shift_own_scope');

const ownOnly = req => !!req.user && !req.user.is_global && !hasManagerView(req);

/** Condition SQL « facture à moi » (alias i). emp et usr sont les numéros des paramètres. */
const myInvoiceSql = (emp, usr) => `(i.employee_id = $${emp} OR i.created_by = $${usr}
  OR EXISTS (SELECT 1 FROM sales ms WHERE ms.id IN (i.sale_id, i.fuel_sale_id) AND ms.employee_id = $${emp}))`;

const myInvoiceParams = async req => [await myEmployeeId(pool, req), req.user.id];

async function assertMyInvoice(req, id) {
  if (!ownOnly(req)) return;
  const { rowCount } = await pool.query(`SELECT 1 FROM invoices i WHERE i.id = $1 AND i.station_id = $2 AND ${myInvoiceSql(3, 4)}`,
    [Number(id) || 0, req.sid, ...(await myInvoiceParams(req))]);
  if (!rowCount) throw new HttpError(404, 'Facture introuvable');
}

/** Vues qui portent sur toute la station (historique d'un client, relevés…). */
const refuseOwnOnly = (req, res, next) => (ownOnly(req) ? next(new HttpError(403, 'Réservé aux gestionnaires.')) : next());

module.exports = { ownOnly, myInvoiceSql, myInvoiceParams, assertMyInvoice, refuseOwnOnly };
