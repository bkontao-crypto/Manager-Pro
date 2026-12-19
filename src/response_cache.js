// Cache mémoire court des réponses agrégées (audit performance, phase 3).
// TTL 20 s par défaut, surchargeable par DASHBOARD_CACHE_TTL_MS (0 = désactivé).
// Invalidé sur toute écriture /api (méthode non GET) : une vente, un paiement ou une
// clôture de quart rend la lecture suivante immédiatement fraîche.
const TTL_MS = (() => { const v = Number(process.env.DASHBOARD_CACHE_TTL_MS); return Number.isFinite(v) && v >= 0 ? v : 20000; })();
const store = new Map();

function get(key) {
  if (TTL_MS <= 0) return undefined;
  const hit = store.get(key);
  if (!hit) return undefined;
  if (hit.expires <= Date.now()) { store.delete(key); return undefined; }
  return hit.value;
}
function set(key, value) {
  if (TTL_MS <= 0) return;
  if (store.size > 500) store.clear();   // borne mémoire simple
  store.set(key, { value, expires: Date.now() + TTL_MS });
}
function clear() { store.clear(); }
function stats() { return { size: store.size, ttl_ms: TTL_MS }; }

// Middleware : toute requête /api non GET vide le cache après traitement.
function invalidateOnWrite(req, res, next) {
  if (req.method !== 'GET' && req.method !== 'HEAD') res.on('finish', clear);
  next();
}

module.exports = { get, set, clear, stats, invalidateOnWrite, TTL_MS };
