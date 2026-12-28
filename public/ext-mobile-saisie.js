/* Saisie sur téléphone : champ de message toujours visible au-dessus du clavier, et pas de bouton caméra flottant. */
(function () {
  'use strict';
  // 1) Conversation ouverte sur téléphone : plein écran, à la hauteur réellement visible (clavier compris).
  const st = document.createElement('style');
  st.textContent = '@media (max-width:760px){.wa-app.wa-open{position:fixed;left:0;right:0;top:var(--smp-vv-top,0px);height:var(--smp-vv-h,100dvh);' +
    'min-height:0;max-height:none;margin:0;border:0;border-radius:0;z-index:90}.wa-app.wa-open .wa-msgs{min-height:0}' +
    'body:has(.wa-app.wa-open) #app-header,body:has(.wa-app.wa-open) #smp-calc-btn{display:none!important}}';
  document.head.appendChild(st);
  const vv = window.visualViewport;
  if (vv) {
    const fit = () => {
      document.documentElement.style.setProperty('--smp-vv-h', vv.height + 'px');
      document.documentElement.style.setProperty('--smp-vv-top', vv.offsetTop + 'px');
      const box = document.getElementById('msg-bubbles');
      if (box && document.activeElement && document.activeElement.id === 'msg-input') box.scrollTop = box.scrollHeight;
    };
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit();
  }
  // 2) Application Android : le bouton caméra qui apparaît sur chaque champ est refermé aussitôt
  //    (les boutons « Scanner » des écrans restent disponibles). Valable sans réinstaller l'application.
  document.addEventListener('focusin', () => setTimeout(() => {
    const b = window.AndroidBridge;
    if (b && b.focusChanged) { try { b.focusChanged(false); } catch (_) { /* application ancienne */ } }
  }, 0), true);
})();
