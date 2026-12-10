'use strict';
// Contenu réel des rapports choisis dans les règles de notification : une section texte par rapport.
// Les requêtes prennent un « pool » en paramètre pour pouvoir être testées sur une base locale.
const extra = require('./alerts_extra');
const { fmt, fmtL } = extra;

const MAX_SECTION = 2500;   // caractères par rapport
const MAX_TOTAL = 9000;     // caractères pour l'ensemble du message
const iso = d => d.toISOString().slice(0, 10);

async function stationsOf(pool, rule) {
  const { rows } = await pool.query(
    `SELECT id, name FROM stations WHERE client_id = $1 AND active AND ($2::bigint IS NULL OR id = $2) ORDER BY id`,
    [rule.client_id, rule.station_id || null]);
  return rows;
}

// Période du rapport : quotidien / événement = aujourd'hui, hebdomadaire = 7 jours, trimestriel/semestriel/annuel = période précédente.
function frequencyOf(rule) { return rule.trigger_event === 'on_schedule' && rule.frequency ? rule.frequency : 'daily'; }
function windowOf(rule) { return require('./scheduled_reports').reportWindow({ frequency: frequencyOf(rule) }); }

async function viaScheduled(rule, type) {
  return require('./scheduled_reports').buildSections({
    title: rule.name, client_id: rule.client_id, station_id: rule.station_id || null, frequency: frequencyOf(rule),
    report_types: [type], categories: ['operations'], last_sent_at: rule.last_sent_at || null
  });
}

