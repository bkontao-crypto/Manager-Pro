/* Toucher une notification ouvre la page concernée : ?conv=<id> (conversation) ou ?view=<page>. */
(function () {
  'use strict';
  const KEY = 'smp-deeplink';
  let timer = null;

  function parse(url) {
    try {
      const q = new URL(url, location.origin).searchParams, conv = q.get('conv'), view = q.get('view');
      if (/^\d{1,12}$/.test(conv || '')) return { conv: Number(conv) };
      if (/^[a-z]{2,30}$/.test(view || '')) return { view };
    } catch (_) { /* adresse illisible : accueil */ }
    return null;
  }
  const store = v => { try { if (v) sessionStorage.setItem(KEY, JSON.stringify(v)); else sessionStorage.removeItem(KEY); } catch (_) { /* facultatif */ } };

  function wait(target) {
    const until = Date.now() + 5 * 60000;   // le temps de se connecter
    clearInterval(timer);
    timer = setInterval(async () => {
      if (Date.now() > until) { clearInterval(timer); store(null); return; }
      // Attendre la fin du démarrage (session ouverte et première page affichée).
      if (typeof ME === 'undefined' || !ME || typeof cur === 'undefined' || !cur || typeof window.go !== 'function') return;
      clearInterval(timer); store(null);
      if (target.conv) { await window.go('msg'); if (typeof window.openConv === 'function') await window.openConv(target.conv); }
      else if (typeof VM[target.view] === 'function') await window.go(target.view);   // go() applique droits et contrat
    }, 500);
  }

  window.__smpOpen = function (url) { const t = parse(url); if (t) { store(t); wait(t); } };

  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.type === 'smp-open') window.__smpOpen(e.data.url); });

  if (parse(location.href)) {
    window.__smpOpen(location.href);
    const u = new URL(location.href); u.searchParams.delete('conv'); u.searchParams.delete('view');
    history.replaceState(history.state, '', u.pathname + u.search + u.hash);
  } else {
    try { const t = JSON.parse(sessionStorage.getItem(KEY)); if (t) wait(t); } catch (_) { /* rien en attente */ }
  }
})();
