'use strict';
// Alerte dette : délai de paiement facultatif sur une vente à crédit. Dès le lendemain de la date promise, une alerte
// quotidienne est envoyée aux gérants jusqu'à ce que l'un d'eux l'arrête (ou que le client ne doive plus rien).
const express = require('express');
const { pool, wrap, HttpError, hasManagerView, audit } = require('./core');
const r = express.Router();

async function enabledForStation(db, stationId) {
  const { rows: [x] } = await db.query('SELECT c.debt_alert_enabled AS on FROM stations s JOIN clients c ON c.id = s.client_id WHERE s.id = $1', [stationId]);
  return !!(x && x.on);
}

// Appelé dans la transaction de la vente. Sans paiement à crédit ou fonction désactivée : rien n'est enregistré.
async function saveDueDate(c, stationId, saleId, date, hasCredit) {
  if (!date || !hasCredit || !(await enabledForStation(c, stationId))) return;
  await c.query('UPDATE sales SET payment_due_date = $2 WHERE id = $1 AND station_id = $3', [saleId, date, stationId]);
}

const tracked = (join = '') => `FROM sales sa JOIN customers cu ON cu.id = sa.customer_id ${join}
  JOIN LATERAL (SELECT SUM(p.amount) AS amount FROM payments p WHERE p.sale_id = sa.id AND p.method = 'credit') cr ON cr.amount > 0
 WHERE sa.status = 'valide' AND sa.payment_due_date IS NOT NULL AND sa.due_stopped_at IS NULL AND cu.balance > 0`;

r.get('/debt-reminders', wrap(async (req, res) => {
  const enabled = !!req.sid && await enabledForStation(pool, req.sid);
  const manager = hasManagerView(req);
  if (!enabled || !manager) return res.json({ enabled, manager, rows: [] });
  const { rows } = await pool.query(
    `SELECT sa.id, cu.id AS customer_id, cu.name AS customer, cu.phone, cr.amount, cu.balance, to_char(sa.payment_due_date, 'YYYY-MM-DD') AS due_date,
            GREATEST(CURRENT_DATE - sa.payment_due_date, 0) AS days_late
     ${tracked()} AND sa.station_id = $1 ORDER BY sa.payment_due_date, sa.id LIMIT 500`, [req.sid]);
  res.json({ enabled, manager, rows: rows.map(x => ({ ...x, amount: Number(x.amount), balance: Number(x.balance), days_late: Number(x.days_late) })) });
}));

r.post('/debt-reminders/:id/stop', wrap(async (req, res) => {
  if (!hasManagerView(req)) throw new HttpError(403, 'Réservé au gérant.');
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) throw new HttpError(400, 'Identifiant invalide.');
  const { rowCount } = await pool.query(
    'UPDATE sales SET due_stopped_at = now(), due_stopped_by = $3 WHERE id = $1 AND station_id = $2 AND payment_due_date IS NOT NULL AND due_stopped_at IS NULL', [id, req.sid, req.user.id]);
  if (!rowCount) throw new HttpError(404, 'Alerte introuvable ou déjà arrêtée.');
  await audit(pool, req, 'ventes', 'Alerte dette arrêtée — vente N° ' + id, 'sales', id);
  res.json({ ok: true });
}));

async function clientSwitch(req) {
  if (!req.user.is_global) throw new HttpError(403, 'Réservé au Super Admin.');
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) throw new HttpError(400, 'Identifiant client invalide.');
  const { rows: [c] } = await pool.query('SELECT id, debt_alert_enabled AS enabled FROM clients WHERE id = $1', [id]);
  if (!c) throw new HttpError(404, 'Client introuvable.');
  return c;
}
r.get('/admin/clients/:id/debt-alert', wrap(async (req, res) => res.json({ enabled: (await clientSwitch(req)).enabled })));
r.put('/admin/clients/:id/debt-alert', wrap(async (req, res) => {
  const c = await clientSwitch(req);
  if (typeof req.body?.enabled !== 'boolean') throw new HttpError(400, 'Valeur attendue : activé ou désactivé.');
  await pool.query('UPDATE clients SET debt_alert_enabled = $2 WHERE id = $1', [c.id, req.body.enabled]);
  await audit(pool, req, 'paramètres', (req.body.enabled ? 'Activation' : 'Désactivation') + ' de l’alerte dette du client #' + c.id, 'clients', c.id);
  res.json({ enabled: req.body.enabled });
}));

// Une alerte par dette et par jour : la date d'envoi est réservée avant l'envoi et rendue si l'envoi échoue.
async function tick() {
  const messaging = require('./messaging');
  const { rows } = await pool.query(
    `SELECT sa.id, sa.station_id, s.client_id, s.name AS station, cu.name AS customer, cr.amount, to_char(sa.payment_due_date, 'DD/MM/YYYY') AS due
     ${tracked('JOIN stations s ON s.id = sa.station_id JOIN clients cl ON cl.id = s.client_id')}
       AND cl.debt_alert_enabled AND sa.payment_due_date < CURRENT_DATE AND sa.due_alerted_on IS DISTINCT FROM CURRENT_DATE LIMIT 500`);
  for (const d of rows) {
    const { rows: to } = await pool.query(
      `SELECT u.id FROM users u JOIN roles ro ON ro.id = u.role_id
        WHERE u.client_id = $1 AND u.active AND u.deleted_at IS NULL AND COALESCE(u.is_global, FALSE) = FALSE
          AND (ro.code = 'ADMIN' OR (ro.code = 'GERANT' AND EXISTS (SELECT 1 FROM user_stations us WHERE us.user_id = u.id AND us.station_id = $2)))`,
      [d.client_id, d.station_id]);
    if (!to.length) continue;
    const claim = await pool.query('UPDATE sales SET due_alerted_on = CURRENT_DATE WHERE id = $1 AND due_alerted_on IS DISTINCT FROM CURRENT_DATE', [d.id]);
    if (!claim.rowCount) continue;
    try {
      const out = await messaging.createSystemConversation({ clientId: d.client_id, title: 'Alerte dette : ' + d.customer, kind: 'debt_due', refTable: 'sales', refId: d.id,
        recipientIds: to.map(x => Number(x.id)),
        body: `Dette non réglée : ${d.customer} — ${Math.round(Number(d.amount)).toLocaleString('fr-FR')} FCFA, à payer au plus tard le ${d.due} (${d.station}). Pour arrêter ce rappel : Clients › Suivi des dettes.` });
      require('./realtime').notifyConversation(out.conversation_id, { message_id: out.message_id, system: true });
    } catch (e) {
      await pool.query('UPDATE sales SET due_alerted_on = NULL WHERE id = $1', [d.id]);
      console.warn('[alerte-dette] vente ' + d.id + ' : ' + e.message);
    }
  }
  return rows.length;
}

module.exports = { r, saveDueDate, tick };
