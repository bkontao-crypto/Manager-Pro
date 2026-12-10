'use strict';
// Déclenche les règles de notification « création / modification / approbation » à partir des écritures réussies de l'API.
// Branché sur le journal d'activité (activity_log.middleware) : ne bloque jamais l'opération métier.
const { pool } = require('./core');

// Rapports financiers validés électroniquement (finance.js, KINDS) → rapport du catalogue des règles de notification.
const FINANCE_REPORTS = {
  consolide: ['financial_summary', 'Rapport consolidé de la station'], global: ['financial_summary', 'Rapport financier global'],
  resultat: ['financial_summary', 'Résultat de gestion'], comptes: ['financial_summary', 'Comptes bancaires'], mobile: ['financial_summary', 'Mobile Money'],
  dettes_employes: ['financial_summary', 'Dettes des employés'], dettes_fournisseurs: ['financial_summary', 'Dettes fournisseurs'],
  ventes: ['sales', 'Ventes et encaissements'], caisses: ['reconciliation', 'Caisses'], depenses: ['expenses', 'Dépenses et charges'],
  stocks: ['stock', 'Stocks et écarts'], rh: ['hr_summary', 'Personnel en service'], creances: ['invoices', 'Créances clients']
};
const VALIDATION = {   // statut de validation → déclencheur
  prepare: ['on_report_create', 'Préparé'], verifie: ['on_report_update', 'Vérifié'],
  conteste: ['on_report_update', 'Contesté'], approuve: ['on_report_approve', 'Approuvé']
};

const ROUTES = [
  { method: 'POST', re: /^\/finance\/validations$/, resolve(req) {
    const b = req.body || {}; const rep = FINANCE_REPORTS[b.report_key]; const st = VALIDATION[b.status];
    if (!rep || !st) return null;
    const period = b.from && b.to ? ` (${b.from} au ${b.to})` : '';
    const motif = b.status === 'conteste' && b.comment ? ` Motif : ${String(b.comment).slice(0, 200)}` : '';
    return { trigger: st[0], reportKey: rep[0], note: `Rapport « ${rep[1]} »${period} : ${st[1]}.${motif}` };
  } },
  { method: 'POST', re: /^\/invoices\/\d+\/issue$/, resolve: () => ({ trigger: 'on_report_create', reportKey: 'invoices', note: 'Facture client émise.' }) },
  { method: 'POST', re: /^\/invoices\/\d+\/pay$/, resolve: () => ({ trigger: 'on_report_update', reportKey: 'invoices', note: 'Paiement enregistré sur une facture client.' }) },
  { method: 'POST', re: /^\/invoices\/\d+\/cancel$/, resolve: () => ({ trigger: 'on_report_update', reportKey: 'invoices', note: 'Facture client annulée.' }) },
  { method: 'PATCH', re: /^\/invoices\/\d+$/, resolve: () => ({ trigger: 'on_report_update', reportKey: 'invoices', note: 'Facture client modifiée.' }) },
  { method: 'POST', re: /^\/expenses$/, resolve: () => ({ trigger: 'on_report_create', reportKey: 'expenses', note: 'Nouvelle dépense enregistrée.' }) },
  { method: 'POST', re: /^\/shifts\/\d+\/sales\/\d+\/reassign-to-pump-owner$/, resolve: () => ({ trigger: 'on_report_update', reportKey: 'shifts', note: 'Vente réaffectée : le rapport de quart a été modifié.' }) }
];

const pathOf = req => String(req.originalUrl || req.url || '').split('?')[0].replace(/^\/api(?=\/)/, '').replace(/\/+$/, '') || '/';

async function fire(req, ev) {
  const { rows: [u] } = await pool.query('SELECT client_id FROM users WHERE id = $1', [req.user.id]);
  if (!u || !u.client_id) return null;
  return require('./notification_rules').fireNotificationRules({
    clientId: Number(u.client_id), trigger: ev.trigger, reportKey: ev.reportKey, actorUserId: req.user.id,
    stationId: req.sid ? Number(req.sid) : null, extra: { note: `${ev.note} (par ${req.user.login || 'utilisateur'})` }
  });
}

/** À appeler à la fin d'une requête. Retourne la promesse de l'envoi (ou null si la requête ne déclenche rien). */
function observe(req, res) {
  try {
    if (!req.user || !req.user.id || req.user.is_global || res.statusCode >= 400) return null;
    const method = String(req.method).toUpperCase(); const path = pathOf(req);
    const route = ROUTES.find(r => r.method === method && r.re.test(path));
    const ev = route && route.resolve(req);
    if (!ev) return null;
    return fire(req, ev).catch(e => { console.warn('[notification-rules] événement ' + ev.trigger + ' / ' + ev.reportKey + ' :', e.message); return null; });
  } catch (e) { console.warn('[notification-rules] événement ignoré :', e.message); return null; }
}

module.exports = { observe, ROUTES, FINANCE_REPORTS };
