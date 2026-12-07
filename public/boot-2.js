/* P-01 (phase 1) — réserve la hauteur du bandeau AVANT le premier rendu.
   La hauteur mémorisée (smp-hero-h) reste prioritaire : elle correspond au bandeau réellement
   affiché (photo, logo, slogan). À défaut — toute première visite, ou stockage vidé — on ne
   laisse plus l'emplacement à 0 : la hauteur de repli vient de #hero-slot (ext-banner.css),
   donc le bandeau se pose sans décaler la page. */
(function () {
  try {
    var h = parseInt(localStorage.getItem('smp-hero-h'), 10);
    var s = document.getElementById('hero-slot');
    if (s && h > 0 && document.documentElement.dataset.heroPending) s.style.height = h + 'px';
  } catch (e) { console.warn('[catch]', e && e.message); }
})();
