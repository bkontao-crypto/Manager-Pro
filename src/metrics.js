'use strict';
// Phase 0 de l'audit de performance : instrumentation légère, sans dépendance, sans donnée métier.
// - En-têtes de réponse : X-Response-Time et Server-Timing (durée totale, nombre et durée des requêtes SQL).
// - Journal des requêtes lentes (seuil PERF_SLOW_MS, défaut 1500 ms) : méthode, route normalisée, statut, durée, SQL.
// - Résumé périodique par route dans le journal si PERF_SUMMARY_MINUTES > 0 (désactivé par défaut).
// - Réception des Web Vitals du navigateur (route publique, corps minuscule, validé, journal seulement).
// Désactivation complète : PERF_METRICS=0. Aucun secret, aucun paramètre de requête, aucun corps n'est journalisé.
const { AsyncLocalStorage } = require('async_hooks');

const als = new AsyncLocalStorage();
const enabled = () => process.env.PERF_METRICS !== '0';
const num = (k, d) => { const v = Number(process.env[k]); return Number.isFinite(v) && v >= 0 ? v : d; };
const slowMs = () => num('PERF_SLOW_MS', 1500);

/** Route normalisée : sans paramètres de requête, identifiants numériques et UUID remplacés. */
function routeLabel(req) {
  const p = String(req.originalUrl || req.url || '').split('?')[0]
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':uuid')
    .replace(/\/\d+(?=\/|$)/g, '/:id');
  return req.method + ' ' + p.slice(0, 120);
}

/** Compte les requêtes SQL de la requête HTTP en cours (pool.query et clients des transactions). */
function track(promise) {
  const store = als.getStore();
  if (!store) return promise;
  const t0 = process.hrtime.bigint();
  store.sql++;
  const done = () => { store.sqlMs += Number(process.hrtime.bigint() - t0) / 1e6; };
  return promise.then(r => { done(); return r; }, e => { done(); throw e; });
}

function instrumentPool(pool) {
  if (pool.__metricsPatched) return pool;
  pool.__metricsPatched = true;
  const q = pool.query.bind(pool);
  pool.query = function (...args) {
    if (!enabled() || typeof args[args.length - 1] === 'function') return q(...args);   // style callback : non suivi
    return track(q(...args));
  };
  const connect = pool.connect.bind(pool);
  pool.connect = function (...args) {
    if (typeof args[args.length - 1] === 'function') return connect(...args);
    return connect().then(client => {
      if (!client.__metricsPatched) {
        client.__metricsPatched = true;
        const cq = client.query.bind(client);
        client.query = function (...a) {
          if (!enabled() || typeof a[a.length - 1] === 'function') return cq(...a);
          return track(cq(...a));
        };
      }
      return client;
    });
  };
  return pool;
}

// Agrégats par route (mémoire du processus, remis à zéro après chaque résumé).
const agg = new Map();
function record(label, ms, sql, sqlMs) {
  let a = agg.get(label);
  if (!a) { if (agg.size >= 300) return; a = { n: 0, ms: 0, max: 0, sql: 0, sqlMs: 0 }; agg.set(label, a); }
  a.n++; a.ms += ms; a.sql += sql; a.sqlMs += sqlMs; if (ms > a.max) a.max = ms;
}
function summary(top = 10) {
  const rows = [...agg.entries()].map(([k, a]) => ({ route: k, n: a.n, avg_ms: Math.round(a.ms / a.n), max_ms: Math.round(a.max), avg_sql: +(a.sql / a.n).toFixed(1), avg_sql_ms: Math.round(a.sqlMs / a.n) }));
  rows.sort((x, y) => y.avg_ms * y.n - x.avg_ms * x.n);
  return rows.slice(0, top);
}
let timer = null;
function startSummary() {
  const min = num('PERF_SUMMARY_MINUTES', 0);
  if (!min || timer) return;
  timer = setInterval(() => {
    const rows = summary();
    if (rows.length) console.log('[perf-summary] ' + JSON.stringify(rows));
    agg.clear();
  }, min * 60000);
  timer.unref();
}

/** Middleware à monter en tête de /api. */
function middleware(req, res, next) {
  if (!enabled()) return next();
  const store = { sql: 0, sqlMs: 0 };
  const t0 = process.hrtime.bigint();
  const orig = res.writeHead;
  res.writeHead = function (...a) {
    if (!res.headersSent) {
      const ms = Number(process.hrtime.bigint() - t0) / 1e6;
      try {
        res.setHeader('X-Response-Time', ms.toFixed(1) + 'ms');
        res.setHeader('Server-Timing', `total;dur=${ms.toFixed(1)}, db;dur=${store.sqlMs.toFixed(1)};desc="${store.sql} req"`);
      } catch (_) { /* en-têtes déjà partis : sans conséquence */ }
    }
    return orig.apply(this, a);
  };
  res.once('close', () => {
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    const label = routeLabel(req);
    if (/messaging\/stream/.test(label)) return;   // flux SSE : durée sans signification
    record(label, ms, store.sql, store.sqlMs);
    if (ms >= slowMs()) console.warn(`[perf] ${label} ${res.statusCode} ${Math.round(ms)}ms sql=${store.sql}req/${Math.round(store.sqlMs)}ms`);
  });
  als.run(store, next);
}

const VITALS = new Set(['LCP', 'INP', 'CLS', 'TTFB', 'FCP']);
/** Route publique POST /api/metrics/vitals : journal seulement, valeurs bornées, jamais d'URL complète ni d'identité. */
function vitalsHandler(req, res) {
  const b = req.body || {};
  const name = String(b.name || ''), value = Number(b.value);
  if (enabled() && VITALS.has(name) && Number.isFinite(value) && value >= 0 && value < 600000) {
    const page = String(b.page || '').replace(/[^a-zA-Z0-9_\-/]/g, '').slice(0, 40) || '-';
    const conn = String(b.conn || '').replace(/[^a-z0-9\-]/gi, '').slice(0, 8) || '-';
    console.log(`[vitals] ${name}=${name === 'CLS' ? value.toFixed(3) : Math.round(value)} page=${page} conn=${conn} mobile=${b.mobile ? 1 : 0}`);
  }
  res.status(204).end();
}

module.exports = { instrumentPool, middleware, vitalsHandler, startSummary, summary, routeLabel, als };
