/* responsive-v3.js — enveloppe automatiquement tout tableau non protégé dans un conteneur à
 * défilement horizontal (petits écrans).
 *
 * Phase 2 (architecture) : deuxième fichier converti en MODULE ES, après table-fit.js (P-04).
 * Avant : une IIFE qui s'installait elle-même au chargement, sans rien exposer.
 * Après : un module qui EXPORTE installTableWrap() et l'appelle une fois au chargement.
 *  - aucune globale créée : la portée du module suffit ;
 *  - l'installation est idempotente (garde data-rwd sur chaque tableau) ;
 *  - installTableWrap() renvoie { scan, stop } : un test ou un écran peut relancer ou arrêter
 *    l'observation sans recharger la page.
 * Le fichier n'est plus concaténé dans bundle-app.js : il est chargé par
 * <script type="module" src="/responsive-v3.js">, donc différé après l'analyse du document.
 * C'est sans effet sur son rôle (amélioration progressive : il ne fait qu'envelopper des
 * tableaux déjà rendus et observer les suivants).
 */

const SKIP = '.tw, .dv2-tw, .tw-auto, .wa-app';

function wrap(t, doc) {
  if (t.dataset.rwd || t.closest(SKIP) || t.closest('#app-header')) return;
  t.dataset.rwd = '1';
  const w = doc.createElement('div');
  w.className = 'tw-auto';
  t.parentNode.insertBefore(w, t);
  w.appendChild(t);
}

/**
 * Installe l'enveloppement des tableaux dans `doc`.
 * @param {Document} [doc] document cible (par défaut le document courant)
 * @returns {{ scan: () => void, stop: () => void }}
 */
export function installTableWrap(doc = document) {
  const scan = root => (root.querySelectorAll ? root.querySelectorAll('table') : []).forEach(t => wrap(t, doc));
  let queued = false;
  const obs = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; scan(doc); });
  });
  const start = () => {
    scan(doc);
    obs.observe(doc.body, { childList: true, subtree: true });
  };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
  return { scan: () => scan(doc), stop: () => obs.disconnect() };
}

if (typeof document !== 'undefined') installTableWrap();
