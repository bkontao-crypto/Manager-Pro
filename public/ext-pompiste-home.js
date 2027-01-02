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
.pp{padding:12px 14px 40px;max-width:560px;margin:0 auto;display:flex;flex-direction:column;gap:14px}
.pp-card{background:var(--c,#fff);border-radius:18px;padding:15px 16px;box-shadow:0 8px 24px rgba(15,23,42,.08)}
.pp-top{display:flex;gap:13px;align-items:center}
.pp-av{width:50px;height:50px;border-radius:50%;background:linear-gradient(135deg,#2563eb,#1d4ed8);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:17px;flex-shrink:0}
.pp-name{font-weight:800;font-size:clamp(16px,4.6vw,19px);line-height:1.2;overflow-wrap:anywhere}
.pp-st{font-size:12px;font-weight:700;color:var(--m,#64748b);text-transform:uppercase;letter-spacing:.04em;margin-top:2px}
.pp-q{display:flex;align-items:center;flex-wrap:wrap;gap:8px;color:#059669;font-weight:700;font-size:13px;margin-top:5px}
.pp-q.off{color:var(--m,#64748b)}
.pp-timer{background:rgba(5,150,105,.12);color:#059669;padding:2px 8px;border-radius:6px;font-variant-numeric:tabular-nums;font-size:12px}
.pp-acts{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px;padding-top:11px;border-top:1px solid rgba(100,116,139,.25)}
.pp-acts.one{grid-template-columns:1fr}
.pp .pp-acts .pp-mini{display:flex;align-items:center;justify-content:center;gap:6px;margin:0;padding:8px 10px;border-radius:10px;border:1px solid #e2e8f0;background:#eef2f7;color:#0f172a;box-shadow:none;font-size:12px;font-weight:700;cursor:pointer}
.pp .pp-acts .pp-mini.danger{border-color:rgba(220,38,38,.35);color:#dc2626;background:rgba(220,38,38,.06)}
:root[data-theme="dark"] .pp .pp-acts .pp-mini,body.dark .pp .pp-acts .pp-mini{border-color:#24324d;background:#090e1a;color:#f1f5f9}
:root[data-theme="dark"] .pp .pp-acts .pp-mini.danger,body.dark .pp .pp-acts .pp-mini.danger{border-color:rgba(220,38,38,.35);background:rgba(220,38,38,.15);color:#fca5a5}
.pp .pp-find{display:flex;flex-direction:row;width:auto;align-items:center;gap:6px;margin-left:auto}
.pp-find input{width:auto;max-width:160px;margin:0;padding:6px 8px;min-height:36px;border-radius:10px;border:1px solid rgba(100,116,139,.3);background:var(--c,#fff);color:inherit;font-size:13px;font-weight:700}
:root[data-theme="dark"] .pp-find input,body.dark .pp-find input{color-scheme:dark}
#pp-hist:empty{display:none}
.pp-it button{width:auto;margin:0;padding:6px 10px;font-size:12px;border-radius:9px;white-space:nowrap}
.pp-sec{flex-wrap:wrap;display:flex;align-items:center;justify-content:space-between;gap:8px}
.pp-date{font-size:14px;color:inherit;font-weight:700}
#pp-tabs[hidden]{display:none}
#pp-tabs{display:flex;gap:4px;overflow-x:auto;max-width:62%;padding:2px;border:1px solid rgba(100,116,139,.3);border-radius:10px}
.pp-tab{border:0;background:transparent;color:var(--m,#64748b);font-size:12px;font-weight:700;padding:5px 10px;border-radius:8px;cursor:pointer;white-space:nowrap}
.pp-tab.on{background:#1d4ed8;color:#fff}
.pp-kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.pp-k{border-radius:14px;padding:10px;min-width:0}
.pp-k .lbl{font-weight:700;font-size:12px;line-height:1.2}
.pp-k b{display:block;margin:4px 0 2px;font-size:clamp(14px,4.2vw,17px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}
.pp-k small{display:block;font-size:11px;font-weight:600;opacity:.85}
.pp-k.rec{background:#e8f5ee;color:#065f46}
.pp-k.det{background:#fdf0e6;color:#9a3412}
.pp-k.gap{background:#f1f5f9;color:#334155}
.pp-mh{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px}
.pp-mt{font-weight:800;font-size:14px}
.pp-badge{background:rgba(29,78,216,.12);color:#1d4ed8;font-size:12px;font-weight:800;padding:3px 9px;border-radius:999px;white-space:nowrap}
.pp-mg{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.pp-m{background:#eaf1fc;border:1px solid #cfe0fa;color:#1e3a8a;border-radius:13px;padding:10px 11px;min-width:0}
.pp-m.alt{background:#eef2ff;border-color:#c7d2fe;color:#312e81}
.pp-mtop{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:4px 6px;font-size:12px;font-weight:800;margin-bottom:5px}
.pp-mtop>span:first-child{white-space:nowrap}
.pp-fuel{font-size:11px;padding:2px 6px;border-radius:6px;background:rgba(255,255,255,.75);color:#0f172a;font-weight:800;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pp-mrow{display:flex;justify-content:space-between;font-size:11px;opacity:.85;font-variant-numeric:tabular-nums}
.pp-mcur{font-size:clamp(15px,4.4vw,18px);font-weight:800;margin:2px 0;font-variant-numeric:tabular-nums}
.pp-mvol{font-size:12px;font-weight:700;color:#059669}
.pp-note{font-size:11px;color:var(--m,#64748b);margin-top:8px}
.pp-tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:11px}
.pp-t{border:0;border-radius:16px;padding:15px 8px;min-height:96px;color:#fff;font-weight:700;font-size:14px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;cursor:pointer;box-shadow:0 6px 14px rgba(15,23,42,.12)}
.pp-t svg{width:28px;height:28px;stroke:#fff;fill:none;stroke-width:2.1;stroke-linecap:round;stroke-linejoin:round}
.pp-t:active{transform:scale(.95)}
.pp-t.wide{grid-column:span 2}.pp-t.full{grid-column:1/-1}.pp-t.msg{background:linear-gradient(145deg,#0369a1,#075985)}
.pp-t.vente{background:linear-gradient(145deg,#1d4ed8,#1e40af)}.pp-t.scan{background:linear-gradient(145deg,#0d9488,#0f766e)}.pp-t.client{background:linear-gradient(145deg,#15803d,#166534)}
.pp-t.dette{background:linear-gradient(145deg,#b45309,#92400e)}.pp-t.anom{background:linear-gradient(145deg,#dc2626,#b91c1c)}.pp-t.stock{background:linear-gradient(145deg,#6d28d9,#5b21b6)}
.pp-util{display:grid;grid-template-columns:1.4fr 1fr;gap:10px}
.pp-u{border:0;border-radius:14px;padding:12px 14px;background:#475569;color:#fff;font-size:14px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px}
.pp-u.sec{background:var(--c,#fff);color:inherit;border:1px solid rgba(100,116,139,.3)}
.pp-feed-h{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;font-size:13px;font-weight:800}
.pp-it{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-top:1px solid rgba(100,116,139,.2);font-size:13px}
.pp-it:first-of-type{border-top:0}
.pp-it small{display:block;color:var(--m,#64748b);font-size:11px;margin-top:2px}
.pp-it b.amt{white-space:nowrap}
.pp-empty{color:var(--m,#64748b);font-size:13px}
/* Le raccourci flottant ⚡ ne recouvre plus les tuiles tant que l'accueil pompiste est affiché. */
body:has(.pp) #smp-calc-btn{display:none!important}
@media (max-width:360px){.pp-tiles{gap:8px}.pp-t{min-height:88px;font-size:13px}.pp-mg{gap:8px}}

/* Refonte 2026-12-27 : bandeau « afficheur de pompe », actions hiérarchisées, cartes à pastilles. */
.pp{gap:16px}
.pp .pp-hero{position:relative;overflow:hidden;border-radius:24px;padding:18px 16px 16px;color:#fff;background:radial-gradient(120% 90% at 100% 0%,#1d4ed8 0%,#0f2257 48%,#081230 100%);box-shadow:0 16px 34px rgba(8,18,48,.28)}
.pp .pp-hero::before{content:"";position:absolute;inset:0 0 auto;height:4px;background:linear-gradient(90deg,#f59e0b,#fbbf24 45%,#38bdf8)}
.pp .pp-hero .pp-av{background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.28)}
.pp .pp-hero .pp-name{color:#fff}
.pp .pp-hero .pp-st{color:#bfdbfe}
.pp .pp-date{display:block;margin-top:14px;font-size:12px;font-weight:600;color:#cbd5e1}
.pp .pp-hero .pp-q{display:inline-flex;margin-top:8px;padding:5px 11px;border-radius:999px;background:rgba(52,211,153,.16);color:#6ee7b7}
.pp .pp-hero .pp-q.off{background:rgba(255,255,255,.1);color:#e2e8f0}
.pp .pp-hero .pp-timer{background:transparent;color:#fff;padding:0;font-size:13px}
.pp .pp-kpis{margin-top:12px;gap:0;border-radius:16px;background:rgba(2,6,23,.45);border:1px solid rgba(255,255,255,.1)}
.pp .pp-k{background:transparent;color:#cbd5e1;border-radius:0;padding:11px 10px}
.pp .pp-k+.pp-k{border-left:1px solid rgba(255,255,255,.12)}
.pp .pp-k b{color:#fbbf24;font-size:clamp(17px,5.4vw,22px)}
.pp .pp-hero .pp-acts{border-top:0;padding-top:0}
.pp .pp-hero .pp-acts .pp-mini{min-height:42px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.12);color:#fff;font-size:13px}
.pp .pp-hero .pp-acts .pp-mini.danger{background:#dc2626;border-color:#dc2626;color:#fff}
.pp .pp-note-lock{display:flex;gap:10px;align-items:center;padding:12px 14px;border-radius:16px;background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;font-size:13px;font-weight:600;line-height:1.35}
.pp .pp-h{margin:2px 2px -6px;font-size:13px;font-weight:800;color:var(--m,#64748b)}
.pp .pp-main{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(0,1fr);gap:10px}
.pp .pp-main .pp-t{min-height:108px;border-radius:20px;font-size:17px;box-shadow:0 12px 24px rgba(29,78,216,.22)}
.pp .pp-main .pp-t small{font-size:11px;font-weight:600;opacity:.85}
.pp .pp-main .pp-t svg{width:32px;height:32px}
.pp .pp-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.pp .pp-c{position:relative;width:auto;margin:0;display:flex;align-items:center;gap:11px;min-height:66px;padding:11px 12px;border-radius:16px;border:1px solid rgba(100,116,139,.22);background:var(--c,#fff);color:inherit;font-size:14px;font-weight:700;text-align:left;cursor:pointer;box-shadow:0 6px 16px rgba(15,23,42,.06)}
.pp .pp-c:last-child:nth-child(odd){grid-column:1/-1}
.pp .pp-ic{flex:0 0 40px;height:40px;border-radius:12px;display:flex;align-items:center;justify-content:center;color:#fff}
.pp .pp-ic svg{width:22px;height:22px;stroke:currentColor;fill:none;stroke-width:2.1;stroke-linecap:round;stroke-linejoin:round}
.pp .pp-c.client .pp-ic{background:#15803d}.pp .pp-c.dette .pp-ic{background:#b45309}.pp .pp-c.anom .pp-ic{background:#dc2626}
.pp .pp-c.msg .pp-ic{background:#0369a1}.pp .pp-c.stock .pp-ic{background:#6d28d9}.pp .pp-c.calc .pp-ic{background:#475569}.pp .pp-c.profil .pp-ic{background:#1d4ed8}
.pp .is-locked{filter:saturate(.45);opacity:.72}
.pp .is-locked::after{content:"🔒";position:absolute;top:6px;right:8px;font-size:12px}
.pp .pp-main .pp-t{position:relative}
.pp .pp-t:active,.pp .pp-c:active{transform:scale(.97)}
.pp button:focus-visible{outline:3px solid #f59e0b;outline-offset:2px}
.pp .pp-past{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:13px;font-weight:700}
.pp .pp-past .pp-find{margin-left:auto}
.pp .pp-kpis{grid-template-columns:1fr 1fr}
.pp .pp-k.rec,.pp .pp-fuels{grid-column:1/-1}
.pp .pp-k.rec b{font-size:clamp(26px,8vw,34px)}
.pp .pp-k.det{grid-column:1/-1;border-top:1px solid rgba(255,255,255,.12);border-left:0}
.pp .pp-fuels{padding:0 10px 6px}
.pp .pp-fr{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 0;border-top:1px solid rgba(255,255,255,.12);font-size:13px;font-weight:700;color:#e2e8f0}
.pp .pp-fr small{margin-left:8px;font-weight:600;color:#94a3b8}
.pp .pp-fr b{color:#fff;font-variant-numeric:tabular-nums;white-space:nowrap}
/* En-tête de l'accueil : uniquement les couleurs du système (2027-01-02) */
.pp .pp-head{background:var(--hd-bg,var(--sb-bg));color:#fff;border-radius:18px;padding:16px;box-shadow:var(--shadow)}
.pp .pp-head .pp-ini{flex:0 0 56px;height:56px;border-radius:16px;display:flex;align-items:center;justify-content:center;background:var(--c);color:var(--t);font-weight:800;font-size:19px}
.pp .pp-head .pp-id{min-width:0}
.pp .pp-head .pp-hi{font-size:12px;opacity:.75}
.pp .pp-head .pp-name{color:#fff}
.pp .pp-head .pp-st{color:inherit;opacity:.85;text-transform:none;letter-spacing:0;font-weight:600;overflow-wrap:anywhere}
.pp .pp-head .pp-day{margin-top:12px;padding-top:10px;border-top:1px solid rgba(255,255,255,.18);font-size:12px;opacity:.8}
.pp .pp-head .pp-day::first-letter{text-transform:uppercase}
.pp .pp-head .pp-q{display:inline-flex;margin-top:8px;padding:5px 12px;border-radius:999px;background:var(--g-bg);color:var(--g-text)}
.pp .pp-head .pp-q.off{background:var(--o-bg);color:var(--o-text)}
.pp .pp-head .pp-timer{background:transparent;color:inherit;padding:0}
.pp .pp-head .pp-acts{border-top:0;padding-top:0}
#pg .pp .pp-head .pp-acts .pp-mini{min-height:42px;border:0;background:var(--c);color:var(--t);font-size:13px}
#pg .pp .pp-head .pp-acts .pp-mini.danger{background:var(--r);color:#fff}
@media (max-width:400px){.pp .pp-c{gap:8px;padding:10px 8px;font-size:13px}.pp .pp-ic{flex-basis:34px;height:34px;border-radius:10px}.pp .pp-ic svg{width:19px;height:19px}}
@media (prefers-reduced-motion:no-preference){.pp>*{animation:pp-in .28s ease-out both}@keyframes pp-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}}
:root[data-theme="dark"] .pp .pp-note-lock,body.dark .pp .pp-note-lock{background:#2a1a0c;border-color:#7c2d12;color:#fdba74}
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
    stock: '<svg viewBox="0 0 24 24"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="M3.3 7 12 12l8.7-5M12 22V12"/></svg>',
    msg: '<svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    profil: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3"/><path d="M6.2 18.2a7 7 0 0 1 11.6 0"/></svg>'
  };

  // ---- Données : GET /shifts/current (quart, pompes, compteurs) et GET /sales (ventes du pompiste) ----
  const num = v => Number(v || 0);
  const quartOuvert = cu => !!(cu && cu.id && !cu.closed_at);
  const recette = cu => (cu.pumps || []).reduce((s, p) => s + num(p.recette), 0);
  const dettes = cu => num(cu.credit && cu.credit.total);
  const boutique = cu => num(cu.sales && cu.sales.total);
  // Recette par carburant : les carburants des compteurs du compte (à 0 tant que rien n'est vendu), puis les ventes par pompe.
  function parCarburant(cu) {
    const m = new Map();
    const ligne = (id, nom) => { const k = String(id); if (!m.has(k)) m.set(k, { nom: nom || 'Carburant', recette: 0, volume: 0 }); return m.get(k); };
    const miennes = new Set((cu.pumps || []).map(p => String(p.pump_id)));
    (cu.counters || []).filter(c => miennes.has(String(c.pump_id))).forEach(c => ligne(c.product_id, c.product));
    (cu.pumps || []).forEach(p => (p.products || []).forEach(x => { const l = ligne(x.product_id, x.name); l.recette += num(x.recette); l.volume += num(x.volume); }));
    return [...m.values()];
  }
  const pad = n => String(n).padStart(2, '0');
  function heureOuverture(cu) {
    if (!cu.opened_at) return '';
    const d = new Date(cu.opened_at);
    return isNaN(d) ? '' : d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }
  function chrono(cu) {
    const t = new Date(cu.opened_at).getTime();
    if (isNaN(t)) return '--:--:--';
    const s = Math.max(0, Math.floor((Date.now() - t) / 1000));
    return pad(Math.floor(s / 3600)) + ':' + pad(Math.floor((s % 3600) / 60)) + ':' + pad(s % 60);
  }
  // Compteurs d'une pompe. L'index final n'est relevé qu'à la clôture : tant qu'il est absent, l'index affiché
  // est calculé (ancien index + volume des ventes carburant du même produit sur cette pompe). Si deux compteurs
  // de la pompe vendent le même produit, le volume ne peut pas être attribué : il n'est pas affiché.
  function compteurs(cu, p) {
    const list = (cu.counters || []).filter(c => String(c.pump_id) === String(p.pump_id));
    return list.map(c => {
      const old = num(c.index_start);
      let cur = null, vol = null;
      if (c.index_end != null) { cur = num(c.index_end); vol = cur - old; }
      else if (list.filter(x => String(x.product_id) === String(c.product_id)).length === 1) {
        vol = (p.products || []).filter(x => String(x.product_id) === String(c.product_id)).reduce((a, x) => a + num(x.volume), 0);
        cur = old + vol;
      }
      return { n: c.counter_number, fuel: c.product || '', old, cur, vol, calcule: c.index_end == null };
    });
  }

  let LAST = null, SEL = null, TICK = null;
  const pumpLabel = p => (p.number != null ? 'Pompe ' + p.number : (p.name || 'Pompe'));
  const selPompe = cu => { const ps = cu.pumps || []; return ps.find(x => String(x.pump_id) === String(SEL)) || ps[0] || null; };

  function tabsHtml(cu) {
    const ps = cu.pumps || [];
    if (ps.length < 2) return '';
    const p = selPompe(cu);
    return ps.map(x => `<button class="pp-tab${p && String(p.pump_id) === String(x.pump_id) ? ' on' : ''}" onclick="pompisteSelectPump('${esc(String(x.pump_id))}')">${esc(pumpLabel(x))}</button>`).join('');
  }
  function metersHtml(cu) {
    const p = selPompe(cu);
    if (!p) return '<div class="pp-empty">Aucune pompe active sur cette station.</div>';
    const cs = compteurs(cu, p);
    const box = (c, i) => `<div class="pp-m${i % 2 ? ' alt' : ''}">
        <div class="pp-mtop"><span>Compteur ${esc(String(c.n))}</span><span class="pp-fuel">${esc(c.fuel)}</span></div>
        <div class="pp-mrow"><span>Ancien :</span><span>${esc(nfr(c.old, 1))}</span></div>
        <div class="pp-mcur">${c.cur == null ? '—' : esc(nfr(c.cur, 1))}</div>
        <div class="pp-mvol">${c.vol == null ? '—' : '+ ' + esc(nfr(c.vol, 1)) + ' L'}</div>
      </div>`;
    return `<div class="pp-mh"><div class="pp-mt">⛽ Index — ${esc(pumpLabel(p))}</div><span class="pp-badge">Total : ${esc(nfr(p.volume, 1))} L</span></div>
      ${cs.length ? `<div class="pp-mg">${cs.map(box).join('')}</div>` : '<div class="pp-empty">Aucun compteur configuré pour cette pompe.</div>'}
      ${cs.some(c => c.calcule) ? '<div class="pp-note">Index calculé : ancien index + ventes enregistrées. L\'index final est relevé à la clôture du quart.</div>' : ''}`;
  }
  function feedHtml(rows) {
    if (rows == null) return '<div class="pp-empty">Journal indisponible pour le moment.</div>';
    if (!rows.length) return '<div class="pp-empty">Aucune opération enregistrée sur ce quart.</div>';
    return rows.map(r => {
      const t = new Date(r.sold_at);
      const h = isNaN(t) ? '' : t.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      const lib = r.kind === 'carburant' ? 'Vente carburant' : r.kind === 'produits' ? 'Vente produits' : 'Vente';
      return `<div class="pp-it"><div><b>${lib}</b><small>${esc(h)}${r.invoice_no ? ' • N° ' + esc(String(r.invoice_no)) : ''}</small></div><b class="amt">${esc(nfr(r.total))} FCFA</b></div>`;
    }).join('');
  }

  window.pompisteSelectPump = function (id) {
    SEL = id;
    const t = document.getElementById('pp-tabs'), m = document.getElementById('pp-meters');
    if (LAST && t) t.innerHTML = tabsHtml(LAST);
    if (LAST && m) m.innerHTML = metersHtml(LAST);
  };
  window.pompistePointCaisse = function () {
    const cu = LAST;
    if (!quartOuvert(cu)) { (typeof toast === 'function' ? toast : alert)('Aucun quart ouvert.'); return; }
    const station = (ME.stations || []).find(s => String(s.id) === String(SID))?.name || '';
    const lignes = (cu.pumps || []).map(p => `<br><strong>${esc(pumpLabel(p))} :</strong> ${esc(nfr(p.recette))} FCFA • ${esc(nfr(p.volume, 1))} L`).join('');
    modal('<h3>Point de caisse</h3><p style="line-height:1.7;font-size:14px">'
      + `<strong>Station :</strong> ${esc(station)}<br><strong>Opérateur :</strong> ${esc(ME.full_name || ME.login || '')}<br>`
      + `<strong>Recette carburant :</strong> ${esc(nfr(recette(cu)))} FCFA<br><strong>Dettes accordées :</strong> ${esc(nfr(dettes(cu)))} FCFA`
      + (cu.expenses ? `<br><strong>Dépenses :</strong> ${esc(nfr(num(cu.expenses.total)))} FCFA` : '') + lignes
      + '</p><button type="button" class="btn" onclick="closeM()" style="width:100%">Fermer</button>');
  };
  function anomalie() {
    if (!SH || !SH.id || SH.closed_at) { (typeof toast === 'function' ? toast : alert)('Aucun quart ouvert.'); return; }
    anom(SH.id);
  }
  window.pompisteAnomalie = anomalie;

  // Vente, scan et anomalie exigent un quart ouvert (règle serveur) : on l'explique au lieu de laisser une impasse.
  const peutOuvrirQuart = () => can('shift.open') && typeof openQ === 'function';
  const messagerieVisible = () => (!!VM.msg || (typeof V === 'object' && !!V.msg)) && (typeof canView !== 'function' || canView('msg'));
  const ferme = '<button type="button" class="b2" onclick="closeM()" style="width:100%">Fermer</button>';
  const lien = (vue, texte) => `<button type="button" class="btn" style="width:100%;margin-bottom:8px" onclick="closeM();go('${vue}')">${texte}</button>`;

  window.pompisteAction = function (nom) {
    if (!quartOuvert(LAST)) {
      modal('<h3>Aucun quart ouvert</h3><p style="font-size:14px;line-height:1.6">'
        + (peutOuvrirQuart() ? 'Ouvrez un quart pour continuer.' : 'Demandez à votre responsable d’ouvrir un quart et de vous y affecter.') + '</p>'
        + (peutOuvrirQuart() ? '<button type="button" class="btn" style="width:100%;margin-bottom:8px" onclick="closeM();openQ()">Ouvrir un quart</button>' : '')
        + (messagerieVisible() ? lien('msg', 'Écrire au responsable') : '') + lien('quart', 'Voir les quarts') + ferme);
      return;
    }
    if (nom === 'vente') addS(); else if (nom === 'scan') openScanSale(); else anomalie();
  };

  // « Dette » : les crédits accordés sur le quart, distincts de la liste des clients.
  window.pompisteDettes = function () {
    const credit = quartOuvert(LAST) && can('sale.credit');
    modal('<h3>Dettes du quart</h3><p style="font-size:14px;line-height:1.7">'
      + (quartOuvert(LAST) ? `<strong style="font-size:24px">${esc(nfr(dettes(LAST)))} FCFA</strong><br>accordés sur ce quart.` : 'Aucun quart ouvert.')
      + (can('sale.credit') ? '' : '<br>La vente à crédit doit être autorisée par votre gérant.') + '</p>'
      + (credit ? '<button type="button" class="btn" style="width:100%;margin-bottom:8px" onclick="closeM();addS()">Nouvelle vente à crédit</button>' : '')
      + lien('cli', 'Voir les clients') + ferme);
  };

  function html(cu, ventes) {
    const ouvert = quartOuvert(cu);
    const station = (ME.stations || []).find(s => String(s.id) === String(SID))?.name || '';
    const now = new Date();
    const date = now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    const salut = now.getHours() >= 18 || now.getHours() < 4 ? 'Bonsoir' : 'Bonjour';
    const peutClore = ouvert && can('shift.close') && typeof VM.clot === 'function';
    const statut = ouvert
      ? `<div class="pp-q"><span>● Quart ouvert${heureOuverture(cu) ? ' depuis ' + esc(heureOuverture(cu)) : ''}</span><span class="pp-timer" id="pp-timer">${esc(chrono(cu))}</span></div>`
      : '<div class="pp-q off">Aucun quart ouvert</div>';
    const actions = ouvert
      ? `<div class="pp-acts${peutClore ? '' : ' one'}"><button type="button" class="pp-mini" onclick="pompistePointCaisse()">📊 Point de caisse</button>${peutClore ? '<button type="button" class="pp-mini danger" onclick="go(\'clot\')">🔒 Clôturer le quart</button>' : ''}</div>`
      : (peutOuvrirQuart() ? '<div class="pp-acts one"><button type="button" class="pp-mini" onclick="openQ()">🕘 Ouvrir un quart</button></div>' : '');
    const cuves = typeof canView === 'function' && canView('cuves');
    const lock = ouvert ? '' : ' is-locked';
    const carte = (cls, icone, texte, action) => `<button type="button" class="pp-c ${cls}" onclick="${action}"><span class="pp-ic">${ICON[icone]}</span><span>${texte}</span></button>`;
    return `<div class="pp">
      <header class="pp-head"><div class="pp-top"><span class="pp-ini" aria-hidden="true">${esc(initials(ME.full_name || ME.login || ''))}</span><div class="pp-id"><div class="pp-hi">${salut}</div><div class="pp-name">${esc(ME.full_name || ME.login || '')}</div><div class="pp-st">Pompiste · ${esc(station)}</div></div></div>
        <div class="pp-day">${esc(date)}</div>${statut}${actions}</header>
      ${ouvert ? window.quartMesCartesHtml(cu, ME.full_name || ME.login || '') : ''}
      ${ouvert ? '' : `<div class="pp-note-lock"><span aria-hidden="true">🔒</span><span>Vente, scan et anomalie s’activent dès l’ouverture d’un quart.</span></div>`}
      <div class="pp-main">
        <button type="button" class="pp-t vente${lock}" onclick="pompisteAction('vente')">${ICON.vente}<span>Vente</span><small>Carburant ou produit</small></button>
        <button type="button" class="pp-t scan${lock}" onclick="pompisteAction('scan')">${ICON.scan}<span>Scan</span><small>QR de la pompe</small></button>
      </div>
      <div class="pp-tabs" id="pp-tabs"${ouvert && (cu.pumps || []).length > 1 ? '' : ' hidden'}>${ouvert ? tabsHtml(cu) : ''}</div>
      ${ouvert ? `<div class="pp-card" id="pp-meters">${metersHtml(cu)}</div>` : ''}
      <div class="pp-h">Suivi</div>
      <div class="pp-grid">
        ${carte('client', 'client', 'Clients', "go('cli')")}
        ${carte('dette', 'dette', 'Dettes', 'pompisteDettes()')}
        ${carte('anom' + lock, 'anom', 'Anomalie', "pompisteAction('anomalie')")}
        ${messagerieVisible() ? carte('msg', 'msg', 'Messagerie', "go('msg')") : ''}
        ${cuves ? carte('stock', 'stock', 'Cuves / Stock', "go('cuves')") : ''}
      </div>
      <div class="pp-h">Outils</div>
      <div class="pp-grid">
        ${carte('calc', 'calc', 'Calculatrice', 'window.smpOpenCalc&&window.smpOpenCalc()')}
        ${carte('profil', 'profil', 'Profil', "go('moi')")}
      </div>
      <div class="pp-card pp-past"><span>Quarts passés</span><label class="pp-find" title="Chercher un quart passé"><span aria-hidden="true">🔎</span><input type="date" id="pp-day" aria-label="Chercher un quart par date" max="${now.toLocaleDateString('sv-SE')}" onchange="pompisteChercheQuart(this.value)"></label></div>
      <div id="pp-hist" aria-live="polite"></div>
      ${ouvert ? `<div class="pp-card"><div class="pp-feed-h"><span>Dernières opérations du quart</span></div><div id="pp-feed">${feedHtml(ventes)}</div></div>` : ''}
    </div>`;
  }

  // Ventes du quart : GET /sales (un pompiste ne reçoit que les siennes), 5 plus récentes.
  async function ventesDuQuart(cu) {
    try {
      const ymd = d => d.toLocaleDateString('sv-SE');
      const rows = await G(`/sales?from=${ymd(new Date(cu.opened_at || Date.now()))}&to=${ymd(new Date())}`);
      return (rows || []).filter(r => String(r.shift_id) === String(cu.id) && r.status === 'valide')
        .sort((a, b) => new Date(b.sold_at) - new Date(a.sold_at)).slice(0, 5);
    } catch (e) { return null; }
  }

  // Recherche d'un quart passé par date : GET /shifts?from&to (le serveur limite la liste aux droits du compte).
  let HREQ = 0;
  function histHtml(jour, rows) {
    const titre = new Date(jour + 'T12:00:00').toLocaleDateString('fr-FR');
    const heure = v => (v ? new Date(v).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '—');
    const corps = rows.length
      ? rows.map(q => `<div class="pp-it"><div>Quart N° ${esc(q.number)} · ${esc(q.kind || '')}<small>${esc(heure(q.opened_at))} → ${esc(heure(q.closed_at))} · ${esc(({ ferme: 'Fermé', ouvert: 'Ouvert', annule: 'Annulé' })[q.status] || q.status || '')}</small></div>${q.status === 'ferme' ? `<button type="button" class="b2" onclick="pompisteMesVentes(${Number(q.id)})">Mes ventes</button>` : ''}</div><div id="pp-mv-${Number(q.id)}" class="pp-empty"></div>`).join('')
      : '<div class="pp-empty">Aucun quart trouvé à cette date.</div>';
    return `<div class="pp-card"><div class="pp-feed-h"><span>Quarts du ${esc(titre)}</span><button type="button" class="b2" style="width:auto;margin:0;padding:4px 10px" onclick="pompisteChercheQuart('')" aria-label="Fermer la recherche">✕</button></div>${corps}</div>`;
  }
  window.pompisteMesVentes = async function (id) {
    const box = document.getElementById('pp-mv-' + Number(id)); if (!box) return;
    box.textContent = 'Chargement…';
    try {
      const j = await G(`/shifts/${Number(id)}/sales`), m = j.summary || {};
      box.innerHTML = `${esc(Number(m.count || 0) + ' vente(s) · ' + nfr(Number(m.total || 0)) + ' FCFA')} <button type="button" class="b2" style="width:auto;margin:0 0 0 6px;padding:2px 8px" onclick="go('rapq',${Number(id)})">Mon rapport</button>`;
    } catch (e) { box.textContent = (e && e.message) || 'Chargement impossible'; }
  };
  window.pompisteChercheQuart = async function (jour) {
    const box = document.getElementById('pp-hist'); if (!box) return;
    const n = ++HREQ;
    if (!jour) { box.innerHTML = ''; const i = document.getElementById('pp-day'); if (i) i.value = ''; return; }
    box.innerHTML = '<div class="pp-card"><div class="pp-empty">Recherche…</div></div>';
    try {
      const rows = await G(`/shifts?from=${encodeURIComponent(jour)}&to=${encodeURIComponent(jour)}`);
      if (n === HREQ) box.innerHTML = histHtml(jour, rows || []);
    } catch (e) {
      if (n === HREQ) box.innerHTML = `<div class="pp-card"><div class="pp-empty">${esc((e && e.message) || 'Recherche impossible')}</div></div>`;
    }
  };

  // Vue « Accueil » : appelée par go('pompiste') ; le quart est rechargé pour que les chiffres soient à jour.
  if (typeof VM === 'object' && VM) {
    VM.pompiste = async function () {
      injectCss();
      let cu = null;
      try { cu = await G('/shifts/current?own=1'); } catch (e) { cu = null; }
      SH = cu; LAST = cu; if (!quartOuvert(cu)) SEL = null;
      const ventes = quartOuvert(cu) ? await ventesDuQuart(cu) : [];
      if (TICK) { clearInterval(TICK); TICK = null; }
      if (quartOuvert(cu)) {
        TICK = setInterval(() => {
          const el = document.getElementById('pp-timer');
          if (!el) { clearInterval(TICK); TICK = null; return; }
          el.textContent = chrono(cu);
        }, 1000);
      }
      return html(cu, ventes);
    };
  }
  if (typeof TITLES === 'object' && TITLES) TITLES.pompiste = ['Mon accueil'];
})();
