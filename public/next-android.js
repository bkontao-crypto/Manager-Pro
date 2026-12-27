/* Retour Android (bouton ou geste) : revient au module précédent au lieu de quitter l'application. */
(function () {
  'use strict';
  if (typeof window.go !== 'function') return;
  var go0 = window.go;
  window.go = function (k, a) {
    var before = cur, silent = __navSilent;
    var p = go0.apply(this, arguments);
    // Une entrée d'historique par changement d'écran fait par l'utilisateur.
    if (!silent && before && cur === k && (before !== k || a !== undefined)) history.pushState({ mp: 1 }, '');
    return p;
  };
  function closeOverlay() {
    var m = document.getElementById('m');
    if (m && m.innerHTML && getComputedStyle(m).display !== 'none' && typeof closeM === 'function') { closeM(); return true; }
    var nav = document.getElementById('nav');
    if (nav && nav.classList.contains('drawer-open')) { document.getElementById('nav-toggle').click(); return true; }
    return false;
  }
  window.addEventListener('popstate', function () {
    if (closeOverlay()) { history.pushState({ mp: 1 }, ''); return; }
    if (NAV_HISTORY.length) window.goBack();
  });
})();