const BUILDERS = {
  async direction_digest({ pool, ids }) {
    const { rows: [d] } = await pool.query(
      `SELECT
         COALESCE((SELECT SUM(total) FROM sales WHERE station_id = ANY($1::bigint[]) AND status = 'valide' AND sold_at::date = current_date), 0)::float8 AS sales_today,
         (SELECT COUNT(*)::int FROM shifts WHERE station_id = ANY($1::bigint[]) AND status = 'ouvert') AS open_shifts,
         (SELECT COUNT(*)::int FROM products p JOIN stock k ON k.product_id = p.id
           WHERE p.station_id = ANY($1::bigint[]) AND p.deleted_at IS NULL AND p.min_stock > 0 AND k.quantity <= p.min_stock) AS low_stock,
         (SELECT COUNT(*)::int FROM shifts WHERE station_id = ANY($1::bigint[]) AND status <> 'annule' AND opened_at::date = current_date AND COALESCE(cash_gap,0) <> 0) AS gap_shifts,
         COALESCE((SELECT SUM(cash_gap) FROM shifts WHERE station_id = ANY($1::bigint[]) AND status <> 'annule' AND opened_at::date = current_date AND COALESCE(cash_gap,0) <> 0), 0)::float8 AS gap_total`, [ids]);
    return ['DIGEST DIRECTION — aujourd’hui',
      `Ventes enregistrées : ${fmt(d.sales_today)} FCFA`, `Quarts ouverts : ${d.open_shifts}`,
      `Produits sous le stock minimum : ${d.low_stock}`,
      d.gap_shifts ? `Écarts de caisse : ${d.gap_shifts} quart(s), cumul ${fmt(d.gap_total)} FCFA` : 'Écarts de caisse : aucun'];
  },

  async eod({ pool, stations }) {
    const today = iso(new Date());
    const out = ['FIN DE JOURNÉE'];
    for (const s of stations) out.push((await extra.buildDailySummary(pool, s.id, today)).text);
    return out;
  },

  async reconciliation({ pool, ids, win }) {
    const { rows: [g] } = await pool.query(
      `SELECT COUNT(*)::int AS gap_n, COALESCE(SUM(cash_gap), 0)::float8 AS gap_sum
         FROM shifts WHERE station_id = ANY($1::bigint[]) AND status <> 'annule' AND COALESCE(cash_gap,0) <> 0
          AND opened_at >= $2::date AND opened_at < $3::date`, [ids, win.start, win.end]);
    const { rows: [a] } = await pool.query(
      `SELECT COUNT(*)::int AS anomalies FROM shift_anomalies a JOIN shifts s ON s.id = a.shift_id
        WHERE s.station_id = ANY($1::bigint[]) AND a.created_at >= $2::date AND a.created_at < $3::date`, [ids, win.start, win.end]);
    return [`RAPPROCHEMENT CAISSE — ${win.label}`, `Période : ${win.start} au ${win.endInclusive}`,
      g.gap_n ? `Quarts avec écart de caisse : ${g.gap_n}, cumul ${fmt(g.gap_sum)} FCFA` : 'Quarts avec écart de caisse : aucun',
      `Anomalies de quart signalées : ${a.anomalies}`,
      'Le détail pompes / compteurs est dans l’écran Rapports.'];
  },

  async sales({ pool, ids, win }) {
    const { rows: [t] } = await pool.query(
      `SELECT COUNT(*)::int AS sales_n, COALESCE(SUM(total), 0)::float8 AS sales_sum FROM sales
        WHERE station_id = ANY($1::bigint[]) AND status = 'valide' AND sold_at >= $2::date AND sold_at < $3::date`, [ids, win.start, win.end]);
    const { rows } = await pool.query(
      `SELECT COALESCE(pr.name, 'Produit') AS name, SUM(d.quantity)::float8 AS qty, SUM(d.amount)::float8 AS total_amount
         FROM sales sa JOIN sale_details d ON d.sale_id = sa.id LEFT JOIN products pr ON pr.id = d.product_id
        WHERE sa.station_id = ANY($1::bigint[]) AND sa.status = 'valide' AND sa.sold_at >= $2::date AND sa.sold_at < $3::date
        GROUP BY pr.name ORDER BY total_amount DESC LIMIT 12`, [ids, win.start, win.end]);
    return [`VENTES — ${win.label}`, `Période : ${win.start} au ${win.endInclusive}`,
      `Ventes validées : ${t.sales_n} pour ${fmt(t.sales_sum)} FCFA`,
      ...rows.map(r => `• ${r.name} : ${fmtL(r.qty)} — ${fmt(r.total_amount)} FCFA`)];
  },

  async stock({ pool, ids, stations }) {
    const { rows } = await pool.query(
      `SELECT p.name, k.quantity::float8 AS qty, p.min_stock::float8 AS min_qty FROM products p JOIN stock k ON k.product_id = p.id
        WHERE p.station_id = ANY($1::bigint[]) AND p.deleted_at IS NULL AND p.min_stock > 0 AND k.quantity <= p.min_stock
        ORDER BY p.name LIMIT 30`, [ids]);
    const out = ['STOCKS', rows.length ? `Produits au minimum ou en dessous : ${rows.length}` : 'Aucun produit sous le stock minimum.',
      ...rows.map(r => `• ${r.name} : ${fmtL(r.qty)} restant(s), minimum ${fmtL(r.min_qty)}`)];
    for (const s of stations) {
      let tanks = [];
      try { tanks = await extra.tankRunouts(pool, s.id); } catch (e) { tanks = []; }
      for (const t of tanks) if (t.days != null && t.days <= 7) out.push(`• Cuve ${t.name} (${s.name}) : environ ${t.days < 1 ? 'moins d’un jour' : Math.floor(t.days) + ' jour(s)'} de stock`);
    }
    return out;
  },

  async expenses({ pool, ids, win }) {
    const { rows } = await pool.query(
      `SELECT category, COUNT(*)::int AS n, SUM(amount)::float8 AS total_amount FROM expenses
        WHERE deleted_at IS NULL AND station_id = ANY($1::bigint[]) AND spent_on >= $2::date AND spent_on < $3::date
        GROUP BY category ORDER BY total_amount DESC LIMIT 8`, [ids, win.start, win.end]);
    const total = rows.reduce((s, r) => s + r.total_amount, 0);
    return [`DÉPENSES — ${win.label}`, `Période : ${win.start} au ${win.endInclusive}`,
      rows.length ? `Total : ${fmt(total)} FCFA` : 'Aucune dépense enregistrée sur la période.',
      ...rows.map(r => `• ${r.category} : ${r.n} dépense(s), ${fmt(r.total_amount)} FCFA`)];
  },

  async shifts({ pool, ids, win }) {
    const { rows: [s] } = await pool.query(
      `SELECT COUNT(*)::int AS shifts_n, COUNT(*) FILTER (WHERE status = 'ferme')::int AS closed_n, COUNT(*) FILTER (WHERE status = 'ouvert')::int AS open_n
         FROM shifts WHERE station_id = ANY($1::bigint[]) AND status <> 'annule' AND opened_at >= $2::date AND opened_at < $3::date`, [ids, win.start, win.end]);
    return [`QUARTS DE SERVICE — ${win.label}`, `Période : ${win.start} au ${win.endInclusive}`,
      `Quarts : ${s.shifts_n} (clôturés : ${s.closed_n}, ouverts : ${s.open_n})`];
  },

  async invoices({ pool, ids, win }) {
    const { rows: [i] } = await pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE status IN ('emise','partielle'))::int AS open_n,
         COALESCE(SUM(total_ttc - amount_paid) FILTER (WHERE status IN ('emise','partielle')), 0)::float8 AS open_due,
         COUNT(*) FILTER (WHERE status IN ('emise','partielle') AND due_date < current_date)::int AS late_n,
         COALESCE(SUM(total_ttc - amount_paid) FILTER (WHERE status IN ('emise','partielle') AND due_date < current_date), 0)::float8 AS late_due,
         COUNT(*) FILTER (WHERE status NOT IN ('brouillon','annulee') AND issued_on >= $2::date AND issued_on < $3::date)::int AS issued_n,
         COALESCE(SUM(total_ttc) FILTER (WHERE status NOT IN ('brouillon','annulee') AND issued_on >= $2::date AND issued_on < $3::date), 0)::float8 AS issued_total
       FROM invoices WHERE station_id = ANY($1::bigint[])`, [ids, win.start, win.end]);
    return [`FACTURATION CLIENTS — ${win.label}`, `Émises sur la période (${win.start} au ${win.endInclusive}) : ${i.issued_n} pour ${fmt(i.issued_total)} FCFA`,
      `Factures à encaisser : ${i.open_n}, reste dû ${fmt(i.open_due)} FCFA`,
      i.late_n ? `Dont en retard d’échéance : ${i.late_n}, ${fmt(i.late_due)} FCFA` : 'Aucune facture en retard d’échéance.'];
  },

  async audit({ pool, rule, ids, win }) {
    const { rows } = await pool.query(
      `SELECT module, COUNT(*)::int AS n FROM audit_logs
        WHERE (station_id = ANY($1::bigint[]) OR user_id IN (SELECT id FROM users WHERE client_id = $4))
          AND created_at >= $2::date AND created_at < $3::date
        GROUP BY module ORDER BY n DESC LIMIT 8`, [ids, win.start, win.end, rule.client_id]);
    return [`JOURNAL D’AUDIT — ${win.label}`, `Période : ${win.start} au ${win.endInclusive}`,
      rows.length ? `Actions enregistrées : ${rows.reduce((s, r) => s + r.n, 0)}` : 'Aucune action enregistrée sur la période.',
      ...rows.map(r => `• ${r.module} : ${r.n}`)];
  },

  financial_summary: ({ rule }) => viaScheduled(rule, 'financial_summary'),
  operational_alerts: ({ rule }) => viaScheduled(rule, 'operational_alerts'),
  stock_summary: ({ rule }) => viaScheduled(rule, 'stock_summary'),
  hr_summary: ({ rule }) => viaScheduled(rule, 'hr_summary')
};

const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const MAX_FILE = 200000;   // caractères par fichier joint

/** Un élément par rapport choisi : { key, ok, text (tronqué pour le message), full (complet, pour la pièce jointe) }. */
async function buildRuleReportParts(pool, rule, { onlyKey = null } = {}) {
  const keys = (onlyKey ? [onlyKey] : (rule.report_keys || [])).filter(k => BUILDERS[k]);
  if (!keys.length) return [];
  const stations = await stationsOf(pool, rule);
  if (!stations.length) return [{ key: 'aucune_station', ok: false, text: 'Aucune station active : aucun contenu de rapport à joindre.', full: '' }];
  const ctx = { pool, rule, stations, ids: stations.map(s => Number(s.id)), win: windowOf(rule) };
  const parts = [];
  for (const k of keys) {
    try { const full = (await BUILDERS[k](ctx)).join('\n'); parts.push({ key: k, ok: true, text: clip(full, MAX_SECTION), full: clip(full, MAX_FILE) }); }
    catch (e) { console.warn(`[notification-rules] contenu « ${k} » : ${e.message}`); parts.push({ key: k, ok: false, text: `⚠ Rapport « ${k} » momentanément indisponible.`, full: '' }); }
  }
  return parts;
}
const joinParts = parts => clip(parts.map(p => p.text).join('\n\n'), MAX_TOTAL);

/** Texte des rapports choisis dans la règle (ou du seul rapport qui a déclenché l'événement). */
async function buildRuleReports(pool, rule, opts = {}) { return joinParts(await buildRuleReportParts(pool, rule, opts)); }

module.exports = { buildRuleReports, buildRuleReportParts, joinParts, BUILDERS, windowOf };
