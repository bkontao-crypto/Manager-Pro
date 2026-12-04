/* ext-pompiste-home.js — Accueil pompiste sur téléphone (largeur écran ≤ 720 px).
 * Règle : un compte non administrateur (aucune permission de gestion) ouvert sur petit écran voit
 * l'accueil pompiste. Sur ordinateur, l'écran web habituel est conservé.
 * Données : GET /shifts/current (SH). Actions : fonctions existantes (addS, openScanSale, anom, go).
 */
(function () {
  'use strict';

  // Permissions de gestion : tout compte qui en possède une garde l'écran web complet.
  const MANAGE = ['report.view', 'finance.view', 'user.manage', 'settings.edit', 'audit.view', 'hr.view', 'cash.manage', 'stock.adjust', 'purchase.manage'];

  window.isPompisteMobile = function () {
    try {
      if (!window.matchMedia('(max-width: 720px)').matches) return false;
      if (typeof ME === 'undefined' || !ME || ME.is_global) return false;
      return !MANAGE.some(p => can(p));
    } catch (e) { return false; }
  };

  const CSS = `
.pp{padding:12px 14px 40px;max-width:560px;margin:0 auto}
.pp-hi{background:var(--card,#fff);border-radius:20px;padding:14px;display:flex;gap:12px;align-items:center;box-shadow:0 2px 10px rgba(0,0,0,.08)}
.pp-av{width:54px;height:54px;border-radius:50%;background:var(--p,#1d4fd7);color:var(--on-p,#fff);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:18px;flex:none}
.pp-hi .pp-name{font-weight:800;font-size:clamp(16px,4.6vw,20px);line-height:1.2;overflow-wrap:anywhere}
.pp-hi .pp-sub{color:var(--m,#5b6472);font-size:14px;margin-top:2px}
.pp-q{color:#15803d;font-weight:700;font-size:14px;margin-top:4px}
.pp-q.off{color:var(--m,#5b6472)}
.pp-date{margin:14px 2px;font-size:15px;color:var(--m,#4b5563);font-weight:600}
.pp-kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:14px}
.pp-k{border-radius:16px;padding:12px 8px;min-width:0;text-align:center}
.pp-k .lbl{font-weight:700;font-size:13px;line-height:1.2}
.pp-k b{display:block;margin-top:8px;font-size:clamp(13px,3.9vw,17px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pp-k small{display:block;font-size:12px;opacity:.85}
.pp-k.rec{background:#e8f5ec;color:#14532d}
.pp-k.det{background:#fff1e3;color:#9a3412}
.pp-k.idx{background:#e6eefc;color:#1e3a8a}
.pp-tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.pp-t{border:0;border-radius:18px;min-height:104px;color:#fff;font-weight:700;font-size:15px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;cursor:pointer;padding:8px;box-shadow:0 3px 0 rgba(0,0,0,.12)}
.pp-t svg{width:36px;height:36px;stroke:#fff;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.pp-t:active{transform:translateY(1px)}
.pp-t.vente{background:#1d4fd7}.pp-t.scan{background:#0f7f78}.pp-t.client{background:#2e7d32}
.pp-t.calc{grid-column:1/-1;min-height:64px;flex-direction:row;background:#475569}.pp-t.calc svg{width:28px;height:28px}
.pp-t.dette{background:#b85a0a}.pp-t.anom{background:#c62828}.pp-t.profil{background:#6d3fb8}
/* Le raccourci flottant ⚡ ne recouvre plus les tuiles tant que l'accueil pompiste est affiché. */
body:has(.pp) #smp-calc-btn{display:none!important}
@media (max-width:360px){.pp-kpis{gap:6px}.pp-tiles{gap:8px}.pp-t{min-height:92px;font-size:14px}}
`;

  function injectCss() {
    if (document.getElementById('pp-css')) return;
    const s = document.createElement('style'); s.id = 'pp-css'; s.textContent = CSS; document.head.appendChild(s);
  }

  const ICON = {
    vente: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="10" height="18" rx="2"/><path d="M14 9h2a2 2 0 0 1 2 2v4a2 2 0 0 0 4 0V8l-3-3"/><path d="M7 8h4"/></svg>',
    scan: '<svg viewBox="0 0 24 24"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><rect x="8" y="8" width="3" height="3"/><rect x="13" y="8" width="3" height="3"/><rect x="8" y="13" width="3" height="3"/></svg>',
    client: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="4"/><path d="M2 21v-1a6 6 0 0 1 12 0v1"/><path d="M16 4a4 4 0 0 1 0 8M22 21v-1a6 6 0 0 0-4-5.6"/></svg>',
    dette: '<svg viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 10v4M18 10v4"/></svg>',
    anom: '<svg viewBox="0 0 24 24"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>',
    calc: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/></svg>',
    profil: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3"/><path d="M6.2 18.2a7 7 0 0 1 11.6 0"/></svg>'
  };

  // Calculs à partir de GET /shifts/current
  function recette(cu) { return (cu.pumps || []).reduce((s, p) => s + Number(p.recette || 0), 0); }
  function dettes(cu) { return Number(cu.credit?.total || 0); }
  function indexPompe1(cu) {
    const p1 = (cu.pumps || []).find(p => Number(p.number) === 1);
    const c = p1 ? (cu.counters || []).find(x => String(x.pump_id) === String(p1.pump_id)) : null;
    return c && c.index_end != null ? Number(c.index_end) : null;
  }
  function heureOuverture(cu) {
    if (!cu.opened_at) return '';
    const d = new Date(cu.opened_at);
    return isNaN(d) ? '' : d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }

  function anomalie() {
    if (!SH || !SH.id || SH.closed_at) { (typeof toast === 'function' ? toast : alert)('Aucun quart ouvert.'); return; }
    anom(SH.id);
  }
  window.pompisteAnomalie = anomalie;

  function html(cu) {
    const open = !!(cu && cu.id && !cu.closed_at);
    const station = (ME.stations || []).find(s => String(s.id) === String(SID))?.name || '';
    const quart = open
      ? `<div class="pp-q">● Quart ouvert${heureOuverture(cu) ? ' depuis ' + esc(heureOuverture(cu)) : ''}</div>`
      : '<div class="pp-q off">Aucun quart ouvert</div>';
    const idx = indexPompe1(cu || {});
    const date = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    return `<div class="pp">
      <div class="pp-hi">
        <div class="pp-av">${esc((ME.full_name || ME.login || '?').split(' ').map(w => w[0] || '').slice(0, 2).join('').toUpperCase())}</div>
        <div style="min-width:0">
          <div class="pp-name">Bonjour ${esc(ME.full_name || ME.login || '')}</div>
          <div class="pp-sub">${esc(station)}</div>
          ${quart}
        </div>
      </div>
      <div class="pp-date">${esc(date.charAt(0).toUpperCase() + date.slice(1))}</div>
      <div class="pp-kpis">
        <div class="pp-k rec"><div class="lbl">Recette</div><b>${esc(nfr(recette(cu || {})))}</b><small>FCFA</small></div>
        <div class="pp-k det"><div class="lbl">Dettes</div><b>${esc(nfr(dettes(cu || {})))}</b><small>FCFA</small></div>
        <div class="pp-k idx"><div class="lbl">Index Pompe 1</div><b>${idx == null ? '—' : esc(nfr(idx, 2))}</b><small>L</small></div>
      </div>
      <div class="pp-tiles">
        <button class="pp-t vente" onclick="addS()">${ICON.vente}Vente</button>
        <button class="pp-t scan" onclick="openScanSale()">${ICON.scan}Scan</button>
        <button class="pp-t client" onclick="go('cli')">${ICON.client}Client</button>
        <button class="pp-t dette" onclick="go('cli')">${ICON.dette}Dette</button>
        <button class="pp-t anom" onclick="pompisteAnomalie()">${ICON.anom}Anomalie</button>
        <button class="pp-t profil" onclick="go('moi')">${ICON.profil}Profil</button>
        <button class="pp-t calc" onclick="window.smpOpenCalc&&window.smpOpenCalc()">${ICON.calc}Calculatrice</button>
      </div>
    </div>`;
  }

  // Vue « Accueil » : appelée par go('pompiste') ; le quart est rechargé pour que les chiffres soient à jour.
  if (typeof VM === 'object' && VM) {
    VM.pompiste = async function () {
      injectCss();
      let cu = null;
      try { cu = await G('/shifts/current'); } catch (e) { cu = null; }
      SH = cu;
      return html(cu);
    };
  }
  if (typeof TITLES === 'object' && TITLES) TITLES.pompiste = ['Mon accueil'];
})();
