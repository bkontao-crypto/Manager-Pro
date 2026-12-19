// Endpoint consolidé du tableau de bord (audit performance, phase 3).
// Un seul appel /api/dashboard/bootstrap renvoie les 5 réponses que le front demandait
// en parallèle (/dashboard, /dashboard?prev, /dashboard/overview, /dashboard/daily, /dashboard/jour).
// Les routes d'origine restent inchangées et fonctionnelles : ce module les réutilise telles
// quelles (mêmes handlers, mêmes contrôles de permission, mêmes calculs) via une sous-requête
// interne, puis met le résultat en cache mémoire 20 s (invalidé sur toute écriture /api).
const express = require('express');
const { wrap, need } = require('./core');
const cache = require('./response_cache');
const reportsRouter = require('./reports');
const opsPlusRouter = require('./ops_plus');

const r = express.Router();

// Exécute un routeur Express sur un chemin interne et capture la réponse JSON.
function callRouter(router, req, pathWithQuery) {
  return new Promise((resolve, reject) => {
    const sub = Object.create(req);
    sub.url = pathWithQuery;
    sub.originalUrl = '/api' + pathWithQuery;
    sub.method = 'GET';
    // req.path et req.query sont des accesseurs Express : on pose des propriétés propres.
    Object.defineProperty(sub, 'path', { value: pathWithQuery.split('?')[0], configurable: true });
    Object.defineProperty(sub, 'query', { value: Object.fromEntries(new URLSearchParams(pathWithQuery.split('?')[1] || '')), configurable: true });
    let done = false;
    const res = {
      statusCode: 200,
      headers: {},
      status(c) { this.statusCode = c; return this; },
      set(k, v) { this.headers[k] = v; return this; },
      setHeader(k, v) { this.headers[k] = v; },
      getHeader(k) { return this.headers[k]; },
      json(body) { if (!done) { done = true; resolve({ status: this.statusCode, body }); } return this; },
      send(body) { if (!done) { done = true; resolve({ status: this.statusCode, body }); } return this; },
      end() { if (!done) { done = true; resolve({ status: this.statusCode, body: null }); } return this; },
      on() { return this; }
    };
    try {
      router(sub, res, (err) => {
        if (done) return;
        done = true;
        if (err) reject(err); else resolve({ status: 404, body: null });
      });
    } catch (e) { reject(e); }
  });
}

r.get('/dashboard/bootstrap', need('report.view', 'finance.view'), wrap(async (req, res) => {
  const q = req.query || {};
  const from = q.from || '', to = q.to || '', pfrom = q.pfrom || '', pto = q.pto || '';
  const recent = q.recent || '';
  const key = ['bootstrap', req.sid, req.user.id, from, to, pfrom, pto, recent].join('|');
  const hit = cache.get(key);
  if (hit) { res.set('X-Cache', 'HIT'); return res.json(hit); }

  const qs = (o) => Object.entries(o).filter(([, v]) => v !== '' && v != null)
    .map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');
  const dashQs = qs({ from, to });
  const prevQs = qs({ from: pfrom, to: pto });
  const ovQs = qs({ from, to, pfrom, pto, recent });
  const dailyQs = qs({ from, to });

  const [d, dp, ov, daily, jour] = await Promise.all([
    callRouter(reportsRouter, req, '/dashboard' + (dashQs ? '?' + dashQs : '')),
    prevQs ? callRouter(reportsRouter, req, '/dashboard?' + prevQs).catch(() => null) : Promise.resolve(null),
    callRouter(reportsRouter, req, '/dashboard/overview' + (ovQs ? '?' + ovQs : '')).catch(() => null),
    callRouter(reportsRouter, req, '/dashboard/daily' + (dailyQs ? '?' + dailyQs : '')).catch(() => null),
    callRouter(opsPlusRouter, req, '/dashboard/jour' + (q.date ? '?date=' + encodeURIComponent(q.date) : '')).catch(() => null)
  ]);

  const out = {
    dashboard: d && d.status === 200 ? d.body : null,
    previous: dp && dp.status === 200 ? dp.body : null,
    overview: ov && ov.status === 200 ? ov.body : null,
    daily: daily && daily.status === 200 ? daily.body : null,
    jour: jour && jour.status === 200 ? jour.body : null
  };
  if (d && d.status !== 200) return res.status(d.status).json(d.body || { error: 'Erreur' });
  cache.set(key, out);
  res.set('X-Cache', 'MISS');
  res.json(out);
}));

module.exports = r;
