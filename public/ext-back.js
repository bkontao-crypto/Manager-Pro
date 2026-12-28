/* Bouton « retour » du téléphone (et du navigateur) : revient dans le site au lieu de le quitter.
   À chaque geste, l'historique du navigateur reçoit autant d'entrées qu'il y a d'étapes à défaire
   (pages visitées, fenêtre, menu, photo, discussion ouverte). Un retour en défait une. */
(function () {
  'use strict';
  const $id = i => document.getElementById(i);
  const home = () => (typeof defaultView === 'function' ? defaultView() : (ME?.is_global ? 'admin' : 'dash'));
  const modalOpen = () => { const m = $id('m'); return !!(m && m.style.display && m.style.display !== 'none' && m.innerHTML); };

  // Étapes à défaire, de la plus proche (au-dessus de l'écran) à la plus lointaine.
  const layers = [
    { open: () => !!$id('msg-lightbox'), close: () => $id('msg-lightbox').remove() },
    { open: modalOpen, close: () => closeM() },
    { open: () => !!$id('nav')?.classList.contains('drawer-open'), close: () => toggleNavDrawer() },
    { open: () => !!$id('wa-app')?.classList.contains('wa-open'), close: () => msgBack() }
  ];
  const pages = () => NAV_HISTORY.length || (typeof cur !== 'undefined' && cur && cur !== home() ? 1 : 0);
  const depth = () => (history.state && history.state.smp) || 0;

  function sync() {
    if (typeof ME === 'undefined' || !ME) return;
    const want = layers.filter(l => l.open()).length + pages();
    for (let n = depth() + 1; n <= want; n++) history.pushState({ smp: n }, '');
  }
  // Les écrans et discussions s'ouvrent parfois après un chargement : on repasse.
  const later = () => [60, 700, 2000].forEach(ms => setTimeout(sync, ms));
  document.addEventListener('click', later, true);
  document.addEventListener('keyup', later, true);

  window.addEventListener('popstate', () => {
    if (typeof ME === 'undefined' || !ME) return;
    const layer = layers.find(l => l.open());
    if (layer) layer.close();
    else if (NAV_HISTORY.length) window.goBack();
    else if (pages()) go(home()).then(() => { NAV_HISTORY.length = 0; updateBackBtn(); });
    else if (depth() > 0) history.back();   // entrées devenues inutiles (fenêtre fermée par son bouton)
  });
})();
