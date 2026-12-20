/* ext-vitals.js — mesure des Web Vitals réels (phase 0 de l'audit de performance).
   Observe LCP, CLS, INP (approximation : plus longue interaction), FCP et TTFB, puis envoie UNE fois, quand la page passe
   en arrière-plan, un petit rapport anonyme à /api/metrics/vitals (journal serveur seulement). Aucune donnée métier,
   aucun identifiant, pas d'URL : seulement le nom de la vue, le type de connexion et mobile/ordinateur. Sans effet si
   PerformanceObserver est absent. */
(function () {
  'use strict';
  if (typeof PerformanceObserver === 'undefined' || !navigator.sendBeacon) return;
  var v = {}, sent = false;
  function obs(type, cb, opts) {
    try { var o = new PerformanceObserver(function (l) { l.getEntries().forEach(cb); }); o.observe(Object.assign({ type: type, buffered: true }, opts || {})); } catch (e) { /* type non pris en charge */ }
  }
  obs('largest-contentful-paint', function (e) { v.LCP = e.startTime; });
  obs('layout-shift', function (e) { if (!e.hadRecentInput) v.CLS = (v.CLS || 0) + e.value; });
  obs('paint', function (e) { if (e.name === 'first-contentful-paint') v.FCP = e.startTime; });
  obs('event', function (e) { if (e.interactionId && (!v.INP || e.duration > v.INP)) v.INP = e.duration; }, { durationThreshold: 40 });
  try { var nav = performance.getEntriesByType('navigation')[0]; if (nav) v.TTFB = nav.responseStart; } catch (e) { /* ignoré */ }
  function send() {
    if (sent) return; sent = true;
    var c = navigator.connection && navigator.connection.effectiveType || '';
    var page = (location.hash || '').replace(/^#\/?/, '').split(/[/?]/)[0] || 'home';
    var mobile = window.matchMedia && matchMedia('(max-width: 820px)').matches;
    Object.keys(v).forEach(function (k) {
      try { navigator.sendBeacon('/api/metrics/vitals', new Blob([JSON.stringify({ name: k, value: v[k], page: page, conn: c, mobile: mobile })], { type: 'application/json' })); } catch (e) { /* ignoré */ }
    });
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') send(); });
  window.addEventListener('pagehide', send);
})();
