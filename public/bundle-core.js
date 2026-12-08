/* ==== /app.js ==== */
'use strict';
// Client web de Manager PRO : toutes les données et tous les calculs passent par l'API.
let TK = null, ME = null, SID = null, CUR = 'FCFA', cur = 'quart', arg, P = 'today', CA, CB, SH, PR = [], PSC = [], PT;
// Jetons de génération : empêchent une réponse d'une ancienne station/vue de repeupler l'écran après un changement.
let STATION_EPOCH = 0, NAV_EPOCH = 0;
try { TK = localStorage.getItem('smp-tk'); SID = localStorage.getItem('smp-sid'); } catch (e) {}
const keep = () => { try { TK ? localStorage.setItem('smp-tk', TK) : localStorage.removeItem('smp-tk'); SID ? localStorage.setItem('smp-sid', SID) : localStorage.removeItem('smp-sid'); } catch (e) {} };
/** Nettoyage strict de la session navigateur.
 *  Corrige le bug de confusion de rôles lors de connexions successives (A se déconnecte → B se connecte)
 *  en effaçant le jeton, la station et tout état volatil, tout en conservant les thèmes personnels (clés smp-theme-user-*). */
const clearSession = () => {
  try {
    localStorage.removeItem('smp-tk');
    localStorage.removeItem('smp-sid');
    // Nettoyer d'éventuelles clés de cache volatiles (ne pas toucher aux thèmes par utilisateur)
    const toRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('smp-') && !k.startsWith('smp-theme-user-')) toRemove.push(k);
    }
    toRemove.forEach(k => localStorage.removeItem(k));
  } catch (e) {}
};
/** Remise à zéro complète de l'état mémoire (obligatoire avant chaque login / après logout). */
const resetInMemoryState = () => {
  TK = null; ME = null; SID = null; STATION_EPOCH++; NAV_EPOCH++; CUR = 'FCFA'; cur = 'quart'; arg = undefined; P = 'today';
  CA = undefined; CB = undefined; SH = undefined; PR = []; PSC = []; PT = undefined;
  try { if (typeof NAV_HISTORY !== 'undefined') NAV_HISTORY.length = 0; } catch (_) {}
  try { if (typeof updateBackBtn === 'function') updateBackBtn(); } catch (_) {}
};
const accessError = e => !!e && (e.status === 401 || e.status === 403 || /permission|accès.*refus|non authent|interdit|non inclus|licence.*expir/i.test(String(e.message || '')));
const defaultView = () => {
  if (ME?.is_global && typeof VM.admin === 'function') return 'admin';
  if (typeof window.isPompisteMobile === 'function' && window.isPompisteMobile() && typeof VM.pompiste === 'function') return 'pompiste';
  return Object.keys(V || {}).find(k => canView(k) && typeof VM[k] === 'function') || 'dash';
};
const $ = s => document.querySelector(s), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), jsArg = s => esc(JSON.stringify(String(s ?? '')).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')), fl = n => Math.round((+n || 0) * 100) / 100;
const loc = () => (typeof I18N !== 'undefined' ? I18N.locale() : 'fr-FR');
/* A5 — affichage uniforme à la française (jamais de modification des valeurs stockées) */
const nfr = (n, max) => new Intl.NumberFormat(loc(), { maximumFractionDigits: max }).format(+n || 0).replace(/^-/, '−');
const f = n => nfr(fl(n), 2) + ' ' + CUR;                                   // montant : « 2 845 000 FCFA », « −2 500 FCFA »
const fq = (n, unit = 'L') => nfr(n, 3) + (unit ? ' ' + unit : '');          // quantité : « 1 840,5 L »
const dt = t => t ? new Date(t).toLocaleString(loc(), { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';   // « 21/10/2026 16:53 »
const dts = t => t ? new Date(t).toLocaleString(loc(), { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';   // secondes : journal d'audit seulement
const STATUS_FR = { valide: 'Validé', cloture: 'Clôturé', ouvert: 'Ouvert', annule: 'Annulé', facture: 'Facturé', recu: 'Reçu', commande: 'Commandé', active: 'Actif', inactive: 'Inactif' };
const stFr = s => STATUS_FR[String(s ?? '').trim().toLowerCase()] || (s ?? '');
const errMsg = e => e.message + (Array.isArray(e.details) && e.details.length ? ' : ' + e.details.map(d => typeof d == 'string' ? d : d.description).join(' ; ') : '');
/* ---------- Identité de l'application : nom, slogan, logo (configuration centralisée, modifiable par l'administrateur) ----------
   Un seul point de vérité : BRAND, alimenté par GET /api/branding. Aucun nom n'est codé dans les pages : tout élément portant
   data-brand="name|tagline|mark" est mis à jour automatiquement (connexion, navigation, titre du navigateur, favicon…). */
const BRAND_DEFAULT = {
  name: 'Station Manager PRO', tagline: 'Gestion intelligente de votre station-service',
  has_logo: false, has_favicon: false, v: 0,
  login_bg_color: '#0a6b5c', has_login_bg_image: false,
  ad_title: 'PANNEAU PUBLICITAIRE', ad_text: '', ad_enabled: true
};
let BRAND = { ...BRAND_DEFAULT };
const brandName = () => (BRAND.name && BRAND.name.trim()) || BRAND_DEFAULT.name;
const brandInitial = () => (brandName().trim().charAt(0) || 'S').toUpperCase();
const brandMarkInner = () => BRAND.has_logo ? `<img src="/api/branding/logo?v=${BRAND.v}" alt="">` : '<img src="/icons/icon-192.png" alt="Station Manager PRO">';   // sans logo téléversé : logo Manager Pro par défaut
/** Bandeau publicitaire dashboard (configurable SuperAdmin). */
window.adPanelHtml = function () {
  if (!BRAND.ad_enabled) return '';
  const title = BRAND.ad_title || 'PANNEAU PUBLICITAIRE';
  const text = BRAND.ad_text || '';
  if (!title && !text) return '';
  return `<div class="ad-panel" role="complementary" aria-label="Panneau publicitaire">
    <div class="ad-panel-inner"><b>${esc(title)}</b>${text ? `<p>${esc(text)}</p>` : ''}</div>
  </div>`;
};
function applyBrand() {
  // Identité plateforme (Manager Pro) : login, pages publiques, SuperAdmin.
  // Comptes clients : les éléments data-brand-scope="tenant" ne sont PAS écrasés par le logo / nom du site.
  const isClientSession = !!(typeof ME !== 'undefined' && ME && !ME.is_global);
  const platformOnly = (e) => !isClientSession || e.getAttribute('data-brand-scope') !== 'tenant';
  document.title = isClientSession
    ? ((typeof AP !== 'undefined' && AP && AP.station && (AP.station.name || AP.station.client_name)) || brandName())
    : brandName();
  document.querySelectorAll('[data-brand="name"]').forEach(e => {
    if (!platformOnly(e)) return;
    e.textContent = brandName();
    if (typeof fitNavName === 'function') fitNavName();
  });
  document.querySelectorAll('[data-brand="tagline"]').forEach(e => {
    if (!platformOnly(e)) return;
    e.textContent = BRAND.tagline || ''; e.hidden = !BRAND.tagline;
  });
  document.querySelectorAll('[data-brand="mark"]').forEach(e => {
    if (!platformOnly(e)) return;
    e.innerHTML = brandMarkInner(); e.classList.add('has-img');
  });
  const d = document.querySelector('meta[name="description"]'); if (d) d.content = brandName() + (BRAND.tagline ? ' – ' + BRAND.tagline : '');
  const ic = document.querySelector('link[rel="icon"]');
  const fill = BRAND.login_bg_color || '#0d7a6b';
  if (ic) ic.href = BRAND.has_favicon ? '/api/branding/favicon?v=' + BRAND.v
    : "data:image/svg+xml," + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' rx='20' fill='${fill}'/><text x='50' y='68' font-size='52' text-anchor='middle' fill='white' font-family='system-ui' font-weight='700'>${brandInitial()}</text></svg>`);
  // Panneau gauche connexion : couleur et/ou image de fond
  const lb = document.querySelector('.login-brand');
  if (lb) {
    const raw = String(BRAND.login_bg_color || '').toLowerCase();
    const custom = /^#[0-9a-f]{6}$/.test(raw) && raw !== '#0a6b5c' && raw !== '#0d7a6b';   // anciennes couleurs par défaut = nouveau design
    const color = custom ? raw : '#0c1f45';
    const lum = h => { const n = parseInt(h.slice(1, 7), 16), g = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * g(n >> 16 & 255) + .7152 * g(n >> 8 & 255) + .0722 * g(n & 255); };
    const second = custom ? color + 'cc' : '#123a7a';
    if (BRAND.has_login_bg_image) {
      lb.style.background = `linear-gradient(160deg, ${color}ee, ${second}99), url('/api/branding/login-bg?v=${BRAND.v}') center/cover no-repeat`;
      lb.style.color = '#fff';
    } else {
      lb.style.background = `linear-gradient(160deg, ${color}, ${second})`;
      lb.style.color = custom && lum(color) > .45 ? '#0f172a' : '#fff';   // texte toujours lisible sur la couleur choisie
    }
  }
}
async function loadBrand() {
  try { const r = await fetch('/api/branding', { cache: 'no-store' }); if (r.ok) BRAND = { ...BRAND_DEFAULT, ...(await r.json()) }; } catch (e) { /* hors ligne */ }
  applyBrand();
}
/* ---------- UI moderne : toast, skeleton, thème, focus ---------- */
let _toastTimer = null;
const toast = (m, type = '') => {
  const t = $('#toast');
  if (!t) return;
  clearTimeout(_toastTimer);
  t.textContent = m;
  t.className = type || '';
  t.classList.add('show');
  t.style.display = 'block';
  _toastTimer = setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => { t.style.display = 'none'; t.className = ''; }, 250);
  }, type === 'error' ? 6000 : 4000);
};
// Enveloppe d'action : affiche l'erreur dans un toast au lieu de la laisser remonter
const safe = fn => async (...a) => { try { await fn(...a); } catch (e) { toast(errMsg(e)); } };
const modal = h => { $('#m').style.display = 'flex'; $('#m').innerHTML = '<div>' + h + '</div>'; };
const closeM = () => { $('#m').style.display = 'none'; };
const ask = (m, cb) => {
  modal(`<p>${m}</p><div class="r"><button class="b2" onclick="closeM()">Annuler</button><button id="yes">Confirmer</button></div>`);
  $('#yes').onclick = async () => { closeM(); try { await cb(); } catch (e) { toast(errMsg(e), 'error'); } };
};
const skeleton = (type = 'page') => {
  if (type === 'cards') return `<div class="cards">${[1,2,3,4].map(() => '<div class="card skeleton sk-card"></div>').join('')}</div>`;
  if (type === 'table') return '<div class="tw skeleton sk-table"></div>';
  return skeleton('cards') + skeleton('table') + '<p class="sk-wait" role="status">Chargement en cours… le serveur met du temps à répondre. <button type="button" class="b2" onclick="location.reload()">Recharger la page</button></p>';
};

try { if (typeof I18N !== 'undefined') { document.documentElement.lang = I18N.getLang() === 'en' ? 'en' : 'fr'; const lb = document.getElementById('lang-toggle'); if (lb) lb.textContent = I18N.getLang() === 'fr' ? 'EN' : 'FR'; } } catch (e) {}
/* Phase 3 (universalité) : re-rendu au changement de langue.
   i18n.js est un module différé : il ne connaît ni `cur` ni `go`, il émet `langchange`.
   C'est ici, dans le script classique qui possède l'état de navigation, qu'on re-rend.
   Avant la phase 3, setLang() testait `global.cur` — toujours undefined, car `cur` est un
   `let` de ce fichier — et la page ne se mettait jamais à jour. */
window.addEventListener('langchange', e => {
  const initial = !!(e && e.detail && e.detail.initial);
  // Au chargement du module, l'interface n'est pas encore construite : rien à re-rendre.
  if (initial || !ME) return;
  try {
    if (typeof cur === 'string' && typeof go === 'function') go(cur, arg);
  } catch (_) {}
});
const theme = async () => {
  // Délègue à la bascule jour/nuit unifiée (bouton haut de page + menu profil)
  if (typeof window.toggleDayNight === 'function') return window.toggleDayNight();
  const d = document.documentElement;
  const next = d.dataset.theme === 'dark' ? 'light' : 'dark';
  const base = (typeof AP !== 'undefined' && AP.theme) || { primary: '#0a6b5c', secondary: '#647184' };
  const value = { mode: next, primary: base.primary || '#0a6b5c', secondary: base.secondary || '#647184' };
  if (typeof paint === 'function') paint(value); else d.dataset.theme = next;
  try { if (ME) localStorage.setItem('smp-theme-user-' + ME.id, JSON.stringify(value)); } catch (e) {}
  if (typeof window.savePersonalTheme === 'function') { try { await window.savePersonalTheme(value); } catch (e) { toast(errMsg(e), 'error'); } }
};
const toggleFocusMode = async () => {
  document.body.classList.toggle('focus-mode');
  const on = document.body.classList.contains('focus-mode');
  toast(on ? 'Mode Focus activé (écran simplifié)' : 'Mode Focus désactivé', on ? 'success' : '');
  if (on && typeof renderFocusQuickSale === 'function') {
    try {
      const html = await renderFocusQuickSale();
      const pg = document.getElementById('pg');
      if (pg) pg.innerHTML = html;
      const ttl = document.getElementById('ttl');
      if (ttl) ttl.textContent = 'Mode pompiste';
    } catch (e) { console.warn(e); }
  } else if (!on && typeof go === 'function') {
    go(cur || 'dash');
  }
};
const NAV_ICONS = {
  dash: '📊', quart: '⏱️', ventes: '🛒', prod: '📦', pompes: '⛽',
  cli: '👥', four: '🏭', achats: '🧾', vendeurs: '🏆', stations: '🏪',
  emp: '👤', caisse: '💰', alert: '🔔',
  audit: '📋', param: '⚙️'
};
const BOTTOM_KEYS = ['dash', 'quart', 'ventes', 'caisse', 'emp'];

window.apiMeterInfo = function () {
  const M = window.__apiMeter || [], c = {};
  M.forEach(x => { c[x[1]] = (c[x[1]] || 0) + 1; });
  const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
  return '(' + M.length + ' requêtes de cet écran en 1 min' + (top ? ', surtout ' + top[0] + ' ×' + top[1] : '') + ')';
};
async function api(m, p, b) {
  const requestSid = SID;
  const requestStationEpoch = STATION_EPOCH;
  const method = String(m || 'GET').toUpperCase();
  // Démarrage : lectures lancées en parallèle par boot() (prefetchBoot), consommées une seule fois, dans l'ordre d'origine.
  if (method === 'GET' && window.__pre && window.__pre[p]) { const pr = window.__pre[p]; delete window.__pre[p]; return pr; }
  // A8 — Mode démonstration : données d'exemple locales, écritures simulées (voir ext-aide-demo.js). Aucun appel réseau pour les données.
  if (window.SMP_DEMO && window.SMP_DEMO.state.active) return window.SMP_DEMO.handle(method, p, b);
  /* Compteur de requêtes (60 dernières secondes) : en cas de 429, le message dit combien de requêtes ont été envoyées et vers quelle route. */
  const nowT = Date.now(), M = (window.__apiMeter = window.__apiMeter || []);
  M.push([nowT, String(p).split('?')[0].replace(/\/\d+/g, '/:id')]); while (M.length && nowT - M[0][0] > 60000) M.shift();
  // Mesure des appels (diagnostic de lenteur, affichée par la fenêtre d'actualisation après 8 s) : 40 derniers appels.
  const LG = (window.__apiLog = window.__apiLog || []), lg = { p: String(p).split('?')[0], t0: performance.now(), t1: 0 };
  LG.push(lg); if (LG.length > 40) LG.shift();
  const doFetch = () => fetch('/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(TK && { Authorization: 'Bearer ' + TK }), ...(requestSid && { 'X-Station-Id': requestSid }) }, body: b ? JSON.stringify(b) : undefined });
  let r = await doFetch();
  /* 429 (trop de requêtes) : une nouvelle tentative automatique après la pause demandée (lectures et écritures idempotentes) */
  if (r.status === 429 && method !== 'POST') {
    const ra = Number(r.headers.get('Retry-After')) || 2;
    await new Promise(ok => setTimeout(ok, Math.min(Math.max(ra, 1), 5) * 1000));
    r = await doFetch();
  }
  const j = await r.json().catch(() => null);
  lg.t1 = performance.now();
  // Les lectures en cours pour l'ancienne station ne doivent jamais alimenter la nouvelle vue.
  if (method === 'GET' && requestStationEpoch !== STATION_EPOCH) {
    throw Object.assign(new Error('Lecture obsolète après changement de station'), { code: 'STALE_STATION_RESPONSE', stale: true });
  }
  if (r.status === 401 && TK && p !== '/auth/login') {
    resetInMemoryState();
    clearSession();
    showLogin();
    throw Object.assign(new Error('Session expirée : reconnectez-vous'), { status: 401 });
  }
  if (!r.ok) {
    if (r.status === 403 && j && j.code === 'LICENSE_EXPIRED' && typeof window.__onLicenseExpired === 'function') {
      try { window.__onLicenseExpired(j); } catch (_) {}
    }
    throw Object.assign(new Error((j && j.error) || (r.status === 429 ? 'Trop de requêtes : patientez quelques secondes puis réessayez. ' + window.apiMeterInfo() : 'Erreur ' + r.status)), { details: j && j.details, status: r.status, code: j && j.code });
  }
  return j;
}
const G = p => api('GET', p), Po = (p, b) => api('POST', p, b), Pu = (p, b) => api('PUT', p, b);
const T = (h, r, oc) => `<div class="tw"><table><thead><tr>${h.map(x => `<th>${x}`).join('')}</tr></thead><tbody>${r.map((x, i) => `<tr ${oc && oc(i) ? `onclick="${oc(i)}"` : ''}>${x.map(y => `<td>${y}`).join('')}</tr>`).join('') || `<tr><td colspan="${h.length}">${esc(tr('no_data', 'Aucune donnée'))}</td></tr>`}</tbody></table></div>`;
const flt = i => { const q = i.value.toLowerCase(); document.querySelectorAll('#pg tbody tr').forEach(r => r.hidden = !r.textContent.toLowerCase().includes(q)); };
function form(t, fs, v, ok, extra = '') {
  let packBar = '';
  try {
    if (typeof authPacksExtraHtml === 'function' && /licence|contrat|client|autorisation/i.test(String(t))) {
      packBar = authPacksExtraHtml();
    }
  } catch (_) {}
  // Grouper visuellement les labels d'autorisations par préfixe
  const htmlFields = fs.map(([k, l, ty, o]) => {
    const lab = `<label data-fkey="${esc(k)}">${l}${ty == 's' ? `<select id="f_${k}" onchange="typeof updateAuthSummary==='function'&&updateAuthSummary()">${o.map(x => { const a = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(a[0])}" ${String(a[0]) == String(v[k]) ? 'selected' : ''}>${esc(a[1])}</option>`; }).join('')}</select>` : ty == 'textarea' ? `<textarea id="f_${k}" rows="8" style="width:100%;font-family:monospace;font-size:12px">${esc(v[k] ?? '')}</textarea>` : `<input id="f_${k}" type="${ty || 'text'}" step="any" value="${esc(v[k] ?? '')}">`}</label>`;
    return lab;
  }).join('');
  modal(`<h3>${t}</h3>${packBar}<div class="g" style="max-height:55vh;overflow:auto">${htmlFields}</div>${extra}<div class="r"><button class="b2" onclick="closeM()">${esc(tr('cancel', 'Annuler'))}</button><button id="ok">${esc(tr('save', 'Enregistrer'))}</button></div>`);
  try { if (typeof updateAuthSummary === 'function') setTimeout(updateAuthSummary, 50); } catch (_) {}
  $('#ok').onclick = async () => { const b = $('#ok'); b.disabled = true; try { const d = {}; for (const [k, , ty] of fs) { const x = $('#f_' + k).value; d[k] = ty == 'number' ? (parseFloat(x) || 0) : x; } await ok(d); } catch (e) { toast(errMsg(e)); } b.disabled = false; };
}
const V = { dash: ['Tableau de bord', 'report.view|finance.view'], quart: ['Quarts de service', 'shift.open|shift.close|report.view|shift.report.own|sale.create'], ventes: ['Ventes', 'sale.create'], prod: ['Produits et stock', 'stock.adjust|price.edit|sale.create|report.view'], pompes: ['Pompes et compteurs', 'settings.edit|shift.open'], cli: ['Clients', 'customer.view|sale.create'], four: ['Fournisseurs et achats', 'supplier.view|purchase.manage|purchase.pay|stock.adjust'], achats: ['Achats', 'supplier.view|purchase.manage|purchase.pay|stock.adjust'], vendeurs: ['Vendeurs & commissions', 'commission.own|commission.manage|report.view|hr.view|settings.edit|sale.create'], stations: ['Mes stations', 'settings.edit|user.manage|report.view'], emp: ['Employés', 'settings.edit|hr.view|hr.manage|hr.employee.view'], caisse: ['Caisse et dépenses', 'cash.manage|finance.view|expense.create'], alert: ['Alertes', 'settings.edit|user.manage'], audit: ["Journal d'audit", 'audit.view'], param: ['Utilisateurs', 'user.manage'] };
/* Phase 3 (universalité) : libellé traduit d'une vue.
   Le module i18n est différé (type="module") : au moment où ce script s'exécute, `window.t`
   n'existe pas encore. On retombe alors sur le libellé français de V, qui est la valeur
   d'origine — aucun écran ne change. Une fois le module chargé, il émet `langchange` et
   l'interface se re-rend avec les libellés traduits. */
const NAV_I18N = { dash: 'nav_dashboard', quart: 'nav_shifts', ventes: 'nav_sales', prod: 'nav_stock', pompes: 'nav_pumps', cli: 'nav_customers', four: 'nav_suppliers', achats: 'nav_purchases', vendeurs: 'nav_sellers', stations: 'nav_stations', emp: 'nav_employees', caisse: 'nav_cash', alert: 'nav_alerts', audit: 'nav_audit', param: 'nav_users' };
const navLabel = k => {
  const fr = (V[k] && V[k][0]) || k;
  const key = NAV_I18N[k];
  if (!key || typeof window.t !== 'function') return fr;
  try { return window.t(key) || fr; } catch (_) { return fr; }
};
/* Phase 3 (universalité) : traduction avec repli explicite sur le texte français d'origine.
   Même contrat que tf() dans i18n.js, mais tolérant au chargement différé du module :
   tant que `window.tf` n'existe pas, on renvoie le libellé français — l'écran FR reste
   identique, et le module émet `langchange` une fois chargé pour re-rendre la vue. */
const tr = (key, fr, vars) => {
  if (typeof window.tf === 'function') { try { return window.tf(key, fr, vars); } catch (_) {} }
  return fr;
};
/* Statut traduit (les valeurs stockées ne changent jamais : seul l'affichage est traduit). */
const STATUS_KEY = { valide: 'status_valide', cloture: 'status_cloture', ouvert: 'status_ouvert', annule: 'status_annule', facture: 'status_facture', recu: 'status_recu', commande: 'status_commande', active: 'status_active', inactive: 'status_inactive' };
const stTr = s => {
  const raw = String(s ?? '').trim().toLowerCase();
  const key = STATUS_KEY[raw];
  return key ? tr(key, STATUS_FR[raw] || (s ?? '')) : (s ?? '');
};
const featTruthy = (v) => v === true || v === 'true' || v === 1 || v === '1';
const featOff = (v) => v === false || v === 'false' || v === 0 || v === '0';
const contractAllowsView = k => {
  const c = ME?.contract;
  if (!c || c.unrestricted) return true;
  if (c.suspended) return false;
  const f = c.features || {};
  // Onglet désactivé par le contrat (option view_<onglet>, vrai par défaut)
  if (('view_' + k) in f && featOff(f['view_' + k])) return false;
  const mods = f.modules || {};
  const modOn = (key, defaultOn = true) => {
    if (!(key in mods) && !(('can_' + key) in f)) return defaultOn;
    if (key in mods) return !featOff(mods[key]);
    return true;
  };
  const flagOn = (key, defaultOn = true) => {
    if (!(key in f)) return defaultOn;
    return !featOff(f[key]);
  };
  // Finance / caisse / rapprochement
  if (['fin', 'finevents', 'reconcile', 'mmcomm', 'caisse'].includes(k)) {
    return flagOn('can_access_finance', true) && modOn('finance', true);
  }
  // RH
  if (['rhdash','rh','rhalerts','rhr','audrh','rhatt','rhleaves','rhot','rhsched','rhcontracts','rhdocs','rhctl','rhperiods','declarations','act','rhsettings','rhme','rhteams','rhskills','rhtrain','rheval','rhdisc','rhrules','empf'].includes(k)) {
    return featTruthy(f.can_access_hr) || featTruthy(mods.hr) || flagOn('can_access_hr', true);
  }
  // Rapports / exports
  if (['exports', 'archive', 'auditx', 'rapports', 'direction', 'eod', 'profit'].includes(k)) {
    if (k === 'direction') return modOn('direction', true) && flagOn('can_view_reports', true);
    if (k === 'eod') return modOn('eod', true) && flagOn('can_view_reports', true);
    if (k === 'profit') return modOn('profit', true) && flagOn('can_view_reports', true);
    return flagOn('can_view_reports', true);
  }
  // Messagerie (toujours visible : guide si OFF)
  if (k === 'msg') return true;
  if (k === 'avenir') return flagOn('can_view_coming_soon', true);
  // Facturation
  if (k === 'factures') return flagOn('can_use_billing', true) && modOn('billing', true);
  // Stocks / produits / achats / fournisseurs
  if (k === 'stock' || k === 'prod') return modOn('stock', true);
  if (k === 'bcommande') return modOn('suppliers', true) && modOn('purchases', true);
  if (k === 'four' || k === 'achats') return modOn('suppliers', true) && modOn('purchases', true);
  if (k === 'cli' || k === 'fidelite' || k === 'espaceclient') return modOn('customers', true);
  if (k === 'prixjour' || k === 'previsions') return modOn('stock', true);
  if (k === 'risque') return flagOn('can_view_reports', true);
  // Ventes / quarts / pompes / employés / vendeurs & commissions
  if (k === 'ventes') return modOn('sales', true);
  if (k === 'vendeurs') {
    // Module commissions + (équipe OU permission commission.own) + portail contrat si own
    const modsOk = modOn('sales', true) && modOn('seller_commissions', true);
    if (!modsOk) return false;
    if (typeof can === 'function' && (can('commission.manage') || can('report.view') || can('hr.view') || can('settings.edit') || can('hr.manage') || can('hr.payroll'))) return true;
    // Employé : portail commissions + permission commission.own
    const portalOn = f.employee_portal_commissions !== false && f.employee_portal_commissions !== 'false';
    return portalOn && typeof can === 'function' && can('commission.own');
  }
  if (k === 'quart' || k === 'clot' || k === 'rapq') return modOn('shifts', true);
  if (k === 'pompes' || k === 'histcompteurs' || k === 'qrcodes') return modOn('pumps', true);
  if (k === 'transferts') return modOn('stock', true);
  if (k === 'emp') return modOn('employees', true);
  // Modules commercialisables (actifs par défaut)
  if (k === 'flotte') return modOn('fleet', true);
  if (k === 'cuves') return modOn('tanks', true);
  if (k === 'fidelite') return modOn('loyalty', true);
  if (k === 'espaceclient') return modOn('portal', true);
  if (k === 'treso' || k === 'dettes') return modOn('treasury', true);
  // Imports
  if (k === 'imports') return modOn('imports', true);
  // Multi-stations / Mes stations
  if (k === 'stations') return modOn('multistation', true);
  // Alertes
  if (k === 'alert' || k === 'alertcfg') return flagOn('can_use_auto_alerts', true) && modOn('auto_alerts', true);
  // Paramètres / personnalisation
  if (k === 'param' || k === 'dashcfg') return flagOn('can_access_settings', true);
  // Comptabilité OHADA (module contractuel, désactivé par défaut)
  if (String(k).startsWith('compta')) {
    const accSubOn = Object.entries(mods).some(([name, value]) => name.startsWith('accounting_') && featTruthy(value));
    return featTruthy(f.can_access_accounting) || featTruthy(mods.accounting) || accSubOn;
  }
  // Fiscalité
  if (String(k).startsWith('fiscal')) {
    // Tolérer les contrats non encore normalisés côté client : un sous-module fiscal
    // explicitement accordé par le Superadmin implique l'accès au menu Fiscalité.
    const fiscalSubmoduleOn = Object.entries(mods).some(([name, value]) =>
      name.startsWith('fiscal_') && featTruthy(value)
    );
    return featTruthy(f.can_access_fiscal) || featTruthy(mods.fiscal) || fiscalSubmoduleOn;
  }
  return true;
};
const can = p => {
  if (p == '*') return true;
  return p.split('|').some(x => {
    if (x === 'fiscal.access') {
      const f = (ME && ME.contract && ME.contract.features) || {};
      const truthy = v => v === true || v === 'true' || v === 1 || v === '1';
      const modules = f.modules || {};
      const submoduleOn = Object.entries(modules).some(([name, value]) => name.startsWith('fiscal_') && truthy(value));
      const contractAllowed = !!(ME && ME.contract && ME.contract.unrestricted)
        || truthy(f.can_access_fiscal) || truthy(modules.fiscal) || submoduleOn;
      return !!(ME && Array.isArray(ME.permissions) && ME.permissions.includes('fiscal.access')) && contractAllowed;
    }
    return ME && ME.permissions && ME.permissions.includes(x);
  });
};
/* Périmètre strict des rôles :
   - SuperAdmin (is_global) : UNIQUEMENT les vues plateforme (admin, clients, packs, roles, pfin, dashcfg…).
   - Compte client / gérant : JAMAIS les vues plateforme (« Contrôle administrateur », finance plateforme, etc.).
   Le serveur refuse de toute façon les routes métier au SuperAdmin (403). Le masquage UI est un confort + défense en profondeur. */
// Pas de vues Fiscalité opérationnelles ni pilotage multi-clients : Superadmin = licences + autorisations uniquement.
const SUPERADMIN_VIEWS = new Set(['admin', 'clients', 'packs', 'roles', 'pfin', 'msg']);
const GLOBAL_ONLY_VIEWS = SUPERADMIN_VIEWS;
// Vues partagées : accessibles au Super Admin (support) ET aux comptes clients (messagerie interne, isolée par client côté serveur).
const SHARED_VIEWS = new Set(['msg']);
// On n'affiche que les actions réellement permises (pas de bouton qui finit en refus) :
// un administrateur local n'est géré que par un autre administrateur local, et on ne change pas son propre rôle.
const isSelfUser = u => !!ME && Number(u.id) === Number(ME.id);
const canTouchUser = u => !!ME && (ME.is_global || u.role !== 'ADMIN' || ME.role === 'ADMIN');
const canView = k => {
  const v = V[k];
  if (!v) return false;
  // Besoin d'aide : accessible à tout compte connecté (clients et superadmin). Ne pas l'ajouter à SUPERADMIN_VIEWS, qui est aussi GLOBAL_ONLY_VIEWS.
  if (k === 'besoin_aide') return true;
  // « Abonnement » : réservé à l'administrateur local du compte client (le Superadmin garde sa configuration des paiements).
  if (k === 'subscription' && !ME?.is_global) return ME?.role === 'ADMIN';
  if (ME?.is_global) {
    // SuperAdmin : uniquement les vues plateforme
    return SUPERADMIN_VIEWS.has(k) && can(v[1]);
  }
  // Compte client : jamais les vues réservées à la plateforme
  if (GLOBAL_ONLY_VIEWS.has(k) && !SHARED_VIEWS.has(k)) return false;
  return can(v[1]) && contractAllowsView(k);
};
/* ---------- tableau de bord ---------- */
function range(p) { const n = new Date(), iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10), t = new Date(n.getFullYear(), n.getMonth(), n.getDate()); let a = t, b = t;
  if (p == 'yday') a = b = new Date(t - 864e5); else if (p == 'd7') a = new Date(t - 6 * 864e5); else if (p == 'd30') a = new Date(t - 29 * 864e5); else if (p == 'lastmonth') { a = new Date(n.getFullYear(), n.getMonth() - 1, 1); b = new Date(n.getFullYear(), n.getMonth(), 0); } else if (p == 'week') a = new Date(t - ((t.getDay() + 6) % 7) * 864e5); else if (p == 'month') a = new Date(n.getFullYear(), n.getMonth(), 1);
  else if (p == 'quarter') a = new Date(n.getFullYear(), Math.floor(n.getMonth() / 3) * 3, 1); else if (p == 'year') a = new Date(n.getFullYear(), 0, 1); else if (p == 'custom') return [CA || iso(t), CB || iso(t)];
  return [iso(a), iso(b)]; }
const hb = (t, e) => { const mx = Math.max(1, ...e.map(x => x[1])); return `<div class="card"><b>${t}</b>${e.map(x => `<div style="margin-top:8px"><small>${esc(x[0])} : ${x[2] || f(x[1])}</small><div style="height:8px;background:var(--bd);border-radius:4px"><i style="display:block;height:8px;width:${Math.max(0, x[1]) / mx * 100}%;background:var(--p);border-radius:4px"></i></div></div>`).join('') || `<p style="color:var(--m)">${esc(tr('no_data', 'Aucune donnée'))}</p>`}</div>`; };
async function vDash() {
  const [a, b] = range(P), [d, dl, pilot] = await Promise.all([G(`/dashboard?from=${a}&to=${b}`), G('/dashboard/daily?days=7'), G(`/dashboard/pilotage?from=${a}&to=${b}`).catch(() => null)]), mx = Math.max(1, ...dl.map(x => x.revenue)), C = (l, v) => `<div class="card"><small>${l}</small><b>${v}</b></div>`;
  const chartId = 'dashChart' + Date.now();
  chartTask(() => {
    const ctx = document.getElementById(chartId);
    if (!ctx) return;
    new Chart(ctx, {
      type: 'bar',
      data: {
        labels: dl.map(x => x.day.slice(8) + '/' + x.day.slice(5, 7)),
        datasets: [{
          label: tr('kpi_revenue', "Chiffre d'affaires"),
          data: dl.map(x => x.revenue),
          backgroundColor: 'rgba(13, 122, 107, 0.75)',
          borderRadius: 4,
          borderSkipped: false
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { beginAtZero: true, ticks: { callback: v => new Intl.NumberFormat(loc(), { notation: 'compact' }).format(v) } },
          x: { grid: { display: false } }
        }
      }
    });
  }, 50);
  const PERIODS = [['today', tr('period_today', "Aujourd'hui")], ['yday', tr('period_yday', 'Hier')], ['week', tr('period_week', 'Semaine')], ['month', tr('period_month', 'Mois')], ['quarter', tr('period_quarter', 'Trimestre')], ['year', tr('period_year', 'Année')], ['custom', tr('period_custom', 'Période personnalisée')]];
  return `<div class="bar"><select onchange="P=this.value;go('dash')">${PERIODS.map(x => `<option value="${x[0]}" ${x[0] == P ? 'selected' : ''}>${esc(x[1])}</option>`).join('')}</select>${P == 'custom' ? `<input type="date" value="${a}" onchange="CA=this.value;go('dash')"><input type="date" value="${b}" onchange="CB=this.value;go('dash')">` : ''}</div>
<div class="cards">${C(tr('kpi_revenue', "Chiffre d'affaires"), f(d.revenue))}${C(tr('kpi_fuel_sales', 'Ventes carburant'), f(d.fuel_revenue))}${C(tr('kpi_product_sales', 'Ventes produits'), f(d.product_revenue))}${C(tr('kpi_expenses', 'Dépenses'), f(d.expenses))}${C(tr('kpi_revenue_minus_expenses', 'CA moins dépenses'), f(d.revenue - d.expenses))}${d.gross_margin != null ? C(tr('kpi_gross_margin', 'Marge brute') + (d.margin_reliable === false ? ' ' + tr('kpi_gross_margin_partial_suffix', '(partielle)') : ''), f(d.gross_margin)) + C(tr('kpi_gross_margin_rate', 'Taux de marge brute'), d.margin_pct_label) + C(tr('kpi_operating_result', 'Résultat de gestion'), f(d.operating_result)) : ''}${C(tr('kpi_cash', 'Caisse'), f(d.cash_balance))}${C(tr('kpi_open_shift', 'Quart ouvert'), d.open_shift ? tr('kpi_shift_no', 'N° {{n}}', { n: d.open_shift.number }) + ' (' + esc(d.open_shift.kind) + ')' : tr('kpi_none', 'Aucun'))}${d.receivables != null ? C(tr('kpi_receivables', 'Créances clients'), f(d.receivables)) : ''}${d.payables != null ? C(tr('kpi_payables', 'Dettes fournisseurs'), f(d.payables)) : ''}${d.connected_users != null ? C(tr('kpi_connected_users', 'Utilisateurs connectés'), d.connected_users) : ''}</div>
${pilot ? `<section class="card" style="margin:14px 0"><h3 style="margin-top:0">${esc(tr('pilot_title', 'Centre de pilotage'))}</h3><p style="color:var(--m)">${esc(tr('pilot_compare', 'Comparaison avec la période précédente ({{from}} au {{to}}). Les variations sont affichées uniquement si la période précédente comporte une valeur de référence.', { from: pilot.period.previous_from, to: pilot.period.previous_to }))}</p><div class="cards">${C(tr('pilot_revenue_change', 'Variation du chiffre d’affaires'), pilot.kpis.revenue.change_pct == null ? tr('pilot_no_reference', 'Référence indisponible') : (pilot.kpis.revenue.change_pct > 0 ? '+' : '') + pilot.kpis.revenue.change_pct + '%')}${C(tr('pilot_expenses_change', 'Variation des dépenses'), pilot.kpis.expenses.change_pct == null ? tr('pilot_no_reference', 'Référence indisponible') : (pilot.kpis.expenses.change_pct > 0 ? '+' : '') + pilot.kpis.expenses.change_pct + '%')}${C(tr('pilot_fuel_liters', 'Litres de carburant'), fl(pilot.kpis.fuel_liters))}${C(tr('pilot_product_sales', 'Ventes produits validées'), pilot.kpis.product_sales_count)}${C(tr('pilot_cash_gaps', 'Écarts de caisse à traiter'), pilot.kpis.cash_gaps)}${C(tr('pilot_hr_alerts', 'Alertes RH ouvertes'), pilot.kpis.hr_alerts)}</div><h4>${esc(tr('pilot_actions', 'Actions prioritaires'))}</h4>${pilot.actions.length ? pilot.actions.map(x => `<div class="${x.level === 'critical' ? 'warn' : 'card'}" style="margin:8px 0"><b>${esc(x.label)}</b><p>${esc(x.advice)}</p></div>`).join('') : `<p>${esc(tr('pilot_no_actions', 'Aucune action prioritaire détectée par les contrôles disponibles.'))}</p>`}<p style="font-size:12px;color:var(--m)">${esc(pilot.note)}</p></section>` : ''}<div class="chart-wrap"><b style="display:block;margin-bottom:10px">${esc(tr('chart_revenue_7d', "Chiffre d'affaires sur 7 jours"))}</b><canvas id="${chartId}" height="220"></canvas></div>
<div class="cards" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">${hb(tr('chart_fuel_by_product', 'Carburant par produit'), d.fuel_by_product.map(x => [x.name, x.amount, fl(x.liters) + ' L / ' + f(x.amount)]))}${hb(tr('chart_payments_by_method', 'Encaissements par mode'), d.payments_by_method.map(x => [x.method, x.amount]))}${hb(tr('chart_low_stock', 'Stock sous le seuil'), d.low_stock.map(x => [x.name, x.quantity, fl(x.quantity) + ' (' + tr('chart_threshold', 'seuil') + ' ' + x.min_stock + ')']))}</div>`;
}
/* ---------- quarts ---------- */
async function vQuart() {
  __shiftSalesOpen = null;
  const rq = k => (window.RT && RT.query(k)) ? RT.query(k) : '';   // période appliquée (filtre + export PDF)
  const [cu, ls] = await Promise.all([G('/shifts/current'), G('/shifts' + (rq('quart') ? '?' + rq('quart') : ''))]); SH = cu; window.__rtShifts = ls; let h = '';
  if (cu) {
    const _cuPast = (() => {
      const ymd = String(cu.opened_at || '').slice(0, 10);
      const today = (typeof dayNow === 'function' ? dayNow() : new Date().toISOString().slice(0, 10));
      return ymd && ymd < today;
    })();
    if (window.quartPanelHtml) h += window.quartPanelHtml(cu, { past: _cuPast }); else h += `<div class="card" style="margin-bottom:12px"><b>Quart N° ${cu.number} : OUVERT</b> <span class="tag" id="shift-timer" data-start="${esc(cu.opened_at)}" title="Temps écoulé depuis l'ouverture du quart">00:00:00</span>${_cuPast ? ' <span class="tag x" title="Quart saisi avec une date antérieure">passé</span>' : ''}<p>${esc(cu.kind)}, début ${dt(cu.opened_at)}, caisse initiale ${f(cu.opening_cash)}<br>Ventes de produits : ${cu.sales.n} pour ${f(cu.sales.total)}<br>Carburant déclaré : ${fq(cu.fuel_declared.liters)} pour ${f(cu.fuel_declared.total)}<br>Crédit : ${f((cu.credit || {}).total || 0)}<br>Dépense : ${f((cu.expenses || {}).total || 0)}${(cu.expenses || {}).n ? ' (' + cu.expenses.n + ')' : ''}<br>Chef de quart : ${esc(cu.chief || '—')}<br>Employés du quart : ${(cu.team || []).filter(t => t && t.name).map(t => esc(t.name) + (t.role ? ' (' + esc(t.role) + ')' : '')).join(', ') || 'aucun employé affecté'}</p>${cu.anomalies.map(a => `<span class="tag x">${esc(a.description)}</span> `).join('')}<div class="r">${can('sale.create') ? `<button class="b2" onclick="addS()">＋ Vente</button>` : ''}${can('expense.create') ? `<button class="b2" onclick="addX()">Dépense</button>` : ''}${can('sale.create') ? `<button class="b2" onclick="anom(${cu.id})">Ajouter une note / anomalie</button>` : ''}${can('shift.close') ? `<button onclick="go('clot')">Clôturer le quart</button>` : ''}</div></div>`;
  }
  else if (can('shift.open')) h += `<div class="bar"><button onclick="openQ()">Ouvrir un quart</button></div>`;
  if (cu) setTimeout(startShiftTimer, 0);
  const todayYmd = (typeof dayNow === 'function' ? dayNow() : new Date().toISOString().slice(0, 10));
  const isPastShift = (s) => {
    if (!s || !s.opened_at) return false;
    const ymd = String(s.opened_at).slice(0, 10);
    return !!(ymd && ymd < todayYmd);
  };
  return (window.RT ? RT.bar('quart') : '') + h + T(['N°', 'Type', 'Début', 'Fin', 'Statut', 'Écart caisse', ''], ls.map(s => [
    s.number,
    esc(s.kind) + (isPastShift(s) ? ' <span class="tag x" title="Quart saisi avec une date antérieure">passé</span>' : ''),
    dt(s.opened_at),
    dt(s.closed_at),
    `<span class="tag ${s.status == 'ouvert' ? '' : 'x'}">${stFr(s.status)}</span>`,
    s.cash_gap == null || s.cash_gap === '' ? '' : f(s.cash_gap),
    can('shift.report.own|report.view|shift.open|shift.close')
      ? `<button class="b2" type="button" onclick="event.preventDefault();event.stopPropagation();window.showShiftFull(${Number(s.id)})">Voir</button> <button class="bg" type="button" data-shift-sales-btn="${Number(s.id)}" onclick="event.preventDefault();event.stopPropagation();window.showShiftSales(${Number(s.id)})">Afficher</button>`
      : ''
  ]), null) + '<div id="shift-sales-panel" style="margin-top:18px"></div>';
}

/* Ventes rattachées à un quart : bouton « Afficher » (affichage en bas de la liste, second clic = masquer) */
let __shiftSalesOpen = null;
window.showShiftSales = async function (id) {
  id = Number(id);
  const box = document.getElementById('shift-sales-panel');
  if (!box || !id) return;
  const mark = on => document.querySelectorAll('[data-shift-sales-btn]').forEach(b => {
    const me = Number(b.dataset.shiftSalesBtn) === id && on;
    b.textContent = me ? 'Masquer' : 'Afficher';
  });
  if (__shiftSalesOpen === id) { box.innerHTML = ''; __shiftSalesOpen = null; mark(false); return; }
  box.innerHTML = '<p class="muted">Chargement des ventes du quart…</p>';
  try {
    const d = await G('/shifts/' + id + '/sales');
    if (!document.getElementById('shift-sales-panel')) return;
    const sh = d.shift || {}, sm = d.summary || {}, rows = d.sales || [];
    const kindFr = k => k === 'carburant' ? 'Carburant' : 'Produits';
    const pay = m => String(m || '').split(', ').filter(Boolean).map(x => ({ especes: 'Espèces', carte: 'Carte', mobile_money: 'Mobile money', credit: 'Crédit', autre: 'Autre' }[x] || x)).join(', ');
    box.innerHTML = `<h3 style="margin:0 0 8px">Ventes du quart N° ${esc(sh.number)} <span class="tag x">${esc(sh.kind || '')}</span></h3>
      <div class="cards" style="margin-bottom:10px">
        <div class="card"><small>Total des ventes</small><b>${f(sm.total)}</b></div>
        <div class="card"><small>Carburant</small><b>${f(sm.fuel_total)}</b></div>
        <div class="card"><small>Produits</small><b>${f(sm.products_total)}</b></div>
        <div class="card"><small>Nombre de ventes</small><b>${sm.count || 0}${sm.cancelled ? ` <small>(+ ${sm.cancelled} annulée${sm.cancelled > 1 ? 's' : ''})</small>` : ''}</b></div>
      </div>` + T(['N°', 'Facture', 'Date', 'Type', 'Détail', 'Client', 'Vendeur', 'Paiement', 'Total', 'Statut'], rows.map(x => [
      x.id, esc(x.invoice_no || ''), dt(x.sold_at), kindFr(x.kind), esc(x.items || ''), esc(x.customer || ''), esc(x.employee || ''),
      esc(pay(x.methods)), f(x.total), `<span class="tag ${x.status == 'valide' ? '' : 'x'}">${stFr(x.status)}</span>`
    ]), null);
    __shiftSalesOpen = id; mark(true);
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) {
    box.innerHTML = '';
    __shiftSalesOpen = null;
    toast((typeof errMsg === 'function' ? errMsg(e) : e && e.message) || 'Impossible de charger les ventes du quart', 'error');
  }
};

/* Minuterie du quart : temps écoulé depuis l'ouverture (s'arrête seule quand on quitte la page) */
let __shiftTimerId = null;
function startShiftTimer() {
  if (__shiftTimerId) { clearInterval(__shiftTimerId); __shiftTimerId = null; }
  const tick = () => {
    const el = document.getElementById('shift-timer');
    if (!el) { clearInterval(__shiftTimerId); __shiftTimerId = null; return; }
    const t0 = Date.parse(el.dataset.start);
    if (isNaN(t0)) { el.textContent = '—'; return; }
    const sec = Math.max(0, Math.floor((Date.now() - t0) / 1000));
    const p = n => String(n).padStart(2, '0');
    el.textContent = p(Math.floor(sec / 3600)) + ':' + p(Math.floor(sec % 3600 / 60)) + ':' + p(sec % 60);
  };
  tick();
  __shiftTimerId = setInterval(tick, 1000);
}
const anom = async id => {
  const sh = (typeof SH !== 'undefined' && SH && String(SH.id) === String(id)) ? SH : await G('/shifts/' + id), team = sh.team || [];
  const fs = [['description', 'Description'], ['amount', 'Montant concerné (facultatif)', 'number']];
  if (team.length) fs.push(['employee_id', team.length > 1 ? 'Employé concerné (obligatoire)' : 'Employé concerné', 's', team.map(t => [t.id, t.name])]);
  form('Anomalie', fs, {}, async d => {
    const b = { description: d.description }; if (d.amount !== '' && d.amount != null && !isNaN(+d.amount)) b.amount = +d.amount; if (d.employee_id) b.employee_id = +d.employee_id;
    await Po(`/shifts/${id}/anomalies`, b); closeM(); go('quart');
  });
};
async function openQ() {
  const [pm, rg, em] = await Promise.all([G('/pumps'), G('/cash/registers'), G('/employees').catch(() => [])]);
  const cs = pm.filter(p => p.status == 'active').flatMap(p => p.counters.map(c => ({ ...c, pn: p.name })));
  const pumps = pm.filter(p => p.status == 'active');
  const empOpts = '<option value="">— Choisir —</option>' + (em || []).map(e =>
    `<option value="${Number(e.id)}">${esc((e.first_name || '') + ' ' + (e.last_name || ''))}</option>`).join('');
  const roleOpts = ['Pompiste', 'Caissier', 'Responsable', 'Aide', 'Autre'].map(r => `<option value="${r}">${r}</option>`).join('');
  const pumpOpts = '<option value="">Aucune pompe</option>' + pumps.map(p =>
    `<option value="${Number(p.id)}">${esc(p.name)}</option>`).join('');
  const regOpts = (rg || []).map(x => `<option value="${Number(x.id)}">${esc(x.name)}${x.balance != null ? ` (${fl(x.balance)})` : ''}</option>`).join('');
  const counterRows = cs.map((c, i) =>
    `<label>${esc(c.pn)}, compteur ${esc(String(c.counter_number))} (${esc(c.product)}) : index initial
      <input type="number" class="oq-idx" data-cid="${Number(c.id)}" value="${c.current_index != null ? c.current_index : ''}" step="0.001" ${c.current_index != null ? 'readonly style="background:var(--bg,#f1f1f1);cursor:not-allowed" title="Index initial repris du dernier index connu"' : ''}></label>`).join('');

  function partRow() {
    return `<div class="oq-part g" style="align-items:end;margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid var(--bd)">
      <label>Participant<select class="oq-emp">${empOpts}</select></label>
      <label>Rôle<select class="oq-role"><option value="">— Rôle —</option>${roleOpts}</select></label>
      <label>Pompe affectée<select class="oq-pump">${pumpOpts}</select></label>
      <button type="button" class="b2 oq-del" title="Retirer">×</button>
    </div>`;
  }

  const _oqNow = new Date();
  const _oqDate = (typeof dayNow === 'function' ? dayNow() : _oqNow.toISOString().slice(0, 10));
  const _oqTime = String(_oqNow.getHours()).padStart(2, '0') + ':' + String(_oqNow.getMinutes()).padStart(2, '0');
  modal(`<h3 style="margin-top:0">Ouverture de quart</h3>
    <div class="g">
      <label>Quart<select id="oq_kind"><option>Matin</option><option>Après-midi</option><option>Nuit</option><option>Personnalisé</option></select></label>
      <label>Caisse<select id="oq_reg">${regOpts}</select></label>
      <label>Caisse initiale (${CUR})<input type="number" id="oq_ci" value="${rg[0] && rg[0].balance != null ? rg[0].balance : ''}" step="0.01"></label>
      <label>Date d'ouverture<input type="date" id="oq_date" value="${_oqDate}" max="${_oqDate}" title="Permet d'enregistrer un quart passé"></label>
      <label>Heure d'ouverture<input type="time" id="oq_time" value="${_oqTime}" title="Heure réelle d'ouverture du quart"></label>
    </div>
    <p class="muted" style="font-size:12px;margin:6px 0 0">Pour un quart antérieur, choisissez la date (et l'heure) correspondante. Les rapports et agrégats par période utiliseront cette date.</p>
    ${counterRows ? `<div style="margin-top:12px"><b style="font-size:13px">Index des compteurs</b><div class="g" style="margin-top:6px">${counterRows}</div></div>` : ''}
    <div style="margin-top:14px">
      <b style="font-size:13px">Participants</b>
      <div id="oq_parts">${partRow()}</div>
      <button type="button" class="b2" id="oq_add" style="margin-top:6px">+ Ajouter un participant</button>
    </div>
    <div class="r" style="margin-top:16px">
      <button type="button" class="b2" onclick="closeM()">Annuler</button>
      <button type="button" id="oq_ok">Enregistrer</button>
    </div>`);

  const partsBox = document.getElementById('oq_parts');
  function bindDel(row) {
    row.querySelector('.oq-del').onclick = () => {
      if (partsBox.querySelectorAll('.oq-part').length <= 1) { toast('Au moins une ligne de participant', 'error'); return; }
      row.remove();
    };
  }
  partsBox.querySelectorAll('.oq-part').forEach(bindDel);
  document.getElementById('oq_add').onclick = () => {
    if (partsBox.querySelectorAll('.oq-part').length >= 20) { toast('Maximum 20 participants', 'error'); return; }
    partsBox.insertAdjacentHTML('beforeend', partRow());
    bindDel(partsBox.lastElementChild);
  };
  document.getElementById('oq_ok').onclick = async function () {
    const kind = document.getElementById('oq_kind').value;
    const reg = document.getElementById('oq_reg').value;
    const ci = parseFloat(document.getElementById('oq_ci').value);
    if (!reg) { toast('Choisissez une caisse', 'error'); return; }
    const oqDate = (document.getElementById('oq_date') || {}).value || '';
    const oqTime = (document.getElementById('oq_time') || {}).value || '08:00';
    if (!oqDate) { toast('Indiquez la date d\'ouverture', 'error'); return; }
    // Construit un ISO local (sans Z) pour que le serveur interprète correctement ; refuse le futur côté UI aussi.
    const openedLocal = oqDate + 'T' + (oqTime.length === 5 ? oqTime + ':00' : oqTime);
    const openedMs = new Date(openedLocal).getTime();
    if (Number.isNaN(openedMs)) { toast('Date/heure d\'ouverture invalide', 'error'); return; }
    if (openedMs > Date.now() + 60_000) { toast('La date/heure d\'ouverture ne peut pas être dans le futur', 'error'); return; }
    const employee_roles = [], pump_assignments = [], employee_ids = [];
    const seen = new Set();
    partsBox.querySelectorAll('.oq-part').forEach(row => {
      const eid = Number(row.querySelector('.oq-emp').value);
      if (!eid || seen.has(eid)) return;
      seen.add(eid);
      employee_ids.push(eid);
      const role = (row.querySelector('.oq-role').value || '').trim();
      if (role) employee_roles.push({ employee_id: eid, role });
      const pid = Number(row.querySelector('.oq-pump').value);
      if (pid) pump_assignments.push({ employee_id: eid, pump_id: pid });
    });
    const counters = [...document.querySelectorAll('.oq-idx')].map(inp => ({
      counter_id: Number(inp.dataset.cid),
      index_start: parseFloat(inp.value) || 0
    }));
    const doOpen = async () => {
      this.disabled = true;
      try {
        await Po('/shifts/open', {
          kind, cash_register_id: +reg, opening_cash: isFinite(ci) ? ci : 0,
          employee_ids, employee_roles, pump_assignments, counters,
          shift_date: oqDate,
          opened_at: new Date(openedMs).toISOString()
        });
        closeM(); go('quart');
      } catch (e) {
        this.disabled = false;
        toast(typeof errMsg === 'function' ? errMsg(e) : e.message, 'error');
      }
    };
    const todayStr = (typeof dayNow === 'function' ? dayNow() : new Date().toISOString().slice(0, 10));
    if (oqDate < todayStr) {
      ask('Ce quart sera comptabilisé sur la période du ' + oqDate + ' (date antérieure). Continuer ?', doOpen);
    } else {
      await doOpen();
    }
  };
}
const repHtml = r => `<div class="card"><b>Quart N° ${r.shift.number} (${esc(r.shift.kind)})</b><p>Ouvert : ${dt(r.shift.opened_at)} · Responsable : ${esc(r.shift.manager)}</p></div><h3>Compteurs → litres</h3>`
  + T(['Pompe', 'Cpt', 'Produit', 'Initial', 'Final', 'Litres', 'Prix', 'Montant'], r.counters.map(c => [esc(c.pump), c.counter, esc(c.product), c.index_start, c.index_end, c.liters, f(c.unit_price), f(c.amount)]))
  + '<h3>Ventes</h3>' + T(['Poste', 'Montant'], [['Carburant (compteurs)', f(r.fuel_total)], ...(r.fuel_declared ? [['&nbsp;&nbsp;dont déclaré à la saisie', f(r.fuel_declared.total)], ['&nbsp;&nbsp;dont non déclaré (compté en espèces)', f(r.fuel_declared.undeclared)]] : []), ...r.fuel.map(x => ['&nbsp;&nbsp;' + esc(x.name) + ' : ' + x.liters + ' L', f(x.amount)]), ['Autres produits', f(r.other_sales.total)], ...r.other_sales.by_method.map(x => ['&nbsp;&nbsp;' + x.method, f(x.amount)]), ['Carburant en espèces', f(r.fuel_payments.especes)], ['Carburant mobile money', f(r.fuel_payments.mobile_money)], ['Carburant carte', f(r.fuel_payments.carte)], ['Carburant crédit', f(r.fuel_payments.credit)]])
  + '<h3>Caisse</h3>' + T(['Initiale', 'Théorique', 'Comptée', 'Écart'], [[f(r.cash.opening), f(r.cash.theoretical), f(r.cash.counted), `<b style="color:${r.cash.gap ? 'var(--r)' : 'var(--p)'}">${f(r.cash.gap)}</b>`]])
  + '<h3>Stock</h3>' + T(['Produit', 'Théorique', 'Physique', 'Écart'], r.stock.map(x => [esc(x.product), x.theoretical, x.physical ?? '', x.gap ?? '']))
  + (r.expenses_unassigned ? '<p style="margin:8px 0"><b>Dépenses hors employé</b> (justifiées, au nom de leur auteur) : ' + f(r.expenses_unassigned) + ' FCFA</p>' : '')
  + (r.expenses_responsibles && r.expenses_responsibles.length ? '<h3>Dépenses et responsables</h3>' + T(['Catégorie', 'Montant', 'Mode', 'Responsable', 'Motif'], r.expenses_responsibles.map(x => [esc(x.category), f(x.amount) + ' FCFA', esc(x.method), esc(x.responsible), esc(x.comment)])) : '')
  + (r.employees && r.employees.length ? '<h3>Situation par employé</h3>' + T(['Employé', 'Pompes', 'Litres', 'Espèces attendues', 'Espèces remises', 'Écart de caisse', 'Écarts de stock'], r.employees.map(e => [esc(e.name), esc((e.pumps || []).join(', ') || '-'), e.fuel_liters, e.expected_cash == null ? '' : f(e.expected_cash), e.counted_cash == null ? '' : f(e.counted_cash), e.cash_gap == null ? '' : `<b style="color:${e.cash_gap ? 'var(--r)' : 'var(--p)'}">${f(e.cash_gap)}</b>`, (e.stock_gaps || []).map(x => esc(String(x.product || '').trim()) + ' : ' + (Math.round(Number(x.amount) * 100) / 100)).join('<br>') || '-']).concat(r.unassigned && ((r.unassigned.cash_gap && Math.abs(r.unassigned.cash_gap) > 0.004) || (r.unassigned.stock_gaps || []).length) ? [['<i>Non attribué à un employé</i>', '', '', '', '', r.unassigned.cash_gap ? f(r.unassigned.cash_gap) : '', (r.unassigned.stock_gaps || []).map(x => esc(String(x.product || '').trim()) + ' : ' + (Math.round(Number(x.amount) * 100) / 100)).join('<br>')]] : [])) : '')
  + `<div class="card"><b>Anomalies détectées</b><p>${r.anomalies.map(a => (a.employee ? '<b>' + esc(a.employee) + '</b> : ' : (r.shared ? '<i>Ensemble du quart</i> : ' : '')) + esc(a.description) + (a.reported_by && !/^ecart_|^rattachement$/.test(a.kind || '') ? ' <i style="color:var(--m)">(signalée par ' + (a.reported_self ? 'l\'employé lui-même' : esc(a.reported_by)) + ')</i>' : '')).join('<br>') || 'Aucune'}</p></div>`;
async function vClot() {
  let cu, pr, cl;
  try { [cu, pr, cl] = await Promise.all([G('/shifts/current'), G('/products'), G('/customers').catch(() => [])]); }
  catch (e) { if (window.smpCloseOfflineForm && window.SMPOffline && SMPOffline.isNetworkError(e)) return window.smpCloseOfflineForm(); throw e; }   // CORR-044 : relevé hors ligne
  if (!cu) return '<p>Aucun quart ouvert.</p>'; SH = cu; PR = pr; if (window.smpCloseDraft) setTimeout(smpCloseDraft.apply, 50); const multi = (cu.team || []).length >= 2;
  return `<div class="card"><b>CLÔTURE DU QUART N° ${cu.number}</b><p>Début ${dt(cu.opened_at)}. Les calculs sont faits par le serveur.</p></div><h3>A. Compteurs</h3>`
    + T(['Pompe', 'Cpt', 'Produit', 'Initial', 'Final'], cu.counters.map((c, i) => [esc(c.pump), c.counter_number, esc(c.product), c.index_start, `<input id="c${i}" type="number" step="any" style="width:130px" oninput="pvd()">`]))
    + (multi ? empCloseBlock(cu, cl) : `<h3>B. Carburant payé autrement qu'en espèces</h3><div class="g"><label>Mobile money<input id="pm" type="number" oninput="pvd()"></label><label>Carte<input id="pc" type="number" oninput="pvd()"></label><label>À crédit<input id="pk" type="number" oninput="pvd()"></label><label>Client (si crédit)<select id="pk_c" onchange="pvd()"><option value="">Aucun</option>${cl.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label></div>`)
    + `<h3>C. Caisse</h3><div class="g"><label>Caisse physique comptée<input id="cp" type="number" step="any" oninput="pvd()"></label></div><h3>D. Stock physique (facultatif)</h3>`
    + T(['Produit', 'Stock système', 'Physique'], pr.map(p => [esc(p.name), fl(p.stock), `<input id="s${p.id}" type="number" step="any" style="width:110px" oninput="pvd()">`]))
    + (() => {
      const _now = new Date();
      const _od = SH && SH.opened_at ? String(SH.opened_at).slice(0, 10) : (typeof dayNow === 'function' ? dayNow() : _now.toISOString().slice(0, 10));
      const _today = (typeof dayNow === 'function' ? dayNow() : _now.toISOString().slice(0, 10));
      // Par défaut : aujourd'hui / heure courante ; si quart passé, préremplir date d'ouverture + 8h
      let defDate = _today, defTime = String(_now.getHours()).padStart(2,'0') + ':' + String(_now.getMinutes()).padStart(2,'0');
      if (_od && _od < _today) {
        defDate = _od;
        const o = new Date(SH.opened_at);
        if (!isNaN(o.getTime())) {
          const c = new Date(o.getTime() + 8 * 3600 * 1000);
          defTime = String(c.getHours()).padStart(2,'0') + ':' + String(c.getMinutes()).padStart(2,'0');
        } else defTime = '16:00';
      }
      return `<h3>Date de clôture</h3><div class="g"><label>Date<input type="date" id="cl_date" value="${defDate}" max="${_today}" min="${_od}"></label><label>Heure<input type="time" id="cl_time" value="${defTime}"></label></div><p class="muted" style="font-size:12px;margin:4px 0 8px">Pour un quart antérieur, indiquez la date/heure réelle de fin. Doit être ≥ ouverture et ≤ maintenant.</p>`;
    })()
    + `<h3>Résumé avant validation</h3><div id="pvbox"><p style="color:var(--m)">Saisissez les index finaux pour voir le résumé.</p></div><br><label>Justification des écarts et anomalies<textarea id="jus" rows="2"></textarea></label><br><label>Observations<textarea id="obs" rows="2"></textarea></label><div class="r"><button class="b2" onclick="go('quart')">Retour</button><button onclick="doClose()">VALIDER LA CLÔTURE</button></div>`;
}
// Quart partagé : chaque employé remet SES espèces ; les paiements non espèces sont ceux de SES pompes
function empCloseBlock(cu, cl) {
  const pn = t => [...new Set((cu.counters || []).filter(c => (t.pump_ids || []).includes(c.pump_id)).map(c => c.pump))].join(', ') || 'aucune pompe';
  const inp = id => `<input id="${id}" type="number" step="any" style="width:100px" oninput="pvd()">`;
  const taken = new Set(cu.team.flatMap(t => t.pump_ids || [])), free = [...new Set((cu.counters || []).filter(c => !taken.has(c.pump_id)).map(c => c.pump))];
  return `<h3>B. Situation de chaque employé (quart partagé)</h3><p class="muted" style="font-size:12px">Chaque employé n'est responsable que de ses pompes, de ses ventes et de ses espèces. Saisissez ce que CHACUN remet et les paiements non espèces de SES pompes.</p>`
    + T(['Employé', 'Pompes', 'Espèces remises', 'Mobile money', 'Carte', 'À crédit'], cu.team.map(t => [esc(t.name), esc(pn(t)), inp('ec' + t.id), inp('em' + t.id), inp('ek' + t.id), inp('er' + t.id)]))
    + (free.length ? `<h4>Pompes sans employé : ${esc(free.join(', '))}</h4><p class="muted" style="font-size:12px">Paiements non espèces de ces pompes (les espèces sont comptées dans la caisse physique).</p><div class="g"><label>Mobile money<input id="pm" type="number" step="any" oninput="pvd()"></label><label>Carte<input id="pc" type="number" step="any" oninput="pvd()"></label><label>À crédit<input id="pk" type="number" step="any" oninput="pvd()"></label></div>` : '')
    + `<div class="g"><label>Client (si crédit)<select id="pk_c" onchange="pvd()"><option value="">Aucun</option>${cl.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label></div>`;
}
function cbody() {
  const g = i => parseFloat($('#' + i).value), n = i => (($('#' + i) && g(i)) || 0);
  const b = { counters: SH.counters.map((c, i) => ({ counter_id: c.counter_id, index_end: g('c' + i) })).filter(x => !isNaN(x.index_end)), non_cash: { mobile_money: n('pm'), card: n('pc'), credit: n('pk') }, counted_cash: n('cp'), stock_counts: PR.map(p => ({ product_id: p.id, physical: g('s' + p.id) })).filter(x => !isNaN(x.physical)), justification: $('#jus').value, observations: $('#obs').value };
  if (SH && (SH.team || []).length >= 2) b.employee_closings = SH.team.map(t => ({ employee_id: +t.id, counted_cash: n('ec' + t.id), mobile_money: n('em' + t.id), card: n('ek' + t.id), credit: n('er' + t.id) }));
  if ($('#pk_c') && $('#pk_c').value) b.non_cash.credit_customer_id = +$('#pk_c').value;
  const cd = ($('#cl_date') || {}).value, ct = ($('#cl_time') || {}).value || '12:00';
  if (cd) {
    const local = cd + 'T' + (ct.length === 5 ? ct + ':00' : ct);
    const ms = new Date(local).getTime();
    if (!isNaN(ms)) b.closed_at = new Date(ms).toISOString();
  }
  return b;
}
const pvd = () => { clearTimeout(PT); PT = setTimeout(pv, 500); if (window.smpCloseDraft) smpCloseDraft.save(); };
async function pv() { if (!$('#pvbox')) return; try { const j = await Po(`/shifts/${SH.id}/close?preview=1`, cbody()); $('#pvbox').innerHTML = j.restricted ? '<p>Saisie contrôlée. Le rapport global du quart est réservé aux gestionnaires.</p>' : repHtml(j.report); } catch (e) {
  const fix = Array.isArray(e.details) ? e.details.filter(d => d && typeof d === 'object' && d.sale_id != null) : [];
  $('#pvbox').innerHTML = fix.length
    ? `<p style="color:var(--r)">${esc(e.message)}.</p>` + fix.map(d => `<div style="display:flex;gap:8px;align-items:center;justify-content:space-between;margin:6px 0"><span style="color:var(--r);font-size:13px">${esc(d.description)}</span><button type="button" class="b2" onclick="fixSaleOwner(${Number(d.sale_id)})">Remettre au responsable de la pompe</button></div>`).join('')
    : `<p style="color:var(--r)">${esc(errMsg(e))}</p>`; } }
async function fixSaleOwner(saleId) { try { await Po(`/shifts/${SH.id}/sales/${Number(saleId)}/reassign-to-pump-owner`, {}); toast('Vente remise au responsable de la pompe', 'success'); pv(); } catch (e) { toast(errMsg(e), 'error'); } }
window.fixSaleOwner = fixSaleOwner;
function doClose() {
  if (!$('#cp').value) return toast('Saisissez la caisse physique comptée');
  const miss = (SH && (SH.team || []).length >= 2) ? SH.team.find(t => !$('#ec' + t.id) || $('#ec' + t.id).value === '') : null;
  if (miss) return toast('Saisissez les espèces remises par ' + miss.name + ' (0 si rien)');
  const cd = ($('#cl_date') || {}).value || '';
  const today = (typeof dayNow === 'function' ? dayNow() : new Date().toISOString().slice(0, 10));
  const msg = (cd && cd < today)
    ? ('Clôturer ce quart à la date du ' + cd + ' ? Il sera verrouillé.')
    : 'Valider la clôture ? Le quart sera verrouillé.';
  ask(msg, async () => { try { const sid0 = SH.id; await Po(`/shifts/${SH.id}/close`, cbody()); if (window.smpCloseDraft) smpCloseDraft.clear(sid0); go('rapq', SH.id); } catch (e) { toast(errMsg(e)); pv(); } });
}
// ---- Partage du rapport de quart clôturé : e-mail (PDF joint) et WhatsApp (message prérempli, envoi confirmé par l'utilisateur) ----
async function shiftShareEmail(id, mode, btn) {
  const lab = mode === 'closer' ? 'complet à la personne qui a clôturé (avec l’employé à l’origine de chaque situation)' : 'individuel à chaque employé concerné (chacun reçoit sa seule situation)';
  ask(`Envoyer le rapport PDF par e-mail ${lab} ?`, async () => {
    if (btn) btn.disabled = true;
    try {
      const j = await Po(`/shifts/${Number(id)}/report-email`, { mode });
      toast(`Rapport envoyé à : ${j.sent_to.join(', ')}` + (j.fallback_company ? ' (e-mail de l’entreprise : aucune adresse individuelle)' : '') + (j.failed && j.failed.length ? ` · échec : ${j.failed.map(f => f.email).join(', ')}` : ''), j.failed && j.failed.length ? 'error' : 'success');
    } catch (e) { toast(errMsg(e), 'error'); }
    finally { if (btn) btn.disabled = false; }
  });
}
const waLink = (num, text) => 'https://wa.me/' + String(num).replace(/\D/g, '') + '?text=' + encodeURIComponent(text);
async function shiftShareWa(id, mode) {
  try {
    const j = await G(`/shifts/${Number(id)}/report-contacts`);
    const rows = [];
    if (mode === 'closer') {
      const c = j.closer || {};
      const num = c.whatsapp || (j.station && j.station.whatsapp) || null;
      rows.push({ name: c.name || 'Personne qui a clôturé', num, note: c.whatsapp ? '' : (num ? 'numéro de l’entreprise (aucun numéro valide sur la fiche)' : '') });
    } else {
      for (const e of j.employees || []) rows.push({ name: e.name, num: e.whatsapp, msg: e.message, note: e.whatsapp ? '' : (e.phone ? 'numéro invalide : format +223 XX XX XX XX' : 'pas de numéro') });
    }
    if (!rows.length) return toast('Aucun employé concerné par ce quart.', 'error');
    modal(`<h3 style="margin-top:0">WhatsApp — rapport du quart ${esc(String(j.shift.number).padStart(6, '0'))}</h3>
      <p class="muted">Chaque lien ouvre WhatsApp avec le message prérempli : vous devez confirmer l’envoi dans WhatsApp. Numéros attendus avec indicatif pays (ex. +223…).${mode === 'closer' ? '' : ' <b>Chaque employé reçoit uniquement sa propre situation.</b>'}</p>
      <pre style="white-space:pre-wrap;max-height:160px;overflow:auto;background:var(--pl);padding:8px;border-radius:8px;font-size:12px">${esc(j.message)}</pre>
      <div>${rows.map(r => `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--bd)"><span>${esc(r.name)}${r.note ? `<br><small style="color:var(--m)">${esc(r.note)}</small>` : ''}</span>${r.num ? `<a class="b2" style="padding:4px 10px;border-radius:8px" target="_blank" rel="noopener noreferrer" href="${esc(waLink(r.num, r.msg || j.message))}">Ouvrir WhatsApp</a>` : '<span class="tag x">indisponible</span>'}</div>`).join('')}</div>
      <div class="r" style="margin-top:12px"><button class="b2" onclick="closeM()">Fermer</button></div>`);
  } catch (e) { toast(errMsg(e), 'error'); }
}
window.shiftShareEmail = shiftShareEmail; window.shiftShareWa = shiftShareWa;

async function vRapq() {
  const s = await G('/shifts/' + arg); if (s.own_scope) return vMonRapport(s); if (!s.report) return '<p>Aucun rapport : le quart n\'est pas clôturé.</p>';
  return `<div class="bar"><button onclick="window.print()">Imprimer</button><button onclick="dlFile('/shifts/${s.id}/report.pdf','quart-${s.number}')">Exporter en PDF</button><button class="b2" onclick="go('quart')">Retour</button></div><div class="bar" id="share-bar"><button class="b2" onclick="shiftShareEmail(${Number(s.id)},'employees',this)">✉ PDF individuel à chaque employé</button><button class="b2" onclick="shiftShareEmail(${Number(s.id)},'closer',this)">✉ Rapport complet au clôturant</button><button class="b2" onclick="shiftShareWa(${Number(s.id)},'employees')">WhatsApp individuel</button><button class="b2" onclick="shiftShareWa(${Number(s.id)},'closer')">WhatsApp clôturant</button></div>` + repHtml(s.report) + `<div class="card"><b>Justification</b><p>${esc(s.gap_justification) || '-'}</p><b>Observations</b><p>${esc(s.observations) || '-'}</p></div><p style="margin-top:40px">Responsable : ____________ &nbsp; Employé : ____________ &nbsp; Gérant : ____________</p>`;
}
// Rapport individuel de l'employé sans droit de gestion : seulement sa situation (décision 2026-12-05).
async function vMonRapport(s) {
  const back = `<button class="b2" onclick="go('quart')">Retour</button>`;
  if (s.status !== 'ferme') return `<div class="bar">${back}</div><div class="card"><b>Quart N° ${esc(s.number)}</b><p>Quart en cours : votre rapport individuel sera disponible après la clôture.</p></div>`;
  let j; try { j = await G(`/shifts/${Number(s.id)}/my-report`); } catch (e) { return `<div class="bar">${back}</div><div class="card"><b>Quart N° ${esc(s.number)}</b><p>${esc(e.message || 'Rapport indisponible')}</p></div>`; }
  const pdf = j.available ? `<button onclick="dlFile('/shifts/${Number(s.id)}/my-report.pdf','quart-${esc(s.number)}-individuel')">Mon rapport en PDF</button>` : '';
  return `<div class="bar">${pdf}<button class="b2" onclick="window.print()">Imprimer</button>${back}</div><div class="card"><pre style="white-space:pre-wrap;font-family:inherit;margin:0">${esc(j.text || '')}</pre></div>`;
}
/* ---------- ventes ---------- */
async function vVentes() {
  const rqv = (window.RT && RT.query('ventes')) ? RT.query('ventes') : '';   // période appliquée (filtre + export PDF)
  const [ls, cu] = await Promise.all([G('/sales' + (rqv ? '?' + rqv : '')), G('/shifts/current').catch(() => null)]); window.__rtSales = ls;
  const qLabel = cu ? `<b>${esc(tr('sales_shift_no', 'Quart N° {{n}}', { n: cu.number }))}</b> <span style="color:#c00">${esc(tr('sales_in_progress', '(En cours…)'))}</span>` : `<b style="color:#c00">${esc(tr('sales_no_open_shift', 'Aucun quart ouvert'))}</b>`;
  return (window.RT ? RT.bar('ventes') : '') + `<div class="bar">${can('sale.create') ? `<button onclick="addS()">＋ ${esc(tr('sales_new', 'Nouvelle vente'))}</button><button class="b2" onclick="typeof addProductSale==='function'?addProductSale():addS()">${esc(tr('sales_product', 'Produit'))}</button><button class="b2" onclick="addFuel()">${esc(tr('sales_fuel', 'Carburant'))}</button>` : ''}${can('expense.create') ? `<button class="b2" onclick="addX()">${esc(tr('sales_expense', 'Dépense'))}</button>` : ''}${can('sale.create') ? `<button class="b2" onclick="openScanSale()">📷 ${esc(tr('sales_scan', 'Vente par scan'))}</button>` : ''}<span style="margin-left:auto">${qLabel}</span></div>` + T([tr('col_number', 'N°'), tr('col_invoice', 'Facture'), tr('col_shift', 'Quart'), tr('col_type', 'Type'), tr('col_date', 'Date'), tr('col_total', 'Total'), tr('col_status', 'Statut'), ''], ls.map(x => [x.id, esc(x.invoice_no), x.shift_id, x.kind == 'carburant' ? tr('sales_kind_fuel', 'Carburant ({{mode}})', { mode: esc(x.input_mode) }) : tr('sales_kind_product', 'Produits'), dt(x.sold_at), f(x.total), `<span class="tag ${x.status == 'annule' ? 'x' : ''}">${esc(stTr(x.status))}</span>`, (can('sale.delete') && x.status == 'valide' ? `<button class="b2" onclick="cancelS(${x.id})">${esc(tr('sales_cancel', 'Annuler'))}</button>` : '') + (x.status == 'valide' && typeof billFromSale === 'function' ? ` <button class="b2" onclick="billFromSale(${x.id})">${esc(tr('sales_bill', 'Facturer'))}</button>` : '')]));
}
// addS / addProductSale : définis dans ext-core.js (choix Produit | Carburant)
function notifyIfPastShift() {
  try {
    const cu = typeof SH !== 'undefined' ? SH : null;
    if (!cu || !cu.opened_at) return;
    const ymd = String(cu.opened_at).slice(0, 10);
    const today = (typeof dayNow === 'function' ? dayNow() : new Date().toISOString().slice(0, 10));
    if (ymd && ymd < today) {
      toast('Quart antérieur (début ' + ymd + ') : cette opération sera datée sur cette période.', 'info');
    }
  } catch (_) { /* ignore */ }
}
async function addS() {
  // Repli si ext-core non chargé : vente produit uniquement
  notifyIfPastShift();
  const [pr, cl, em] = await Promise.all([G('/products'), G('/customers').catch(() => []), G('/employees').catch(() => [])]), ps = pr.filter(p => p.category != 'CARBURANT' && p.active);
  form('Vente de produit', [['p', 'Produit', 's', ps.map(p => [p.id, `${p.name} (${p.sell_price}) stock ${fl(p.stock)}`])], ['q', 'Quantité', 'number'], ['pay', 'Paiement', 's', ['especes', 'mobile_money', 'carte', 'credit']], ['c', 'Client (si crédit)', 's', [['', 'Aucun'], ...cl.map(c => [c.id, c.name])]], ['e', 'Employé', 's', em.map(e => [e.id, e.first_name + ' ' + e.last_name])]], { q: 1 }, async d => {
    const p = ps.find(x => x.id == d.p); if (!p) throw new Error('Aucun produit disponible');
    await Po('/sales', { items: [{ product_id: p.id, quantity: d.q }], payments: [{ method: d.pay, amount: fl(d.q * p.sell_price) }], customer_id: d.c ? +d.c : undefined, employee_id: d.e ? +d.e : undefined }); closeM(); go('ventes'); });
}
const cancelS = id => form('Annuler la vente', [['reason', 'Motif (obligatoire)']], {}, async d => { await Po(`/sales/${id}/cancel`, d); closeM(); go('ventes'); });
/* ---------- produits et stock ---------- */
async function vProd() {
  const hasArch = typeof archQuery === 'function', inactiveView = hasArch && ARCH.products;
  PSC = await G('/products' + (hasArch ? archQuery('products') : ''));
  return `<div class="bar"><input class="q" placeholder="Rechercher nom, code-barres, SKU…" oninput="flt(this)">${can('price.edit') && !inactiveView ? `<button onclick="addP()">Ajouter un produit</button>` : ''}${can('settings.edit') ? `<button class="b2" onclick="manageProductCategories()">Gérer les catégories</button>` : ''}${can('stock.adjust') ? `<button class="b2" onclick="addMv()">Mouvement de stock</button>` : ''}<button class="b2" onclick="go('stock')">Vue stocks</button><button class="b2" onclick="go('rapports')">Rapports</button>${hasArch ? archToggleBtn('products') : ''}</div>` + (hasArch ? archBanner('products', PSC.length) : '') + T(['Produit', 'Code-barres', 'Catégorie', 'Prix achat', 'Prix vente', 'Stock', 'Seuil', ''], PSC.map(p => [(typeof av === 'function' ? av('products', p.id, p.photo_path, p.name) + ' ' : '') + esc(p.name), esc(p.barcode || p.sku || '—'), esc(p.category_label || p.category), f(p.buy_price), f(p.sell_price), fl(p.stock) + ' ' + esc(p.unit) + (p.stock <= p.min_stock ? ' <span class="tag x">bas</span>' : ''), p.min_stock, hasArch ? archRowBtn('products', p.id, !!inactiveView, p.name) : '']), i => can('price.edit') ? `editP(${PSC[i].id})` : '');
}
let CAT = ['CARBURANT', 'LUBRIFIANT', 'HUILE', 'ACCESSOIRES', 'BOUTIQUE', 'AUTRES'];
async function loadProductCategories() { const rows = await G('/categories'); CAT = rows.map(x => x.code); return rows; }
async function manageProductCategories() {
  const rows = await loadProductCategories();
  const body = rows.map(c => `<div class="r" style="justify-content:space-between;margin:6px 0"><span>${esc(c.label)}${c.has_meter ? ' · compteurs' : ''}</span><button class="b2" onclick="editProductCategory(${c.id})">Modifier</button>${c.code !== 'CARBURANT' ? `<button class="b2" onclick="deleteProductCategory(${c.id})">Supprimer</button>` : ''}</div>`).join('');
  modal(`<h3>Catégories de produits</h3><p>Les catégories sont partagées par les stations de cette base. Le code interne reste stable pour préserver les ventes et les rapports.</p><div style="max-height:45vh;overflow:auto">${body}</div><div class="r"><button class="b2" onclick="closeM()">Fermer</button><button id="addCat">Ajouter une catégorie</button></div>`);
  $('#addCat').onclick = () => form('Nouvelle catégorie', [['label','Nom de la catégorie'],['has_meter','Catégorie avec compteurs','s',[['false','Non'],['true','Oui']]]], {has_meter:'false'}, async d => { await Po('/categories',{label:d.label,has_meter:String(d.has_meter).toLowerCase()==='true'}); await manageProductCategories(); });
}
async function editProductCategory(id) { const rows=await G('/categories'), c=rows.find(x=>x.id===id); if(!c)return; form('Modifier la catégorie', [['label','Nom']], {label:c.label}, async d=>{await api('PATCH','/categories/'+id,{label:d.label}); await manageProductCategories();}); }
async function deleteProductCategory(id) { if(!confirm('Supprimer cette catégorie ? Les catégories utilisées par des produits ne peuvent pas être supprimées.'))return; await api('DELETE','/categories/'+id); await manageProductCategories(); }
const addP = async () => { await loadProductCategories(); form('Produit', [['category', 'Catégorie', 's', CAT], ['name', 'Nom'], ['barcode', 'Code-barres / EAN'], ['sku', 'Référence interne (SKU)'], ['unit', 'Unité'], ...(can('cost.view') ? [['buy_price', 'Prix achat', 'number']] : []), ['sell_price', 'Prix vente', 'number'], ['min_stock', 'Seuil minimum', 'number'], ['initial_stock', 'Stock initial', 'number']], { unit: 'L' }, async d => { await Po('/products', d); closeM(); go('prod'); }); };
function editP(id) {
  const p = PSC.find(x => x.id == id);
  if (!p) return toast('Produit introuvable', 'error');
  loadProductCategories().then(() => form('Modifier ' + esc(p.name), [
    ['category', 'Catégorie', 's', CAT],
    ['name', 'Nom'],
    ['barcode', 'Code-barres / EAN'],
    ['sku', 'Référence interne (SKU)'],
    ['unit', 'Unité'],
    ...(can('cost.view') ? [['buy_price', 'Prix achat', 'number']] : []),
    ['sell_price', 'Prix vente', 'number'],
    ['min_stock', 'Seuil', 'number']
  ], p, async d => {
    const ch = {};
    for (const k of ['category', 'name', 'barcode', 'sku', 'unit', ...(can('cost.view') ? ['buy_price'] : []), 'sell_price', 'min_stock']) {
      if (String(d[k] ?? '') !== String(p[k] ?? '')) ch[k] = d[k];
    }
    if (!Object.keys(ch).length) { closeM(); return; }
    await api('PATCH', '/products/' + id, ch);
    closeM();
    toast('Produit mis à jour', 'success');
    if (cur === 'prodf') go('prodf', arg); else go('prod');
  }));
}
const addMv = () => form('Mouvement de stock', [['product_id', 'Produit', 's', PSC.map(p => [p.id, p.name])], ['kind', 'Type', 's', ['entree', 'retour', 'perte', 'casse', 'correction']], ['quantity', 'Quantité (correction : + ou −)', 'number'], ['comment', 'Motif (obligatoire, 3 caractères min.)']], {}, async d => { if (String(d.comment || '').trim().length < 3) { toast('Motif obligatoire (3 caractères minimum).', 'error'); return; } await Po('/stock/movements', { ...d, product_id: +d.product_id }); closeM(); go('prod'); });
/* ---------- pompes ---------- */
async function vPompes() {
  const ps = await G('/pumps'); window.PU = ps;
  const canEdit = can('settings.edit');
  return `<div class="bar">${canEdit ? `<button onclick="addPump()">Ajouter une pompe</button>` : ''}</div>`
    + T(['Pompe', 'Emplacement', 'Statut', 'Compteurs → produit (index)', ''],
      ps.map(p => [
        esc(p.name),
        esc(p.location),
        p.status,
        (p.counters || []).map(c =>
          `Cpt ${c.counter_number} → <b>${esc(c.product)}</b> : <b>${fl(c.current_index)}</b>`
          + (canEdit ? ` <button class="b2" style="padding:2px 8px;font-size:12px" onclick="event.stopPropagation();correctCounterIndex(${p.id},${c.counter_number},${Number(c.current_index)})">Corriger index</button>` : '')
        ).join('<br>'),
        canEdit ? `<button class="b2" onclick="editPump(${p.id})">Modifier</button>` : ''
      ]))
    + '<p style="color:var(--m)">Chaque compteur est lié au produit de votre choix. Utilisez « Corriger index » pour rectifier une erreur de saisie (action journalisée dans l\'audit).</p>';
}
async function fuelOpts() { return (await G('/products')).filter(p => p.category == 'CARBURANT').map(p => [p.id, p.name]); }
async function addPump() { const fo = await fuelOpts(); form('Nouvelle pompe', [['number', 'Numéro', 'number'], ['name', 'Nom'], ['location', 'Emplacement'], ['p1', 'Compteur 1 → produit', 's', fo], ['p2', 'Compteur 2 → produit', 's', [['', 'Aucun (1 compteur)'], ...fo]]], {}, async d => { const counters = [{ counter_number: 1, product_id: +d.p1 }]; if (d.p2) counters.push({ counter_number: 2, product_id: +d.p2 }); await Po('/pumps', { number: d.number, name: d.name, location: d.location, counters }); closeM(); go('pompes'); }); }
async function editPump(id) {
  const p = PU.find(x => x.id == id), fo = await fuelOpts();
  const c1 = (p.counters || []).find(c => c.counter_number == 1), c2 = (p.counters || []).find(c => c.counter_number == 2);
  const fs = [['number', 'Numéro', 'number'], ['name', 'Nom'], ['location', 'Emplacement'],
    ['status', 'Statut', 's', [['active', 'Actif'], ['inactive', 'Inactif'], ['maintenance', 'En maintenance']]],
    ['p1', 'Compteur 1 → produit', 's', fo],
    ['p2', 'Compteur 2 → produit', 's', c2 ? fo : [['', 'Aucun (1 compteur)'], ...fo]],
    ['reason', 'Motif de la modification (facultatif)']];
  const v = { number: p.number, name: p.name, location: p.location || '', status: p.status, p1: c1 ? c1.product_id : '', p2: c2 ? c2.product_id : '', reason: '' };
  form('Modifier la pompe ' + esc(p.name), fs, v, async d => {
    const counters = [];
    if (d.p1 && (!c1 || +d.p1 !== Number(c1.product_id))) counters.push({ counter_number: 1, product_id: +d.p1 });
    if (d.p2 && (!c2 || +d.p2 !== Number(c2.product_id))) counters.push({ counter_number: 2, product_id: +d.p2 });
    await api('PATCH', '/pumps/' + id, { number: d.number, name: d.name, location: d.location, status: d.status, counters, reason: d.reason || undefined });
    closeM(); toast('Pompe modifiée', 'success'); go('pompes');
  });
}
/** Correction manuelle de l'index d'un compteur (erreurs) — enregistrée dans l'audit. */
async function correctCounterIndex(pumpId, counterNumber, currentIndex) {
  // productName retiré des args onclick (casse HTML si le nom contient des guillemets)
  let productLabel = '—';
  try {
    const p = (window.PU || []).find(x => Number(x.id) === Number(pumpId));
    const c = p && (p.counters || []).find(x => Number(x.counter_number) === Number(counterNumber));
    if (c && c.product) productLabel = c.product;
  } catch (_) {}
  form(
    `Corriger index — Cpt ${counterNumber} (${productLabel})`,
    [
      ['current_index', 'Nouvel index', 'number'],
      ['reason', 'Motif de la correction (obligatoire, 3 caractères min.)']
    ],
    { current_index: currentIndex },
    async d => {
      const idx = parseFloat(d.current_index);
      if (isNaN(idx) || idx < 0) throw Object.assign(new Error('Index invalide'), { status: 400 });
      const reason = String(d.reason || '').trim();
      if (reason.length < 3) throw Object.assign(new Error('Motif obligatoire (3 caractères minimum)'), { status: 400 });
      const res = await api('PATCH', `/pumps/${pumpId}/counters/${counterNumber}/index`, {
        current_index: idx,
        reason
      });
      closeM();
      if (res.warning) toast(res.warning, 'error');
      else toast(`Index corrigé : ${res.old_index} → ${res.new_index}`, 'success');
      go('pompes');
    }
  );
}
window.correctCounterIndex = correctCounterIndex;
/* ---------- clients, employés ---------- */
async function vCli() {
  const ls = await G('/customers');
  return `<div class="bar"><input class="q" placeholder="Rechercher" oninput="flt(this)"><button onclick="addCli()">Ajouter un client</button></div>` + T(['', 'Client', 'Type', 'Limite', 'Solde dû', ''], ls.map(c => [av('customers', c.id, c.photo_path, c.name), esc(c.name), c.kind, f(c.credit_limit), f(c.balance), c.balance > 0 ? `<button class="b2" onclick="payCli(${c.id},${c.balance})">Encaisser</button>` : '']));
}
const addCli = () => form('Client', [['name', 'Nom'], ['kind', 'Type', 's', ['particulier', 'entreprise', 'professionnel', 'credit']], ['phone', 'Téléphone'], ['address', 'Adresse'], ['credit_limit', 'Limite de crédit', 'number']], {}, async d => { await Po('/customers', d); closeM(); go('cli'); });
const payCli = async (id, due) => { await refreshPmAccounts(); const opts = pmAccOpts(['credit']); if (!opts.length) return toast('Aucun compte actif disponible : rattachez un moyen de paiement à un compte (Finance).', 'error'); return form('Encaissement client', [['amount', 'Montant', 'number'], ['method', 'Compte / mode de règlement', 's', opts]], { amount: due, method: opts[0][0] }, async d => { await Po(`/customers/${id}/payments`, d); closeM(); go('cli'); }); };
async function vEmp() { const ls = await G('/employees'); return `<div class="bar">${can('settings.edit') ? `<button onclick="addEmp()">Ajouter un employé</button>` : ''}</div>` + T(['Matricule', 'Nom', 'Poste', 'Téléphone', 'Statut'], ls.map(e => [esc(e.matricule), esc(e.first_name + ' ' + e.last_name), esc(e.position), esc(e.phone), e.status])); }
const addEmp = () => form('Employé', [['matricule', 'Matricule'], ['last_name', 'Nom'], ['first_name', 'Prénom'], ['phone', 'Téléphone'], ['position', 'Poste', 's', ['administrateur', 'gérant', 'caissier', 'pompiste', 'superviseur', 'magasinier', 'comptable']]], {}, async d => { await Po('/employees', d); closeM(); go('emp'); });
/* ---------- fournisseurs et achats ---------- */
async function vFour() {
  const [sp, pu] = await Promise.all([G('/suppliers'), G('/purchases')]);
  return `<div class="bar">${can('purchase.manage') ? `<button onclick="addSup()">Ajouter un fournisseur</button><button onclick="addPO()">Nouvelle commande</button>` : ''}</div>` + T(['', 'Fournisseur', 'Téléphone', 'Dette'], sp.map(s => [av('suppliers', s.id, s.photo_path, s.name), esc(s.name), esc(s.phone), f(s.balance_due)]))
    + '<h3>Achats</h3>' + T(['Commande', 'Fournisseur', 'Statut', 'Total commandé', 'Facture', 'Payé'], pu.map(p => [esc(p.order_no), esc(p.supplier), `<span class="tag">${p.status}</span>`, f(p.total), esc(p.invoice_no || ''), f(p.paid)]), i => `showPO(${pu[i].id})`);
}
const addSup = () => form('Fournisseur', [['name', 'Nom'], ['company', 'Entreprise'], ['phone', 'Téléphone'], ['email', 'Email'], ['address', 'Adresse'], ['contact', 'Contact']], {}, async d => { await Po('/suppliers', d); closeM(); go('four'); });
async function addPO() {
  if (typeof window.poNew === 'function') return window.poNew();
  toast('Module bon de commande indisponible — rechargez la page', 'error');
}
async function showPO(id) {
  const p = await G('/purchases/' + id), rec = fl(p.details.reduce((a, d) => a + d.qty_received * d.unit_cost, 0)), m = can('purchase.manage'), b = [];
  if (m && ['commande', 'partiel'].includes(p.status)) b.push(`<button onclick="recvPO(${id})">Réceptionner</button>`);
  if (m && p.status == 'commande') b.push(`<button class="bd" onclick="cancPO(${id})">Annuler</button>`);
  if (m && p.status == 'recu') b.push(`<button onclick="invPO(${id},${rec})">Enregistrer la facture</button>`);
  if (can('purchase.pay') && p.status == 'facture') b.push(`<button onclick="payPO(${id},${fl(p.invoice_total - p.paid)})">Payer</button>`);
  if (m && p.status == 'paye') b.push(`<button onclick="archPO(${id})">Archiver</button>`);
  modal(`<h3>${esc(p.order_no)} · ${esc(p.supplier)} · <span class="tag">${p.status}</span></h3>` + T(['Produit', 'Commandé', 'Reçu', 'Coût unitaire'], p.details.map(d => [esc(d.product), d.qty_ordered, d.qty_received, f(d.unit_cost)])) + `<p>Total commandé : ${f(p.total)}${p.invoice_no ? ` · Facture ${esc(p.invoice_no)} : ${f(p.invoice_total)} · Payé : ${f(p.paid)}` : ''}</p>` + (p.payments.length ? T(['Paiement', 'Mode', 'Montant'], p.payments.map(x => [dt(x.paid_at), x.method, f(x.amount)])) : '') + `<div class="r"><button class="b2" onclick="closeM()">Fermer</button>${b.join('')}</div>`);
}
const act = async (path, b) => { await Po(path, b); closeM(); go(typeof cur !== 'undefined' && cur === 'achats' ? 'achats' : 'four'); };
async function recvPO(id) { const p = await G('/purchases/' + id); form('Réception ' + esc(p.order_no), p.details.map(d => ['q' + d.id, `${d.product} (reste ${fl(d.qty_ordered - d.qty_received)})`, 'number']), Object.fromEntries(p.details.map(d => ['q' + d.id, fl(d.qty_ordered - d.qty_received)])), d => act(`/purchases/${id}/receive`, { lines: p.details.filter(x => d['q' + x.id] > 0).map(x => ({ detail_id: x.id, quantity: d['q' + x.id] })) })); }
const invPO = (id, rec) => form('Facture fournisseur', [['invoice_no', 'N° de facture'], ['invoice_date', 'Date de facture', 'date'], ['due_date', 'Échéance', 'date'], ['invoice_total', 'Montant facturé', 'number']], { invoice_total: rec }, d => act(`/purchases/${id}/invoice`, { invoice_no: d.invoice_no, invoice_date: d.invoice_date || undefined, due_date: d.due_date || undefined, invoice_total: d.invoice_total || undefined }));
const payPO = (id, rest) => form('Paiement fournisseur', [['amount', 'Montant (reste ' + fl(rest) + ')', 'number'], ['method', 'Mode', 's', pmOpts(['credit'])]], { amount: rest }, d => act(`/purchases/${id}/pay`, d));
const archPO = id => ask('Archiver cet achat soldé ?', () => act(`/purchases/${id}/archive`));
const cancPO = id => form('Annuler la commande', [['reason', 'Motif (obligatoire)']], {}, d => act(`/purchases/${id}/cancel`, d));
/* ---------- caisse, alertes, audit, utilisateurs ---------- */
async function vCaisse() {
  const [rg, mv] = await Promise.all([G('/cash/registers'), G('/cash/movements')]);
  return `<div class="cards">${rg.map(x => `<div class="card"><small>${esc(x.name)}</small><b>${f(x.balance)}</b></div>`).join('')}</div><div class="bar">${can('expense.create') ? `<button onclick="addX()">${esc(tr('cash_new_expense', 'Nouvelle dépense'))}</button>` : ''}${can('cash.manage') ? `<button class="b2" onclick="addM()">${esc(tr('cash_movement', 'Mouvement de caisse'))}</button>` : ''}</div>` + T([tr('col_date', 'Date'), tr('col_type', 'Type'), tr('col_label', 'Libellé'), tr('col_amount', 'Montant')], mv.map(x => [dt(x.created_at), esc(cashKindLabel(x.kind)), esc(x.label), f(x.amount)]));
}
/* Libellé traduit d'un type de mouvement de caisse (la valeur stockée reste inchangée). */
const CASH_KIND_KEY = { encaissement: 'cash_kind_encaissement', decaissement: 'cash_kind_decaissement', depot_bancaire: 'cash_kind_depot', retrait: 'cash_kind_retrait' };
const CASH_KIND_FR = { encaissement: 'Encaissement', decaissement: 'Décaissement', depot_bancaire: 'Dépôt bancaire', retrait: 'Retrait' };
const cashKindLabel = k => { const key = CASH_KIND_KEY[String(k ?? '').trim().toLowerCase()]; return key ? tr(key, CASH_KIND_FR[String(k).trim().toLowerCase()]) : (k ?? ''); };
const addX = async () => {
  notifyIfPastShift();
  // Responsable obligatoire (ANO-016) : un compte de la station, désigné par une autre personne ; motif obligatoire.
  const resps = await G('/expenses/responsables').catch(() => []);
  const respOpts = [['', tr('expense_choose_responsible', '— Choisir le responsable —')], ...(resps || []).filter(u => !ME || u.id !== ME.id).map(u => [u.id, u.name])];
  form(tr('expense_title', 'Dépense'), [['category', tr('expense_category', 'Catégorie'), 's', [tr('expense_cat_fuel', 'Carburant véhicule'), tr('expense_cat_power', 'Électricité'), tr('expense_cat_water', 'Eau'), tr('expense_cat_salaries', 'Salaires'), tr('expense_cat_maintenance', 'Maintenance'), tr('expense_cat_transport', 'Transport'), tr('expense_cat_supplies', 'Fournitures'), tr('expense_cat_security', 'Sécurité'), tr('expense_cat_other', 'Autres')]], ['amount', tr('expense_amount', 'Montant'), 'number'], ['method', tr('expense_method', 'Mode'), 's', pmOpts(['credit'])], ['beneficiary', tr('expense_beneficiary', 'Bénéficiaire')], ['responsible_user_id', tr('expense_responsible', 'Responsable (obligatoire, désigné par une autre personne)'), 's', respOpts], ['comment', tr('expense_reason', 'Motif (obligatoire)')]], {}, async d => { const ex = await Po('/expenses', { ...d, responsible_user_id: d.responsible_user_id ? Number(d.responsible_user_id) : undefined }); closeM(); if (ex && ex.id && typeof askExpenseReceipt === 'function') await askExpenseReceipt(ex.id); go(cur, arg); });
};
const addM = async () => {
  let accOpts = [];
  try {
    const accs = await G('/money/accounts');
    accOpts = (accs || []).filter(a => a.active !== false).map(a => [String(a.id), (a.kind || '') + ' — ' + a.name]);
  } catch (e) { /* comptes optionnels si non autorisé */ }
  form(tr('cash_movement', 'Mouvement de caisse'), [
    ['kind', tr('cash_mv_kind', 'Type'), 's', [['encaissement', tr('cash_kind_encaissement', 'Encaissement')], ['decaissement', tr('cash_kind_decaissement', 'Décaissement')], ['depot_bancaire', tr('cash_kind_depot', 'Dépôt bancaire')], ['retrait', tr('cash_kind_retrait', 'Retrait')]]],
    ['amount', tr('expense_amount', 'Montant'), 'number'],
    ['label', tr('cash_mv_label', 'Libellé')],
    ...(accOpts.length ? [['account_id', tr('cash_mv_account', 'Compte (obligatoire si dépôt/retrait banque)'), 's', accOpts]] : [])
  ], {}, async d => {
    if ((d.kind === 'depot_bancaire' || d.kind === 'retrait') && !d.account_id) {
      toast(tr('cash_mv_need_account', 'Sélectionnez le compte bancaire / Mobile Money pour un dépôt ou un retrait.'), 'error');
      return;
    }
    if (d.account_id) d.account_id = Number(d.account_id);
    await Po('/cash/movements', d);
    closeM();
    go('caisse');
  });
};
async function vAlert() { const ls = await G('/notifications'); return T(['Date', 'Niveau', 'Message', ''], ls.map(n => [dt(n.created_at), `<span class="tag ${n.level == 'info' ? '' : 'x'}">${n.level}</span>`, esc(n.message), (n.kind == 'licence_expiration' && typeof requestRenewal == 'function' ? `<button onclick="requestRenewal()">Renouveler</button> ` : '') + (n.read_at ? '' : `<button class="b2" onclick="Po('/notifications/${n.id}/read').then(()=>go('alert'))">Lu</button>`)])); }
async function vAudit() { const ls = await G('/audit'); const mo = new Date().toISOString().slice(0, 8) + '01', td = new Date().toISOString().slice(0, 10); return `<div class="bar"><input class="q" placeholder="Filtrer" oninput="flt(this)"><button class="b2" onclick="dlFile('/finance/audit?from=${mo}&to=${td}&format=pdf','audit')">Rapport PDF (mois)</button><button class="b2" onclick="dlFile('/finance/audit?from=${mo}&to=${td}&format=xlsx','audit')">Excel</button></div>` + T(['Date', 'Utilisateur', 'Module', 'Action', 'Avant', 'Après'], ls.map(a => [dts(a.created_at), esc(a.login), esc(a.module), esc(a.action), esc(a.old_value ? JSON.stringify(a.old_value) : ''), esc(a.new_value ? JSON.stringify(a.new_value) : '')])); }
async function vParam() {
  const us = await G('/users');
  const consistency = typeof roleConsistencyBanner === 'function' ? await roleConsistencyBanner().catch(() => '') : '';
  const canManageUsers = can('user.manage');
  // role.assign OU user.manage (Gérant) peut changer le rôle
  const canAssignRoles = can('role.assign') || canManageUsers;

  const actions = u =>
    (canManageUsers && u.failed_logins >= 5 ? `<button class="b2" onclick="Po('/users/${u.id}/unlock').then(()=>go('param'))">Débloquer</button> ` : '') +
    (canManageUsers && canTouchUser(u) ? `<button class="b2" onclick="typeof editUserProfile==='function'&&editUserProfile(${Number(u.id)},${jsArg(u.login)},${jsArg(u.full_name||'')},${jsArg(u.job_title||'')},${!!u.active})">Modifier</button> ` : '') +
    (canAssignRoles && canTouchUser(u) && !isSelfUser(u) ? `<button class="b2" onclick="typeof changeUserRole==='function'?changeUserRole(${Number(u.id)},${jsArg(u.login)},${jsArg(u.role)}):toast('Fonction rôle indisponible','error')">Rôle</button>` : '');

  return consistency + `<div class="bar">
    ${canManageUsers ? '<button onclick="addU()">Ajouter un utilisateur</button>' : ''}
   ${canManageUsers ? `<button class="b2" onclick="go(ME&&ME.is_global?'roles':'teamroles')">Gérer les rôles</button>` : ''}
  </div>` +
    T(['Identifiant', 'Rôle', 'Échecs', 'Dernière connexion', ''],
      us.map(u => [esc(u.login), u.role, u.failed_logins, dt(u.last_login_at), actions(u)]));
}
/* addU délégué à window.addU (ext-roles.js) — exige employee_id */
const addU = (...args) => { if (typeof window.addU === 'function') return window.addU(...args); toast('Module rôles non chargé', 'error'); };
/* ---------- navigation et session ---------- */
const NAVOF = { clot: 'quart', rapq: 'quart', empf: 'emp' }, TITLES = { clot: 'Clôture du quart', rapq: 'Rapport de quart', empf: 'Fiche employé' };
const VM = { dash: vDash, quart: vQuart, clot: vClot, rapq: vRapq, ventes: vVentes, prod: vProd, pompes: vPompes, cli: vCli, four: vFour, emp: vEmp, caisse: vCaisse, alert: vAlert, audit: vAudit, param: vParam };
/** Historique SPA pour le bouton Retour (toutes interfaces SuperAdmin + client). */
const NAV_HISTORY = [];
const MAX_NAV_HISTORY = 40;
let __navSilent = false;
function updateBackBtn() {
  const btn = document.getElementById('nav-back');
  if (!btn) return;
  const canBack = NAV_HISTORY.length > 0;
  btn.disabled = !canBack;
  btn.style.opacity = canBack ? '1' : '0.45';
  btn.title = canBack ? 'Retour à la page précédente' : 'Aucune page précédente';
}
window.updateBackBtn = updateBackBtn;
window.goBack = async function () {
  if (!NAV_HISTORY.length) {
    const home = typeof defaultView === 'function' ? defaultView() : (ME?.is_global ? 'admin' : 'dash');
    return go(home);
  }
  const prev = NAV_HISTORY.pop();
  updateBackBtn();
  __navSilent = true;
  try { await go(prev.k, prev.a); } finally { __navSilent = false; }
};
/* Onglet coupé par le contrat du compte client (option view_<onglet>). */
function contractBlockedView(k) {
  const cf = ME && !ME.is_global && ME.contract && !ME.contract.unrestricted ? (ME.contract.features || {}) : null;
  return !!(cf && ('view_' + k) in cf && featOff(cf['view_' + k]));
}
/* Masque les boutons dont l'action est exactement go('onglet') quand cet onglet est coupé.
   Les boutons dont l'action est conditionnelle (ex. import qui ouvre un autre écran) restent visibles. */
function hideContractBlockedButtons(root) {
  (root || document).querySelectorAll('[onclick]').forEach(el => {
    const m = /^go\('([a-z_]+)'\)$/.exec(el.getAttribute('onclick') || '');
    if (m && contractBlockedView(m[1])) el.style.display = 'none';
  });
}
/* Les vues sont rendues après go() : on repasse à chaque changement du DOM (regroupé par frame). */
if (typeof MutationObserver === 'function' && document.body) {
  let pendingSweep = false;
  new MutationObserver(() => {
    if (pendingSweep) return;
    pendingSweep = true;
    requestAnimationFrame(() => { pendingSweep = false; hideContractBlockedButtons(); });
  }).observe(document.body, { childList: true, subtree: true });
}

async function go(k, a) {
  // Onglet coupé par le contrat du compte client (option view_<onglet>) : aucune navigation,
  // quel que soit le point d'entrée (menu, tuile, bouton, lien). Le menu le masque déjà.
  if (contractBlockedView(k)) { toast('Cet onglet n’est pas inclus dans votre contrat.', 'error'); return; }
  const navEpoch = ++NAV_EPOCH;
  // Empiler la vue courante avant changement (sauf retour arrière)
  if (!__navSilent && cur && (cur !== k || arg !== a)) {
    const last = NAV_HISTORY[NAV_HISTORY.length - 1];
    if (!last || last.k !== cur || last.a !== arg) {
      NAV_HISTORY.push({ k: cur, a: arg });
      if (NAV_HISTORY.length > MAX_NAV_HISTORY) NAV_HISTORY.shift();
    }
  }
  cur = k; arg = a; const on = NAVOF[k] || k;
  // Navigation latérale avec icônes
  if (typeof renderNav === 'function') renderNav(on);   // menu vertical à sous-menus flottants (ext-shell.js)
  else {
    // Toujours filtrer via canView (respecte SUPERADMIN_VIEWS / GLOBAL_ONLY_VIEWS)
    const items = Object.keys(V).filter(x => canView(x));
    $('#nav').innerHTML = '<h1><span class="logo" data-brand="mark">' + brandMarkInner() + '</span><span data-brand="name">' + esc(brandName()) + '</span></h1>' +
      items.map(x => `<a class="${x == on ? 'on' : ''}" onclick="go('${x}')"><span class="ico">${NAV_ICONS[x] || '•'}</span><span class="nav-label">${esc(navLabel(x))}</span></a>`).join('');
  }
  // Bottom nav mobile
  const bn = $('#bottom-nav');
  if (bn) {
    bn.innerHTML = (ME?.is_global ? ['admin', 'clients', 'pfin'] : BOTTOM_KEYS).filter(x => canView(x)).map(x =>
      `<a class="${x == on ? 'on' : ''}" onclick="go('${x}')"><span class="ico">${NAV_ICONS[x] || '•'}</span>${esc(navLabel(x).split(' ')[0])}</a>`
    ).join('');
    // Accueil pompiste sur téléphone : l'onglet « Accueil » ramène à l'écran d'accueil (maquette du 2026-12-05).
    if (window.isPompisteMobile && window.isPompisteMobile() && typeof VM.pompiste === 'function')
      bn.innerHTML = `<a class="${on == 'pompiste' ? 'on' : ''}" onclick="go('pompiste')"><span class="ico">🏠</span>Accueil</a>` + bn.innerHTML;
  }
  $('#ttl').textContent = (V[k] ? navLabel(k) : (TITLES[k] || 'Rapport de quart'));
  $('#pg').innerHTML = skeleton();
  try {
    // Sous-vues (clot, rapq, empf…) absentes de V mais présentes dans VM + NAVOF/TITLES.
    // Autorisées si le parent (ex. quart) est visible — corrige la redirection abusive vers le Dashboard.
    const isSubView = !V[k] && typeof VM[k] === 'function' && (NAVOF[k] || TITLES[k]);
    const parentKey = NAVOF[k];
    const allowed = isSubView
      ? (parentKey ? canView(parentKey) : true)
      : (canView(k) && typeof VM[k] === 'function');
    if (!allowed || typeof VM[k] !== 'function') {
      const safeView = defaultView();
      if (safeView !== k) return await go(safeView);
      return;
    }
    const html = await VM[k]();
    if (navEpoch !== NAV_EPOCH) return;
    $('#pg').innerHTML = html;
    $('#pg').classList.add('fade-in');
  } catch (e) {
    if (navEpoch !== NAV_EPOCH || e?.stale || e?.code === 'STALE_STATION_RESPONSE') return;
    if (accessError(e)) { const safeView = defaultView(); if (safeView !== k) return await go(safeView); return; }
    $('#pg').innerHTML = `<p style="color:var(--r)">${esc(errMsg(e))}</p>`;
    toast(errMsg(e), 'error');
  }
  if (window.hydrateImages) hydrateImages();
  updateBackBtn();
  scrollTo(0, 0);
}
function stationOptions() {
  const sel = $('#stsel');
  if (!sel) return;
  const stations = Array.isArray(ME?.stations) ? ME.stations : [];
  sel.style.display = !ME?.is_global && stations.length > 1 ? '' : 'none';
  sel.innerHTML = stations.map(s => `<option value="${esc(s.id)}" ${String(s.id) === String(SID) ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
  sel.disabled = !!ME?.is_global || stations.length < 2;
  // Nom complet au survol : le sélecteur tronque les noms longs sur petit écran.
  const curSt = stations.find(s => String(s.id) === String(SID));
  sel.title = curSt ? curSt.name : '';
}
async function chSt(v) {
  // La sélection côté navigateur n'accorde aucun droit : seuls les identifiants déjà présents dans /me sont recevables.
  const next = (Array.isArray(ME?.stations) ? ME.stations : []).find(s => String(s.id) === String(v));
  if (ME?.is_global || !next) {
    stationOptions();
    toast('Cette station ne fait pas partie de vos accès.', 'error');
    return;
  }
  if (String(next.id) === String(SID)) return;
  SID = String(next.id);
  STATION_EPOCH++;
  NAV_HISTORY.length = 0;
  CUR = String(next.currency || 'FCFA').trim();
  keep();
  stationOptions();
  // Retirer immédiatement l'ancien contenu métier pendant le rechargement.
  const pg = $('#pg');
  if (pg) pg.innerHTML = skeleton();
  try {
    if (window.applyAppearance) await applyAppearance();
    if (window.loadPersonalTheme) await loadPersonalTheme();
    if (window.loadPersonalMotion) await loadPersonalMotion();
    await go(window.isPompisteMobile && window.isPompisteMobile() && typeof VM.pompiste === 'function' ? 'pompiste' : (cur || defaultView()));
  } catch (e) {
    // Si la station a encore changé entre-temps, l'erreur appartient à une transition périmée.
    if (e?.stale || e?.code === 'STALE_STATION_RESPONSE') return;
    toast('Impossible de charger cette station : ' + errMsg(e), 'error');
  }
}
async function boot() {
  // Nettoyer l'écran C2 éventuel avant d'initialiser une nouvelle session.
  document.getElementById('expired-subscription-screen')?.remove();
  document.getElementById('bottom-nav')?.removeAttribute('hidden');
  // Toujours recharger le profil depuis le serveur — jamais réutiliser un ME en mémoire
  // d'une session précédente (corrige la confusion de rôles entre comptes successifs).
  ME = await G('/me');
  // Lancer tout de suite, en parallèle, les lectures de démarrage indépendantes (avant : une par une, chacune attendait la précédente).
  const prefetchBoot = paths => { window.__pre = window.__pre || {}; paths.forEach(p => { const pr = api('GET', p); pr.catch(() => {}); window.__pre[p] = pr; }); setTimeout(() => { window.__pre = null; }, 15000); };
  if (!ME.is_global && ME.stations && ME.stations.length) {
    // Même règle de choix de station que plus bas (SID d'un autre compte jamais conservé), appliquée plus tôt pour pouvoir lancer les lectures en parallèle.
    if (!SID || !ME.stations.find(s => s.id == SID)) SID = ME.stations[0].id;
    prefetchBoot(['/me/license/status-message', '/appearance', '/me/preferences/theme', '/me/preferences/nav-colors', '/me/preferences/motion']);
  }
  if (!ME.is_global && typeof window.showExpiredSubscriptionScreen === 'function') {
    const blockedByExpiredLicense = await window.showExpiredSubscriptionScreen();
    if (blockedByExpiredLicense) return;
  }
  if (!ME.is_global && !ME.stations.length) throw new Error('Aucune station accessible');
  if (!ME.is_global) {
    // Ne jamais conserver un SID d'un autre compte : si le SID stocké n'appartient pas
    // à ce profil, on bascule sur la première station autorisée.
    if (!SID || !ME.stations.find(s => s.id == SID)) SID = ME.stations[0].id;
    CUR = ME.stations.find(s => s.id == SID).currency.trim();
  } else {
    // SuperAdmin = compte plateforme : aucune station, SID strictement null
    SID = null;
    CUR = 'FCFA';
  }
  keep();
  $('#login').innerHTML = '';
  $('#app').style.display = 'flex';
  $('#app').classList.add('ready');
  // Vider la navigation précédente avant reconstruction (évite menus du compte antérieur)
  try {
    const nav = document.getElementById('nav');
    if (nav) nav.innerHTML = '';
    const bn = document.getElementById('bn');
    if (bn) bn.innerHTML = '';
  } catch (e) {}
  stationOptions();
  // Libellés propres au Superadmin (les autres rôles gardent les libellés d'origine)
  if (ME.is_global) { if (V.admin) V.admin = ['Tableau de bord plateforme', V.admin[1]]; if (V.clients) V.clients = ['Comptes clients & licences', V.clients[1]]; }
  // L'apparence dépend d'une station : le Superadmin n'en a pas (/appearance lui est refusé). Un échec secondaire ne doit jamais bloquer l'interface.
  const soft = async fn => { try { await fn(); } catch (e) { console.warn('[boot]', e && e.message); } };
  if (!ME.is_global && window.applyAppearance) await soft(applyAppearance);
  else if (ME.is_global && window.paint) await soft(async () => paint(AP.theme));
  if (window.loadPersonalTheme) await soft(loadPersonalTheme);
  if (window.loadPersonalMotion) await soft(loadPersonalMotion);
  if (window.initShell) await soft(async () => initShell());   // barre supérieure : profil réel, date/heure, alertes
  // Recherche globale
  setupGlobalSearch();
  // Raccourcis clavier
  setupKeyboardShortcuts();
  if (ME.is_global && typeof VM.admin === 'function') go('admin');
  else if (ME.successful_login_count <= 3 && typeof VM.onboard === 'function' && !localStorage.getItem('smp-onboard-done-' + ME.id) && !(window.isPompisteMobile && window.isPompisteMobile())) go('onboard');
  else if (!ME.is_global && typeof VM.direction === 'function' && (can('report.view') || can('finance.view') || can('user.manage'))) go(typeof canView === 'function' && canView('dash') && typeof VM.dash === 'function' ? 'dash' : 'direction');
  else go(defaultView());
  // Vue de démarrage choisie : le bandeau peut être posé (il dépend de la vue affichée).
  window.__viewSettled = true; window.dispatchEvent(new Event('smp:boot-view'));
}
function showLogin() {
  $('#app').style.display = 'none';
  $('#app').classList.remove('ready');
  $('#login').innerHTML = `<div class="login-shell">
    <aside class="login-brand">
      <div class="login-brand-inner">
        <div class="login-mark" data-brand="mark">${brandMarkInner()}</div>
        <h1 data-brand="name">${esc(brandName())}</h1>
        <p class="login-tagline" data-brand="tagline" ${BRAND.tagline ? '' : 'hidden'}>${esc(BRAND.tagline || '')}</p>
      </div>
      <small class="login-copy">© ${new Date().getFullYear()}</small>
    </aside>
    <section class="login-form-wrap">
      <div class="card login-card">
        <h2>Connexion</h2>
        <p style="margin:0 0 14px;color:var(--m);font-size:13px">Connectez-vous pour continuer</p>
        <label>Identifiant<input id="lu" autocomplete="username"></label>
        <label style="margin-top:10px">Mot de passe<span style="position:relative;display:block"><input id="lp" type="password" autocomplete="current-password" style="width:100%;padding-right:48px;box-sizing:border-box" onkeydown="if(event.key=='Enter')doLogin()"><button type="button" id="lpeye" aria-label="Afficher le mot de passe" aria-pressed="false" onclick="togglePwdView()" style="position:absolute;right:4px;top:50%;transform:translateY(-50%);width:40px;height:36px;margin:0;padding:0;background:none;border:0;color:var(--m);font-size:18px;cursor:pointer">👁</button></span></label>
        <button style="width:100%;margin-top:16px" onclick="doLogin()">Se connecter</button>
        <button type="button" class="b2" data-pwa-install hidden onclick="pwaInstall()" style="width:100%;margin-top:10px">Installer l’application</button>
        <p style="font-size:11px;color:var(--m);margin:10px 0 0;text-align:center">PWA — fonctionne hors navigateur une fois installée (données toujours en ligne)</p>
      </div>
    </section>
  </div>`;
  loadBrand();   // l'identité à jour (nom, slogan, logo) remplace les valeurs par défaut dès sa réception
  // Afficher le bouton install si l'événement a déjà été capturé
  try { if (window.pwaInstall) document.querySelectorAll('[data-pwa-install]').forEach(() => {}); } catch (e) {}
}
async function doLogin() {
  try {
    // Toujours repartir d'un état mémoire propre avant d'accepter un nouveau compte
    // (évite la conservation du profil / des menus / du rôle de l'utilisateur précédent).
    resetInMemoryState();
    clearSession();
    const j = await api('POST', '/auth/login', { login: $('#lu').value.trim(), password: $('#lp').value });
    TK = j.token;
    keep();
    await boot();
  } catch (e) {
    toast(errMsg(e), 'error');
    if (/clé d.accès/i.test(e.message || '')) showLogin();   // laissez-passer expiré : retour à l'accueil pour ressaisir la clé
  }
}
async function logout() {
  try { await Po('/auth/logout'); } catch (e) {}
  // Révoque côté serveur déjà fait ; on efface tout côté client pour garantir
  // qu'un compte suivant dans le même navigateur ne hérite d'aucun état.
  resetInMemoryState();
  clearSession();
  document.body.classList.remove('focus-mode');
  // Vider le contenu de l'application pour éviter tout flash de données de l'ancien compte
  try {
    const pg = document.getElementById('pg');
    if (pg) pg.innerHTML = '';
    const nav = document.getElementById('nav');
    if (nav) nav.innerHTML = '';
    const bn = document.getElementById('bn');
    if (bn) bn.innerHTML = '';
  } catch (e) {}
  showLogin();
}

/* ---------- Recherche globale (palette Ctrl/⌘+K) ---------- */
let _gsResults = [];
let _gsIndex = -1;
let _gsTimer = null;

function setupGlobalSearch() {
  const input = $('#gs');
  const box = $('#search-results');
  if (!input || !box) return;
  input.setAttribute('placeholder', 'Rechercher… (Ctrl+K ou /)');
  input.addEventListener('input', () => {
    clearTimeout(_gsTimer);
    const q = input.value.trim();
    if (q.length < 2) {
      box.classList.remove('show');
      box.innerHTML = '';
      _gsResults = [];
      _gsIndex = -1;
      return;
    }
    _gsTimer = setTimeout(() => runSearch(q), 200);
  });
  input.addEventListener('keydown', e => {
    const box = $('#search-results');
    if (!box || !box.classList.contains('show')) {
      if (e.key === 'Escape') { input.blur(); }
      return;
    }
    const items = box.querySelectorAll('a[data-i]');
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      _gsIndex = Math.min(_gsIndex + 1, items.length - 1);
      gsHighlight(items);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      _gsIndex = Math.max(_gsIndex - 1, 0);
      gsHighlight(items);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (_gsIndex >= 0 && items[_gsIndex]) items[_gsIndex].click();
      else if (items[0]) items[0].click();
    } else if (e.key === 'Escape') {
      box.classList.remove('show');
      input.blur();
    }
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('#global-search') && !e.target.closest('#gs-palette')) {
      box.classList.remove('show');
    }
  });
}

function gsHighlight(items) {
  items.forEach((el, i) => el.classList.toggle('gs-active', i === _gsIndex));
  if (_gsIndex >= 0 && items[_gsIndex]) items[_gsIndex].scrollIntoView({ block: 'nearest' });
}

function openGlobalSearch() {
  const input = $('#gs');
  if (!input) return;
  input.focus();
  input.select();
  if (input.value.trim().length >= 2) runSearch(input.value.trim());
}

function gsNavigate(r) {
  const box = $('#search-results');
  if (box) box.classList.remove('show');
  const gs = $('#gs');
  if (gs) gs.value = '';
  try {
    if (r.action === 'showEmp' && typeof window.showEmp === 'function') {
      window.showEmp(r.arg || r.id);
      return;
    }
    if (r.action === 'billShow' && typeof window.billShow === 'function') {
      window.billShow(r.arg || r.id);
      return;
    }
    if (r.action === 'showShiftFull' && typeof window.showShiftFull === 'function') {
      window.showShiftFull(r.arg || r.id);
      return;
    }
    if (typeof r.action === 'function') {
      r.action();
      return;
    }
    if (r.go) {
      if (r.arg != null && r.arg !== '') go(r.go, r.arg);
      else go(r.go);
    }
  } catch (e) {
    toast(typeof errMsg === 'function' ? errMsg(e) : (e.message || String(e)), 'error');
  }
}

async function runSearch(q) {
  const box = $('#search-results');
  if (!box) return;
  q = String(q || '').trim();
  if (q.length < 2) {
    box.classList.remove('show');
    return;
  }
  box.innerHTML = '<div class="gs-empty">Recherche…</div>';
  box.classList.add('show');
  _gsResults = [];
  _gsIndex = -1;

  // 1) Menus locaux (instantané)
  const menuHits = [];
  try {
    Object.keys(V || {}).filter(k => typeof canView === 'function' ? canView(k) : true).forEach(k => {
      const title = (V[k] && V[k][0]) || k;
      if (title.toLowerCase().includes(q.toLowerCase())) {
        menuHits.push({ type: 'Menu', label: title, sub: '', go: k });
      }
    });
  } catch (_) {}

  // 2) API serveur
  let apiHits = [];
  try {
    const data = await G('/search?q=' + encodeURIComponent(q));
    apiHits = (data && data.results) || [];
  } catch (e) {
    // Repli client si API indisponible
    try {
      if (!ME?.is_global) {
        if (can('sale.create') || can('report.view') || can('stock.adjust')) {
          const prods = await G('/products').catch(() => []);
          prods.filter(p => ((p.name || '') + (p.barcode || '') + (p.sku || '')).toLowerCase().includes(q.toLowerCase())).slice(0, 6)
            .forEach(p => apiHits.push({ type: 'Produit', label: p.name, sub: 'stock ' + (typeof fl === 'function' ? fl(p.stock) : p.stock), go: 'prodf', arg: p.id }));
        }
        if (can('customer.view') || can('sale.create')) {
          const clients = await G('/customers').catch(() => []);
          clients.filter(c => ((c.name || '') + (c.phone || '')).toLowerCase().includes(q.toLowerCase())).slice(0, 5)
            .forEach(c => apiHits.push({ type: 'Client', label: c.name, sub: c.phone || '', go: 'clidet', arg: c.id }));
        }
      }
    } catch (_) {}
  }

  _gsResults = [...menuHits, ...apiHits].slice(0, 20);
  if (!_gsResults.length) {
    box.innerHTML = '<div class="gs-empty">Aucun résultat pour « ' + esc(q) + ' »</div>';
    return;
  }
  box.innerHTML = _gsResults.map((r, i) =>
    `<a href="#" data-i="${i}" class="gs-item" role="option">` +
    `<span class="sr-type">${esc(r.type || '')}</span>` +
    `<span class="gs-label">${esc(r.label || '')}</span>` +
    (r.sub ? `<span class="gs-sub">${esc(r.sub)}</span>` : '') +
    `</a>`
  ).join('');
  box.querySelectorAll('a[data-i]').forEach((el, i) => {
    el.addEventListener('click', ev => {
      ev.preventDefault();
      gsNavigate(_gsResults[i]);
    });
    el.addEventListener('mouseenter', () => {
      _gsIndex = i;
      gsHighlight(box.querySelectorAll('a[data-i]'));
    });
  });
  _gsIndex = 0;
  gsHighlight(box.querySelectorAll('a[data-i]'));
}

/* ---------- Raccourcis clavier ---------- */
function setupKeyboardShortcuts() {
  document.addEventListener('keydown', e => {
    // Palette globale : Ctrl+K / ⌘+K (même depuis un champ)
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      openGlobalSearch();
      return;
    }
    // Ignorer si on tape dans un champ (sauf / déjà géré plus haut pour gs)
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
      if (e.key === 'Escape') document.activeElement.blur();
      return;
    }
    if (e.key === '/' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const gs = $('#gs');
      if (gs) { gs.focus(); gs.select(); }
      return;
    }
    if (e.key === 'n' && can('sale.create')) { e.preventDefault(); if (typeof addS === 'function') addS(); }
    if (e.key === 'q') { e.preventDefault(); go('quart'); }
    if (e.key === 'd') { e.preventDefault(); go('dash'); }
    if (e.key === 'f' && e.shiftKey) { e.preventDefault(); toggleFocusMode(); }
  });
}

// Démarrage après chargement de TOUS les scripts d'extension (ext-*.js) : sinon, avec une réponse /me rapide, le premier affichage
// pouvait se faire avant l'enregistrement de leurs vues et de la navigation (course au chargement).
const start = () => { loadBrand(); TK ? boot().catch(showLogin) : showLogin(); };
document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();

/* Voir / masquer le mot de passe sur l'écran de connexion */
window.togglePwdView = function () {
  const i = document.getElementById('lp'), b = document.getElementById('lpeye');
  if (!i || !b) return;
  const show = i.type === 'password';
  i.type = show ? 'text' : 'password';
  b.textContent = show ? '🙈' : '👁';
  b.setAttribute('aria-pressed', String(show));
  b.setAttribute('aria-label', show ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
  i.focus();
};;
/* ==== /ext-core.js ==== */
'use strict';
// Extensions du client : apparence et pied de page, images, moyens de paiement, ventes carburant (index / litres / montant),
// fiche employé (quarts, performances, écarts, dettes, avances, paie, situation financière) et Gestion RH.
let AP = { theme: { mode: 'light', primary: '#0a6b5c', secondary: '#647184' }, footer: {}, station: {}, payment_methods: [], expense_categories: [], fuel_amount_entry_allowed: true };
// Moyens de règlement liés à un compte ACTIF : espèces (caisse) ou banque / mobile money rattaché à un compte actif.
// Libellé = « Moyen — Compte », valeur = code du moyen (le serveur en déduit le compte crédité).
const pmAccOpts = (excl = ['credit']) => (AP.payment_methods || [])
  .filter(m => !excl.includes(m.kind) && (m.kind === 'especes' || (m.account_id && m.account_active)))
  .map(m => [m.code, m.kind === 'especes' ? m.label + ' — Caisse' : m.label + ' — ' + (m.account_name || 'Compte #' + m.account_id)]);
async function refreshPmAccounts() { try { const a = await G('/appearance'); if (a && Array.isArray(a.payment_methods)) AP.payment_methods = a.payment_methods; } catch (_) { /* on garde la liste en mémoire */ } }
// Liste commune à tous les écrans où l'on choisit un mode de paiement : seuls les moyens liés à un compte ACTIF (ou la caisse) sont proposés.
const pmOpts = (excl = []) => (AP.payment_methods.length ? AP.payment_methods : [{ code: 'especes', label: 'Espèces', kind: 'especes' }])
  .filter(m => !excl.includes(m.kind) && (m.kind === 'especes' || (m.account_id && m.account_active)))
  .map(m => [m.code, m.kind === 'especes' ? m.label + ' — Caisse' : m.label + ' — ' + (m.account_name || 'Compte #' + m.account_id)]);
const monthNow = () => new Date().toISOString().slice(0, 7), dayNow = () => new Date().toISOString().slice(0, 10), monthFirst = () => monthNow() + '-01';
const fmtN = v => typeof v == 'number' ? new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 }).format(v) : esc(v ?? '');
const kvh = rows => `<div class="kv">${rows.map(([k, v]) => `<span>${k}</span><b>${v ?? ''}</b>`).join('')}</div>`;
const card = (l, v, n = '') => `<div class="card"><small>${l}</small><b>${v}</b>${n ? `<small>${n}</small>` : ''}</div>`;

/* ---------- Apparence, pied de page ---------- */
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const lum = h => { const [r, g, b] = hexRgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };
const mix = (h, bg, t) => '#' + hexRgb(h).map((v, i) => Math.round(v * t + hexRgb(bg)[i] * (1 - t)).toString(16).padStart(2, '0')).join('');
function paint(t) {
  const d = document.documentElement, dark = t.mode == 'dark';
  d.dataset.theme = t.mode; d.style.setProperty('--p', t.primary); d.style.setProperty('--pl', mix(t.primary, dark ? '#16212b' : '#ffffff', .16)); d.style.setProperty('--m', t.secondary);
  let st = $('#thm'); if (!st) { st = document.createElement('style'); st.id = 'thm'; document.head.appendChild(st); }
  const fg = lum(t.primary) > .4 ? '#111' : '#fff';   // texte des boutons toujours lisible, quelle que soit la couleur choisie
  st.textContent = `:where(button:not(.b2):not(.bd)){color:${fg}}.tabs a.on{color:${fg}}`;   // :where + sans !important : les boutons à fond clair/transparent (onglets, segments de période…) gardent leur couleur propre (correctif 2026-11-01)
}
function renderFooter() {
  const f = AP.footer || {}, s = AP.station || {}, parts = [f.text, f.show_copyright !== false ? (f.copyright || `© ${new Date().getFullYear()} ${s.name || ''}`) : ''].filter(Boolean);
  $('#ft').innerHTML = (parts.length ? `<div>${parts.map(esc).join(' · ')}</div>` : '') + (f.forced_signature ? `<div class="forced-sig">${esc(f.forced_signature)}</div>` : '') + (f.show_ad && f.ad_text ? `<div class="ad">${esc(f.ad_text)}</div>` : '');
}
async function applyAppearance() { AP = await G('/appearance'); paint(AP.theme); renderFooter(); CUR = (AP.station.currency || 'FCFA').trim(); if (typeof refreshTenantBrand === 'function') await refreshTenantBrand(); }
async function loadPersonalMotion() {
  if (!ME) { document.documentElement.dataset.motion = 'subtle'; return; }
  var mode = 'subtle';
  try {
    var key = 'smp-motion-user-' + ME.id;
    var cached = localStorage.getItem(key);
    if (['off','subtle','full'].includes(cached)) mode = cached;
    document.documentElement.dataset.motion = mode;
    var pref = await G('/me/preferences/motion');
    if (['off','subtle','full'].includes(pref.mode)) mode = pref.mode;
    document.documentElement.dataset.motion = mode;
    try { localStorage.setItem(key, mode); } catch (_) {}
  } catch (_) { document.documentElement.dataset.motion = mode; }
}

async function loadPersonalTheme() {
  if (!ME) return;
  try {
    const localKey = 'smp-theme-user-' + ME.id;
    const cached = localStorage.getItem(localKey);
    if (cached) { try { paint(JSON.parse(cached)); } catch (_) {} }
    const r = await G('/me/preferences/theme');
    window.__personalThemeAllowed = r.allowed !== false;
    if (r.theme) {
      paint(r.theme);
      try { localStorage.setItem(localKey, JSON.stringify(r.theme)); } catch (_) {}
    }
    if (typeof updateThemeToggleBtn === 'function') updateThemeToggleBtn();
  } catch (_) {
    window.__personalThemeAllowed = true;
    if (typeof updateThemeToggleBtn === 'function') updateThemeToggleBtn();
  }
}
function updateThemeToggleBtn() {
  const btn = document.getElementById('theme-toggle');
  if (!btn) return;
  const dark = document.documentElement.dataset.theme === 'dark';
  btn.textContent = dark ? '☀️' : '🌙';
  btn.title = dark ? 'Passer en mode jour (clair)' : 'Passer en mode nuit (sombre)';
  btn.setAttribute('aria-label', btn.title);
}
window.updateThemeToggleBtn = updateThemeToggleBtn;
window.loadPersonalMotion = loadPersonalMotion;

/** Bascule rapide jour / nuit (bouton en haut de page). */
window.toggleDayNight = async function () {
  try {
    const d = document.documentElement;
    const next = d.dataset.theme === 'dark' ? 'light' : 'dark';
    const base = (typeof AP !== 'undefined' && AP.theme) || { primary: '#0a6b5c', secondary: '#647184' };
    let primary = base.primary || '#0a6b5c', secondary = base.secondary || '#647184';
    try {
      const r = await G('/me/preferences/theme');
      if (r.theme) { primary = r.theme.primary || primary; secondary = r.theme.secondary || secondary; }
    } catch (_) {}
    const value = { mode: next, primary, secondary };
    paint(value);
    updateThemeToggleBtn();
    try { if (ME) localStorage.setItem('smp-theme-user-' + ME.id, JSON.stringify(value)); } catch (_) {}
    if (ME) {
      try {
        await api('PUT', '/me/preferences/theme', { theme: value });
        toast(next === 'dark' ? 'Mode nuit activé' : 'Mode jour activé', 'success');
      } catch (_) {
        toast(next === 'dark' ? 'Mode nuit (local)' : 'Mode jour (local)');
      }
    }
  } catch (e) {
    if (typeof toast === 'function') toast(typeof errMsg === 'function' ? errMsg(e) : e.message, 'error');
  }
};

window.personalThemeEditor = async function () {
  try {
    let current = { mode: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light', primary: '#0a6b5c', secondary: '#647184' };
    try {
      const r = await G('/me/preferences/theme');
      if (r.theme) current = { ...current, ...r.theme };
      window.__personalThemeAllowed = r.allowed !== false;
    } catch (_) { window.__personalThemeAllowed = true; }
    form('Mon thème personnel', [
      ['mode', 'Mode', 's', [['light', 'Clair (jour)'], ['dark', 'Sombre (nuit)']]],
      ['primary', 'Couleur principale', 'color'],
      ['secondary', 'Couleur secondaire', 'color']
    ], current, async d => {
      const value = { mode: d.mode, primary: d.primary, secondary: d.secondary };
      await window.savePersonalTheme(value);
      closeM();
    });
  } catch (e) {
    if (typeof toast === 'function') toast(typeof errMsg === 'function' ? errMsg(e) : e.message, 'error');
  }
};

window.savePersonalTheme = async function (themeValue) {
  try {
    paint(themeValue);
    updateThemeToggleBtn();
    try { if (ME) localStorage.setItem('smp-theme-user-' + ME.id, JSON.stringify(themeValue)); } catch (_) {}
    await api('PUT', '/me/preferences/theme', { theme: themeValue });
    toast('Thème personnel enregistré', 'success');
  } catch (e) {
    /* Le thème est déjà appliqué et gardé sur cet appareil ; seule la synchronisation serveur a échoué. */
    toast('Thème appliqué sur cet appareil. Synchronisation serveur impossible pour le moment (' + (typeof errMsg === 'function' ? errMsg(e) : e.message) + ').', 'error');
  }
};
function chgLogin() { form('Changer mon identifiant', [['login', 'Nouvel identifiant (3 caractères min.)', 'text'], ['current', 'Mot de passe actuel (confirmation)', 'password']], { login: (typeof ME !== 'undefined' && ME && ME.login) || '' }, async d => { const r = await Po('/auth/login-change', { current: d.current, login: String(d.login || '').trim() }); if (typeof ME !== 'undefined' && ME) ME.login = r.login; closeM(); toast('Identifiant modifié : ' + r.login); }); }
window.chgLogin = chgLogin;
function chgPwd() { form('Changer mon mot de passe', [['current', 'Mot de passe actuel', 'password'], ['next', 'Nouveau mot de passe (8 caractères min.)', 'password'], ['again', 'Confirmer le nouveau mot de passe', 'password']], {}, async d => { if (d.next !== d.again) throw new Error('Les deux mots de passe ne correspondent pas'); await Po('/auth/password', { current: d.current, next: d.next }); closeM(); toast('Mot de passe modifié'); }); }

/* ---------- Images : photo ou logo, avatar par défaut, aperçu avant validation ---------- */
const initials = n => String(n || '?').split(/\s+/).slice(0, 2).map(x => x[0] || '').join('').toUpperCase();
const IMGC = {};
function av(ent, id, photo, name, big) {
  const cls = 'av' + (big ? ' big' : ''), imageAllowed = can('image.manage') || (ent === 'stations' && (can('settings.edit') || can('appearance.manage'))) || (ent === 'products' && (can('price.edit') || can('stock.adjust'))), edit = imageAllowed ? ` onclick="event.stopPropagation();pickImage('${ent}',${id})" style="cursor:pointer" title="${ent === 'stations' ? 'Changer le logo de la station' : 'Changer la photo'}"` : '';
  return photo ? `<img class="${cls}" data-ent="${ent}" data-id="${id}" data-name="${esc(name || '')}" alt=""${edit}>` : `<span class="${cls}"${edit}>${esc(initials(name))}</span>`;
}
async function hydrateImages() {
  for (const im of document.querySelectorAll('img[data-ent]')) {
    const k = im.dataset.ent + '/' + im.dataset.id;
    try { if (!IMGC[k]) { const r = await fetch('/api/images/' + k, { headers: { Authorization: 'Bearer ' + TK, 'X-Station-Id': SID } }); if (!r.ok) throw 0; IMGC[k] = URL.createObjectURL(await r.blob()); } im.src = IMGC[k]; }
    catch (e) { const sp = document.createElement('span'); sp.className = im.className; sp.textContent = initials(im.dataset.name || ''); im.replaceWith(sp); }
  }
}
async function uploadImage(ent, id, dataUrl) { await api('PUT', `/images/${ent}/${id}`, { data_url: dataUrl }); delete IMGC[ent + '/' + id]; }
window.pickImage = function pickImage(ent, id) {
  modal(`<h3>Photo / logo</h3><p style="color:var(--m)">PNG, JPEG ou WebP, 2 Mo maximum.</p><input type="file" id="imf" accept="image/png,image/jpeg,image/webp"><div style="margin:12px 0"><img id="imp" class="av big" style="display:none;width:120px;height:120px;border-radius:12px"></div><div class="r"><button class="bd" id="imd">Supprimer la photo</button><button class="b2" onclick="closeM()">Annuler</button><button id="imo" disabled>Enregistrer</button></div>`);
  let data = null;
  $('#imf').onchange = e => { const f = e.target.files[0]; if (!f) return; if (!/^image\/(png|jpeg|webp)$/.test(f.type)) return toast('Format refusé : PNG, JPEG ou WebP uniquement'); if (f.size > 2 * 1024 * 1024) return toast('Fichier trop volumineux (2 Mo maximum)'); const rd = new FileReader(); rd.onload = () => { data = rd.result; $('#imp').src = data; $('#imp').style.display = ''; $('#imo').disabled = false; }; rd.readAsDataURL(f); };
  $('#imo').onclick = async () => { try { await uploadImage(ent, id, data); closeM(); toast('Image enregistrée'); go(cur, arg); if (ent == 'stations') { window.__tenantLogoKey = null; if (window.applyAppearance) await applyAppearance(); } } catch (e) { toast(errMsg(e)); } };
  $('#imd').onclick = () => ask('Supprimer cette image ?', async () => { await api('DELETE', `/images/${ent}/${id}`); delete IMGC[ent + '/' + id]; if (ent === 'stations') { window.__tenantLogoKey = null; if (window.__tenantLogoUrl) { URL.revokeObjectURL(window.__tenantLogoUrl); window.__tenantLogoUrl = null; } } toast('Image supprimée'); go(cur, arg); if (ent === 'stations' && window.applyAppearance) await applyAppearance(); });
}

/* ---------- Quart : ouverture avec affectation des employés aux pompes ---------- */
async function openQ() {
  const [pm, rg, em] = await Promise.all([G('/pumps'), G('/cash/registers'), G('/employees').catch(() => [])]), cs = pm.filter(p => p.status == 'active').flatMap(p => p.counters.map(c => ({ ...c, pn: p.name }))), act = em.filter(e => e.status == 'actif');
  const pumpOpts = [['', 'Aucune pompe'], ...pm.filter(p => p.status == 'active').map(p => [p.id, p.name])];
  const shiftRoles = [['', 'Sélectionner le rôle'], ['chef_quart', 'Chef de quart'], ['pompiste', 'Pompiste'], ['caissier', 'Caissier / caissière'], ['superviseur', 'Superviseur'], ['autre', 'Autre participant']];
  const ROLE_LABEL = { chef_quart: 'Chef de quart', pompiste: 'Pompiste', caissier: 'Caissier / caissière', superviseur: 'Superviseur', autre: 'Autre participant' };
  // Rôle proposé d'après la fonction de l'employé (modifiable).
  const guessRole = e => { const t = String(e.position || ''); return /pompist/i.test(t) ? 'pompiste' : /caissi/i.test(t) ? 'caissier' : /superviseur|chef de piste/i.test(t) ? 'superviseur' : ''; };
  const opt = (v, l, sel) => `<option value="${esc(v)}"${String(v) === String(sel) ? ' selected' : ''}>${esc(l)}</option>`;
  const rowHtml = () => `<div class="pt-row" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr)) auto;gap:8px;align-items:end;margin-bottom:8px">
      <label style="margin:0">Employé<select class="pt-emp" onchange="ptEmpChanged(this)"><option value="">— Choisir un employé —</option>${act.map(e => opt(e.id, e.first_name + ' ' + e.last_name)).join('')}</select></label>
      <label style="margin:0">Rôle<select class="pt-role">${shiftRoles.map(([v, l]) => opt(v, l)).join('')}</select></label>
      <label style="margin:0">Pompe<select class="pt-pump" onchange="ptRefresh()">${pumpOpts.map(([v, l]) => opt(v, l)).join('')}</select></label><span style="display:flex;gap:4px"><button type="button" class="b2 pt-addp" title="Ajouter une 2e pompe à cet employé" onclick="ptAddPump(this)">+ Pompe</button><button type="button" class="b2 pt-del" title="Retirer ce participant" aria-label="Retirer ce participant" onclick="ptRemove(this)">✕</button></span>
      <label class="pt-pump2-wrap" style="margin:0;display:none;grid-column:1 / -1">Pompe 2<span style="display:flex;gap:6px;align-items:center"><select class="pt-pump2" style="flex:1 1 auto;min-width:0" onchange="ptRefresh()"><option value="">— Aucune —</option>${pumpOpts.slice(1).map(([v, l]) => opt(v, l)).join('')}</select><button type="button" class="b2" title="Retirer la 2e pompe" aria-label="Retirer la 2e pompe" onclick="ptDelPump(this)">✕</button></span></label></div>`;
  const rows = () => [...document.querySelectorAll('#pt-list .pt-row')];
  // Un employé ne peut apparaître que sur une seule ligne : les choix déjà pris sont grisés ailleurs.
  window.ptRefresh = () => {
    const taken = new Set(rows().map(r => r.querySelector('.pt-emp').value).filter(Boolean));
    rows().forEach(r => { const mine = r.querySelector('.pt-emp').value; r.querySelectorAll('.pt-emp option').forEach(o => { o.disabled = !!o.value && o.value !== mine && taken.has(o.value); }); });
    const add = document.getElementById('pt-add'); if (add) add.disabled = taken.size >= act.length;
    // Une pompe ne peut être choisie qu'une fois dans tout le quart : les choix déjà pris sont grisés ailleurs.
    const ps = [...document.querySelectorAll('#pt-list .pt-pump, #pt-list .pt-pump2')], tp = new Set(ps.map(x => x.value).filter(Boolean));
    ps.forEach(sl => sl.querySelectorAll('option').forEach(o => { o.disabled = !!o.value && o.value !== sl.value && tp.has(o.value); }));
    rows().forEach(r => { const w = r.querySelector('.pt-pump2-wrap'), b = r.querySelector('.pt-addp'); if (b && w) b.disabled = w.style.display !== 'none'; });
  };
  window.ptEmpChanged = sel => {
    const e = act.find(x => String(x.id) === sel.value), role = sel.closest('.pt-row').querySelector('.pt-role');
    if (e && !role.value) role.value = guessRole(e);
    ptRefresh();
  };
  window.ptAdd = () => { const l = document.getElementById('pt-list'); l.insertAdjacentHTML('beforeend', rowHtml()); ptRefresh(); const last = l.lastElementChild; if (last) last.querySelector('.pt-emp').focus(); };
  // « + Pompe » : affiche la 2e pompe de l'employé (maximum 2 par employé et par quart, règle du serveur).
  window.ptAddPump = btn => {
    const r = btn.closest('.pt-row'), w = r.querySelector('.pt-pump2-wrap'), sl = r.querySelector('.pt-pump2');
    if (!w || !sl) return;
    const used = new Set([...document.querySelectorAll('#pt-list .pt-pump, #pt-list .pt-pump2')].map(x => x.value).filter(Boolean));
    const free = pumpOpts.slice(1).find(([v]) => !used.has(String(v)));
    if (!free) { toast('Aucune autre pompe disponible : toutes sont déjà affectées.'); return; }
    w.style.display = ''; sl.value = String(free[0]);
    ptRefresh(); sl.focus();
  };
  window.ptDelPump = btn => { const r = btn.closest('.pt-row'), w = r.querySelector('.pt-pump2-wrap'); if (w) { w.querySelector('select').value = ''; w.style.display = 'none'; } ptRefresh(); };
  window.ptRemove = btn => { const r = btn.closest('.pt-row'); if (rows().length <= 1) { r.querySelectorAll('select').forEach(x => { x.value = ''; }); const w = r.querySelector('.pt-pump2-wrap'); if (w) w.style.display = 'none'; } else r.remove(); ptRefresh(); };
  const participants = `<div style="margin-top:14px"><b>Participants du quart</b>
      <p style="color:var(--m);font-size:12px;margin:2px 0 8px">Ajoutez uniquement les employés présents. Une ligne vide est ignorée.</p>
      <div id="pt-list" style="max-height:36vh;overflow:auto;padding-right:2px">${rowHtml()}</div>
      <button type="button" class="b2" id="pt-add" onclick="ptAdd()">+ Ajouter un participant</button></div>`;
  const _now = new Date(), _pad = n => String(n).padStart(2, '0');
  const _today = _now.getFullYear() + '-' + _pad(_now.getMonth() + 1) + '-' + _pad(_now.getDate());
  const _hhmm = _pad(_now.getHours()) + ':' + _pad(_now.getMinutes());
  form('Ouverture de quart', [['kind', 'Quart', 's', ['Matin', 'Après-midi', 'Nuit', 'Personnalisé']], ['odate', 'Date d’ouverture', 'date'], ['otime', 'Heure d’ouverture', 'time'], ['reg', 'Caisse', 's', rg.map(x => [x.id, x.name + (x.balance != null ? ' (' + fl(x.balance) + ')' : '')])], ['ci', 'Caisse initiale (' + CUR + ')', 'number'],
    ...cs.map((c, i) => ['i' + i, `${c.pn}, compteur ${c.counter_number} (${c.product}) : index initial`, 'number'])],
    { odate: _today, otime: _hhmm, ci: rg[0]?.balance, ...Object.fromEntries(cs.map((c, i) => ['i' + i, c.current_index])) },
    async d => {
      // Date / heure d’ouverture : permet d’enregistrer un quart en retard ; le serveur le replace chronologiquement.
      if (!d.odate) throw new Error('Indiquez la date d’ouverture du quart.');
      const openedMs = new Date(d.odate + 'T' + ((d.otime || '00:00').length === 5 ? (d.otime || '00:00') + ':00' : d.otime)).getTime();
      if (Number.isNaN(openedMs)) throw new Error('Date/heure d’ouverture invalide.');
      if (openedMs > Date.now() + 60000) throw new Error('La date/heure d’ouverture ne peut pas être dans le futur.');
      const chosen = rows().map(r => {
        const p1 = r.querySelector('.pt-pump')?.value || '';
        const p2 = r.querySelector('.pt-pump2')?.value || '';
        const pumps = [p1, p2].filter(Boolean);
        if (pumps.length === 2 && pumps[0] === pumps[1]) throw new Error('Les deux pompes d’un même employé doivent être différentes.');
        return { id: r.querySelector('.pt-emp').value, role: r.querySelector('.pt-role').value, pumps };
      }).filter(x => x.id);
      if (new Set(chosen.map(x => x.id)).size !== chosen.length) throw new Error('Un employé ne peut être ajouté qu’une seule fois.');
      const employee_roles = chosen.map(x => ({ employee_id: +x.id, role: ROLE_LABEL[x.role] || 'Participant' }));
      if (employee_roles.filter(x => x.role === 'Chef de quart').length > 1) throw new Error('Un seul chef de quart peut être désigné.');
      const pump_assignments = [];
      const usedPumps = new Set();
      for (const x of chosen) {
        for (const pid of x.pumps) {
          if (usedPumps.has(String(pid))) throw new Error('Une pompe ne peut être affectée qu’à un seul employé du quart.');
          usedPumps.add(String(pid));
          pump_assignments.push({ employee_id: +x.id, pump_id: +pid });
        }
      }
      const doOpen = async () => {
        try {
          await Po('/shifts/open', { kind: d.kind, cash_register_id: +d.reg, opening_cash: +d.ci, employee_ids: chosen.map(x => +x.id), employee_roles, pump_assignments, counters: cs.map((c, i) => ({ counter_id: c.id, index_start: +d['i' + i] })), shift_date: d.odate, opened_at: new Date(openedMs).toISOString() });
          closeM(); go('quart');
        } catch (e) { toast(errMsg(e)); }
      };
      if (d.odate < _today) ask('Ce quart sera enregistré à la date du ' + d.odate + ' (date antérieure) et replacé automatiquement dans l’ordre chronologique des quarts. Continuer ?', doOpen);
      else await doOpen();
    }, participants);
  // Textes d'aide sous les champs ambigus
  [['f_ci', 'Montant en caisse au démarrage du quart (compté avec le caissier précédent).'], ['f_reg', 'Caisse où seront enregistrées les espèces de ce quart.'], ['f_otime', 'Heure réelle : modifiez-la seulement pour un quart saisi après coup.']].forEach(([id, t]) => { const el = document.getElementById(id); if (el && el.closest('label') && !el.closest('label').querySelector('.oq-help')) el.closest('label').insertAdjacentHTML('beforeend', '<small class="oq-help" style="display:block;color:var(--m);font-size:11.5px;margin-top:3px;font-weight:400">' + t + '</small>'); });
  cs.forEach((c, i) => { const el = document.getElementById('f_i' + i); if (el && el.closest('label') && !el.closest('label').querySelector('.oq-help')) el.closest('label').insertAdjacentHTML('beforeend', '<small class="oq-help" style="display:block;color:var(--m);font-size:11.5px;margin-top:3px;font-weight:400">Repris du dernier index de clôture ; non modifiable.</small>'); });
  // Index initial : repris du dernier index connu, non modifiable (seul l'index final / nouveau est saisi)
  cs.forEach((c, i) => { const el = document.getElementById('f_i' + i); if (el && c.current_index != null) { el.readOnly = true; el.style.background = 'var(--bg,#f1f1f1)'; el.style.cursor = 'not-allowed'; el.title = 'Index initial : repris automatiquement, non modifiable'; } });
  // Modale élargie + champ date borné à aujourd’hui + aide de placement chronologique
  const box = document.querySelector('#m > div'); if (box) box.classList.add('oq-wide');
  const fd = document.getElementById('f_odate'); if (fd) { fd.max = _today; fd.required = true; }
  const grid = document.querySelector('#m > div .g');
  if (grid) grid.insertAdjacentHTML('afterend', '<p id="oq-place" class="muted" style="font-size:12px;margin:8px 0 0">Pour un quart oublié ou saisi en retard, choisissez sa date et son heure réelles : il sera replacé automatiquement entre les quarts voisins.</p>');
  // Présentation structurée : date/heure/quart sur une ligne, caisse sur une ligne, puis une ligne par pompe (ses compteurs côte à côte).
  if (grid) {
    grid.classList.add('oq-top');
    const hint = document.getElementById('oq-place');
    const wrap = document.createElement('div'); wrap.id = 'oq-pumps';
    const byPump = new Map();
    cs.forEach((c, i) => {
      const lab = grid.querySelector('label[data-fkey="i' + i + '"]'); if (!lab) return;
      if (lab.firstChild && lab.firstChild.nodeType === 3) lab.firstChild.nodeValue = 'Compteur ' + c.counter_number + ' (' + c.product + ') : index initial';
      if (!byPump.has(c.pn)) {
        const row = document.createElement('div'); row.className = 'oq-pump-row';
        const nm = document.createElement('div'); nm.className = 'oq-pump-name'; nm.textContent = c.pn;
        const cw = document.createElement('div'); cw.className = 'oq-pump-cs';
        row.append(nm, cw); wrap.append(row); byPump.set(c.pn, cw);
      }
      byPump.get(c.pn).append(lab);
    });
    if (hint) hint.after(wrap); else grid.after(wrap);
  }
  // Placement chronologique : à chaque changement de date/heure, on interroge le serveur
  // (quart précédent / suivant) et on préremplit les index initiaux avec la clôture du quart précédent.
  const defaults = Object.fromEntries(cs.map((c, i) => [i, c.current_index]));
  let placeSeq = 0;
  const refreshPlacement = async () => {
    const dv = document.getElementById('f_odate')?.value, tv = document.getElementById('f_otime')?.value || '00:00', hint = document.getElementById('oq-place');
    if (!dv || !hint) return;
    const ms = new Date(dv + 'T' + (tv.length === 5 ? tv + ':00' : tv)).getTime();
    if (Number.isNaN(ms)) return;
    const seq = ++placeSeq;
    try {
      const pl = await G('/shifts/placement?at=' + encodeURIComponent(new Date(ms).toISOString()));
      if (seq !== placeSeq || !document.getElementById('oq-place')) return;
      const fmt = x => x ? dt(x) : '—';
      const p = pl.previous, n = pl.next;
      if (!p && !n) { hint.textContent = 'Aucun autre quart enregistré : ce sera le premier.'; hint.style.color = ''; }
      else if (!n) { hint.textContent = 'Ce quart sera le plus récent, après le quart N° ' + p.number + (p.closed_at ? ' (clôturé le ' + fmt(p.closed_at) + ')' : '') + '.'; hint.style.color = ''; }
      else { hint.textContent = 'Ce quart sera inséré ' + (p ? 'après le quart N° ' + p.number + ' (clôturé le ' + fmt(p.closed_at) + ') et ' : '') + 'avant le quart N° ' + n.number + ' (ouvert le ' + fmt(n.opened_at) + '). Les index de compteurs du quart précédent sont repris ; la clôture devra se situer avant le ' + fmt(n.opened_at) + '.'; hint.style.color = 'var(--w, #b7791f)'; }
      if (pl.overlap) { hint.textContent = '⚠ ' + pl.overlap; hint.style.color = 'var(--r, #c0392b)'; }
      // Index initiaux : quart précédent si on s’insère dans l’historique, sinon index courants.
      cs.forEach((c, i) => {
        const inp = document.getElementById('f_i' + i); if (!inp) return;
        const prevIdx = pl.previous?.indexes?.[c.id];
        inp.value = (pl.inserted && prevIdx != null) ? prevIdx : defaults[i];
      });
    } catch (_) { /* l’indication est facultative : le serveur revalide à l’enregistrement */ }
  };
  ['f_odate', 'f_otime'].forEach(id => { const el = document.getElementById(id); if (el) el.addEventListener('change', refreshPlacement); });
  ptRefresh();
}
/** Raccourci « + Vente » / touche N : choix Produit ou Carburant. */
async function addS() {
  if (!can('sale.create')) return toast('Permission vente refusée', 'error');
  modal(`<h3>Nouvelle vente</h3>
    <p style="color:var(--m);font-size:13px">Choisissez le type de vente à enregistrer.</p>
    <div class="cards" style="grid-template-columns:1fr 1fr;gap:12px;margin:16px 0">
      <button type="button" class="card" style="cursor:pointer;text-align:center;padding:20px 12px" id="vs-prod">
        <div style="font-size:28px;margin-bottom:6px">🛒</div>
        <b>Produit</b>
        <div style="font-size:12px;color:var(--m);margin-top:4px">Boutique, lubrifiants, accessoires…</div>
      </button>
      <button type="button" class="card" style="cursor:pointer;text-align:center;padding:20px 12px" id="vs-fuel">
        <div style="font-size:28px;margin-bottom:6px">⛽</div>
        <b>Carburant</b>
        <div style="font-size:12px;color:var(--m);margin-top:4px">Index, litres ou montant</div>
      </button>
    </div>
    <div class="r"><button class="b2" onclick="closeM()">Annuler</button></div>`);
  document.getElementById('vs-prod').onclick = () => { closeM(); addProductSale(); };
  document.getElementById('vs-fuel').onclick = () => { closeM(); addFuel(); };
}
/** Vente produit hors carburant. */
async function addProductSale() {
  const [pr, cl, em, loy] = await Promise.all([G('/products'), G('/customers').catch(() => []), G('/employees').catch(() => []), G('/loyalty/settings').catch(() => null)]);
  const ps = pr.filter(p => p.category != 'CARBURANT' && p.active !== false && p.active !== 0);
  if (!ps.length) return toast('Aucun produit hors carburant disponible', 'error');
  form('Vente de produit', [
    ['p', 'Produit', 's', ps.map(p => [p.id, `${p.name} (${p.sell_price}) stock ${fl(p.stock)}`])],
    ['q', 'Quantité', 'number'],
    ['pay', 'Paiement', 's', pmOpts()],
    ['c', 'Client (si crédit)', 's', [['', 'Aucun'], ...cl.map(c => [c.id, c.name])]],
    ['e', 'Employé', 's', em.map(e => [e.id, e.first_name + ' ' + e.last_name])]
  ].concat(loy && loy.enabled && !loy.fuel_only ? [['yp', 'Fidélité · téléphone (facultatif)', 'text'], ['yl', 'Fidélité · plaque (facultatif)', 'text']] : []), { q: 1 }, async d => {
    const p = ps.find(x => x.id == d.p); if (!p) throw new Error('Aucun produit disponible');
    await Po('/sales', {
      items: [{ product_id: p.id, quantity: d.q }],
      payments: [{ method: d.pay, amount: fl(d.q * p.sell_price) }],
      customer_id: d.c ? +d.c : undefined,
      employee_id: d.e ? +d.e : undefined,
      loyalty: (d.yp || d.yl) ? { phone: d.yp || null, plate: d.yl || null } : undefined
    });
    closeM(); toast('Vente produit enregistrée', 'success'); go(cur === 'quart' ? 'quart' : 'ventes');
  });
}
window.addProductSale = addProductSale;
window.addS = addS;

/* ---------- Vente de carburant : deux modes de saisie, contrôles en temps réel ---------- */
let FM = 'index', FX = {};
async function addFuel() {
  const cu = await G('/shifts/current'); if (!cu) return toast('Ouvrez un quart pour saisir des ventes');
  const [cl, em, loy] = await Promise.all([G('/customers').catch(() => []), G('/employees').catch(() => []), G('/loyalty/settings').catch(() => null)]); FM = 'index';
  const loyHtml = loy && loy.enabled ? `<label>Fidélité · téléphone (facultatif)<input id="fyp" inputmode="tel" placeholder="Ex. 70 11 22 33"></label><label>Fidélité · plaque (facultatif)<input id="fyl" placeholder="Ex. AB-123-CD"></label>` : '';
  modal(`<h3>Vente de carburant</h3><div class="tabs" id="fm"><a data-m="index" class="on">Par index de compteur</a><a data-m="litres">En litres</a>${AP.fuel_amount_entry_allowed ? '<a data-m="montant">En montant</a>' : ''}</div>
  <div class="g"><label>Compteur<select id="fc">${cu.counters.map(c => `<option value="${c.counter_id}">${esc(c.pump)} · C${c.counter_number} · ${esc(c.product)}</option>`).join('')}</select></label>
  <label class="fi">Ancien index<input id="fo" type="number" step="any" readonly style="background:var(--bg,#f1f1f1);cursor:not-allowed" title="Index initial : repris automatiquement du dernier index connu, non modifiable"></label><label class="fi">Nouvel index<input id="fn" type="number" step="any"></label>
  <label class="fl" style="display:none">Quantité (litres)<input id="fq" type="number" step="any"></label><label class="fa" style="display:none">Montant (${CUR})<input id="fa" type="number" step="any"></label>
  <label>Paiement<select id="fp">${pmOpts().map(([c, l]) => `<option value="${c}">${esc(l)}</option>`).join('')}</select></label><label>Client (si crédit)<select id="fu"><option value="">Aucun</option>${cl.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>
  <label>Employé<select id="fe">${em.map(e => `<option value="${e.id}">${esc(e.first_name + ' ' + e.last_name)}</option>`).join('')}</select></label>${loyHtml}</div>
  <div class="card" id="fsum" style="margin-top:10px"></div><div class="r"><button class="b2" onclick="closeM()">Annuler</button><button id="fok">Enregistrer</button></div>`);
  document.querySelectorAll('#fm a').forEach(a => a.onclick = () => { FM = a.dataset.m; document.querySelectorAll('#fm a').forEach(x => x.classList.toggle('on', x == a)); document.querySelectorAll('.fi').forEach(x => x.style.display = FM == 'index' ? '' : 'none'); document.querySelectorAll('.fl').forEach(x => x.style.display = FM == 'litres' ? '' : 'none'); document.querySelectorAll('.fa').forEach(x => x.style.display = FM == 'montant' ? '' : 'none'); calcF(); });
  ['fo', 'fn', 'fq', 'fa'].forEach(i => $('#' + i).oninput = calcF); $('#fc').onchange = loadF; $('#fok').onclick = () => sendF(false);
  await loadF();
}
async function loadF() { try { FX = await G('/sales/fuel/expected?counter_id=' + $('#fc').value); $('#fo').value = FX.expected_old_index; } catch (e) { FX = {}; toast(errMsg(e)); } calcF(); }
function calcF() {
  const n = id => parseFloat($('#' + id).value), p = FX.price || 0; let l = 0, a = 0, msg = [];
  if (FM == 'index') { l = n('fn') - n('fo'); if (!(l > 0)) msg.push("Le nouvel index doit être supérieur à l'ancien"); if (Math.abs(n('fo') - FX.expected_old_index) > .0005) msg.push(`L'ancien index diffère du dernier index connu (${FX.expected_old_index})`); l = fl(l * 1000) / 1000; a = fl(l * p); }
  else if (FM == 'litres') { l = n('fq'); a = fl(l * p); if (!(l > 0)) msg.push('Saisissez une quantité'); }
  else { a = n('fa'); l = Math.round(a / p * 1000) / 1000; if (!(a > 0)) msg.push('Saisissez un montant'); else if (Math.abs(fl(l * p) - a) > .25) msg.push(`Arrondi : ${l} L × ${p} = ${fl(l * p)} au lieu de ${a}`); }
  $('#fsum').innerHTML = `<b>${isNaN(l) ? '-' : fl(l)} L</b> à ${f(p)}/L = <b>${isNaN(a) ? '-' : f(a)}</b> · ${esc(FX.product || '')}` + msg.map(m => `<div class="warn">${esc(m)}</div>`).join('');
}
// Les données saisies sont conservées dans `saved` : la boîte de confirmation remplace le formulaire à l'écran
async function sendF(confirm, saved) {
  let b = saved;
  if (!b) {
    const n = id => parseFloat($('#' + id).value); b = { mode: FM, counter_id: +$('#fc').value, employee_id: +$('#fe').value || undefined, customer_id: $('#fu').value ? +$('#fu').value : undefined };
    if (FM == 'index') { b.index_old = n('fo'); b.index_new = n('fn'); } else if (FM == 'litres') b.liters = n('fq'); else b.amount = n('fa');
    const amount = FM == 'montant' ? n('fa') : FM == 'litres' ? fl(n('fq') * FX.price) : fl((n('fn') - n('fo')) * FX.price); b.payments = [{ method: $('#fp').value, amount }];
    const yp = $('#fyp'), yl = $('#fyl'); if (yp && yl && (yp.value.trim() || yl.value.trim())) b.loyalty = { phone: yp.value.trim() || null, plate: yl.value.trim() || null };
  }
  b = { ...b, confirm };
  try { const r = await Po('/sales/fuel', b); closeM(); toast(`Vente enregistrée : ${r.liters} L, ${f(r.amount)}` + (r.loyalty && r.loyalty.points_earned ? ` · +${r.loyalty.points_earned} point(s) fidélité` : '')); go(cur === 'quart' ? 'quart' : 'ventes'); }
  catch (e) { if (e.message == 'Confirmation requise') ask('<b>Incohérences détectées :</b><br>' + (e.details || []).map(esc).join('<br>') + '<br><br>Enregistrer quand même ?', () => sendF(true, b)); else toast(errMsg(e)); }
}

/* ---------- Employés : liste et fiche individuelle ---------- */
let ETAB = 'id', EGROUP = 'identite', EPER = { from: monthFirst(), to: dayNow() }, EMON = monthNow(), EMP = null;

/* Groupes d'onglets imbriqués pour réduire le nombre d'onglets visibles */
const EGROUPS = {
  identite: { label: 'Identité', tabs: [['id', 'Identité'], ['comp', 'Comportement'], ['acces', 'Accès & rôle']] },
  activite: { label: 'Activité', tabs: [['actions', 'Historique des actions'], ['quarts', 'Quarts'], ['perf', 'Performances'], ['ecarts', 'Écarts'], ['creances', 'Dettes clients']] },
  finances: { label: 'Finances RH', tabs: [['dettes', 'Dettes & avances'], ['paie', 'Paie & bulletins'], ['fin', 'Situation financière']] }
};
// Onglets horizontaux de la fiche employé (même présentation que la fiche produit)
const EFLAT = [['id', '📊', "Vue d'ensemble"], ['comp', '🧭', 'Comportement'], ['acces', '🔐', 'Accès & rôle'], ['actions', '📜', 'Historique des actions'], ['quarts', '🕐', 'Quarts'], ['perf', '📈', 'Performances'], ['ecarts', '⚖', 'Écarts'], ['creances', '🤝', 'Dettes clients'], ['dettes', '🧾', 'Dettes & avances'], ['paie', '💵', 'Paie & bulletins'], ['fin', '🏦', 'Situation financière']];
function groupOf(tab) {
  for (const [g, def] of Object.entries(EGROUPS)) if (def.tabs.some(([k]) => k === tab)) return g;
  return 'identite';
}
const setTab = t => { ETAB = t; EGROUP = groupOf(t); go('empf', arg); };
const setGroup = g => {
  EGROUP = g;
  const first = EGROUPS[g].tabs[0][0];
  // Si l'onglet actuel n'appartient pas au nouveau groupe, basculer sur le premier sous-onglet
  if (!EGROUPS[g].tabs.some(([k]) => k === ETAB)) ETAB = first;
  go('empf', arg);
};
const setPer = () => { EPER = { from: $('#pf').value, to: $('#pt').value }; go('empf', arg); };
const perBar = () => `<div class="bar"><label style="flex-direction:row;align-items:center;gap:6px">Du <input type="date" id="pf" value="${EPER.from}"></label><label style="flex-direction:row;align-items:center;gap:6px">au <input type="date" id="pt" value="${EPER.to}"></label><button class="b2" onclick="setPer()">Appliquer</button></div>`;
const monBar = () => `<div class="bar"><label style="flex-direction:row;align-items:center;gap:6px">Mois <input type="month" id="mm" value="${EMON}" onchange="EMON=this.value;go('empf',arg)"></label></div>`;
async function vEmpList() {
  const ls = await G('/employees' + archQuery('employees')), hr = can('hr.manage') || can('hr.payroll'), inactiveView = ARCH.employees;
  const accessLabel = e => {
    if (!e.user_id) return '<span class="tag x">Sans compte</span>';
    if (e.user_active === false) return `<span class="tag x">Accès suspendu</span><br><small style="color:var(--m)">${esc(e.user_login || '')}</small>`;
    return `<span class="tag ok">Compte actif</span><br><small style="color:var(--m)">${esc(e.user_login || '')}</small>`;
  };
  return `<div class="bar"><input class="q" placeholder="Rechercher" oninput="flt(this)">${can('settings.edit') && !inactiveView ? `<button onclick="addEmp()">Ajouter un employé</button>` : ''}${can('user.manage') && !inactiveView ? `<button class="b2" onclick="typeof addU==='function'&&addU()">Octroyer un accès compte</button>` : ''}${archToggleBtn('employees')}${can('settings.edit') || can('hr.view') || can('hr.manage') ? `<button class="b2" onclick="empPdf()">📄 Export PDF</button>` : ''}</div>`
    + archBanner('employees', ls.length)
    + `<p style="font-size:12px;color:var(--m);margin:0 0 8px">1) Créez l'employé · 2) Octroyez un accès compte si besoin. Un employé sans compte peut travailler (quarts, ventes). Seul le statut <b>inactif</b> suspend tout.</p>`
    + T(['', 'Matricule', 'Nom', 'Fonction', 'Statut RH', 'Accès compte', ...(hr ? ['Salaire de base'] : []), ''],
      ls.map(e => [
        av('employees', e.id, e.photo_path, e.first_name + ' ' + e.last_name),
        esc(e.matricule),
        `<a href="#" style="font-weight:600;color:var(--p)" onclick="event.preventDefault();event.stopPropagation();ETAB='id';EGROUP='identite';go('empf',${e.id})">${esc(e.first_name + ' ' + e.last_name)}</a>`,
        esc(e.position),
        `<span class="tag ${e.status == 'actif' ? '' : 'x'}">${e.status}</span>`,
        accessLabel(e),
        ...(hr ? [f(e.base_salary)] : []),
        archRowBtn('employees', e.id, inactiveView, e.first_name + ' ' + e.last_name)
      ]),
      i => `ETAB='id';EGROUP='identite';go('empf',${ls[i].id})`);
}
/** Export PDF de la liste des employés affichée (liste active ou inactive, filtre « Rechercher » respecté). */
window.empPdf = async function () {
  try {
    const hr = can('hr.manage') || can('hr.payroll'), inactiveView = ARCH.employees;
    const q = ((document.querySelector('#pg input.q') || {}).value || '').trim().toLowerCase();
    const all = await G('/employees' + archQuery('employees'));
    const ls = q ? all.filter(e => [e.matricule, e.first_name, e.last_name, e.position, e.status].join(' ').toLowerCase().includes(q)) : all;
    if (!ls.length) return toast('Aucun employé à exporter.', 'info');
    const acc = e => !e.user_id ? 'Sans compte' : (e.user_active === false ? 'Accès suspendu' : 'Compte actif') + (e.user_login ? ' (' + e.user_login + ')' : '');
    const head = ['Matricule', 'Nom', 'Fonction', 'Statut RH', 'Accès compte'].concat(hr ? ['Salaire de base'] : []);
    const rows = ls.map(e => [String(e.matricule ?? ''), (e.first_name || '') + ' ' + (e.last_name || ''), e.position || '', e.status || '', acc(e)].concat(hr ? [Math.round(Number(e.base_salary) || 0)] : []));
    const notes = [ls.length + ' employé(s)' + (q ? ' - filtre « ' + q + ' »' : '') + '.'];
    toast('Génération du PDF…', 'info');
    await brandedPdf({ title: inactiveView ? 'Employés inactifs' : 'Liste des employés', subtitle: new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }),
      sections: [{ type: 'table', head, rows, notes }], landscape: head.length > 5 ? true : undefined, filename: 'employes', signatures: [{ label: 'Responsable RH' }, { label: 'Direction' }] });
  } catch (e) { if (!e || !e.stale) toast((e && e.message) || 'Export PDF impossible', 'error'); }
};
async function vEmpf() {
  const id = arg;
  if (!id) return `<p class="warn">Aucun employé sélectionné.</p><button class="b2" onclick="go('emp')">Retour à la liste</button>`;
  let d = null, e = null, hrOk = true;
  try {
    d = await G('/hr/employees/' + id);
    e = EMP = d.employee;
    // Enrichir avec login / user_active depuis le catalogue
    try {
      const ls = await G('/employees?status=all').catch(() => []);
      const cat = (ls || []).find(x => x.id == id);
      if (cat) { e.user_login = cat.user_login; e.user_active = cat.user_active; e.user_id = e.user_id || cat.user_id; }
    } catch (_) {}
  } catch (err) {
    // Module RH indisponible / non licencié : profil de base depuis le catalogue
    hrOk = false;
    const ls = await G('/employees?status=all').catch(() => []);
    e = EMP = (ls || []).find(x => x.id == id) || null;
    if (!e) {
      return `<p class="warn">Employé introuvable ou accès refusé.</p>
        <button class="b2" onclick="go('emp')">Retour à la liste</button>`;
    }
    d = { employee: e, history: [], debts: { initial: 0, repaid: 0, balance: 0 }, advances_outstanding: 0, _basic: true };
  }
  // Profil de base (sans module RH) : identité + ventes + notes
  if (!hrOk || d._basic) {
    let sales = [];
    try {
      const all = await G('/sales').catch(() => []);
      sales = (all || []).filter(s => s.employee_id == id || s.employee_id == e.id).slice(0, 40);
    } catch (_) {}
    const creditSales = sales.filter(s => /credit|crédit/i.test(String(s.payment_method || s.method || s.kind || '')));
    return `<div class="card split">
        <div>${av('employees', e.id, e.photo_path, e.first_name + ' ' + e.last_name, true)}</div>
        <div class="grow">
          <h2 style="margin:0">${esc(e.first_name + ' ' + e.last_name)}</h2>
          <div style="color:var(--m)">${esc(e.position)} · Matricule ${esc(e.matricule)}</div>
          <span class="tag ${e.status == 'actif' ? '' : 'x'}">${e.status || '—'}</span>
        </div>
        <div><button class="b2" onclick="go('emp')">Liste</button></div>
      </div>
      <div class="cards">
        ${card('Téléphone', esc(e.phone || '—'))}
        ${card('Email', esc(e.email || '—'))}
        ${card('Adresse', esc(e.address || '—'))}
        ${card("Date d'embauche", esc(e.hired_on || '—'))}
      </div>
      <div class="card" style="text-align:left">
        <h3 style="margin-top:0">Identité</h3>
        ${kvh([
          ['Nom complet', esc((e.first_name || '') + ' ' + (e.last_name || ''))],
          ['Matricule', esc(e.matricule)],
          ['Fonction', esc(e.position)],
          ['Statut', e.status],
          ['Téléphone', esc(e.phone)],
          ['Email', esc(e.email)],
          ['Adresse / quartier', esc(e.address)],
          ['Contrat', esc(e.contract_type || '—')],
          ["Date d'embauche", esc(e.hired_on || '—')],
        ])}
        ${e.notes ? `<p style="margin-top:12px"><b>Notes</b><br>${esc(e.notes)}</p>` : '<p style="color:var(--m);font-size:13px">Espace notes : disponible via la fiche RH si le module est activé.</p>'}
      </div>
      <h3>Historique des ventes (récentes)</h3>
      ${sales.length
        ? T(['N°', 'Facture', 'Date', 'Type', 'Total', 'Statut'], sales.map(s => [s.id, esc(s.invoice_no), dt(s.sold_at || s.created_at), esc(s.kind), f(s.total), esc(s.status)]))
        : '<p style="color:var(--m)">Aucune vente associée ou module ventes non accessible.</p>'}
      <h3>Ventes à crédit (dettes clients liées)</h3>
      ${creditSales.length
        ? T(['N°', 'Date', 'Total', 'Statut'], creditSales.map(s => [s.id, dt(s.sold_at || s.created_at), f(s.total), esc(s.status)]))
        : '<p style="color:var(--m)">Aucune vente à crédit identifiée sur cet employé.</p>'}
      ${can('user.manage') && e.user_id && e.user_active !== false && e.status === 'actif' ? `<div class="bar"><button class="bd" onclick="empResetPassword(${e.id})">Réinitialiser le mot de passe</button></div>` : ''}
      <p class="warn" style="margin-top:12px">Profil simplifié : le module RH n'est pas disponible pour ce compte (contrat / licence). Activez le module RH pour dettes RH, paie, écarts, diplômes et alertes avancées.</p>
      <div class="r"><button class="b2" onclick="go('emp')">Retour</button></div>`;
  }
  // S'assurer que le groupe correspond à l'onglet courant
  EGROUP = groupOf(ETAB);
  let body = '';
  try { body = await ETABS[ETAB](e, d); } catch (err) {
    body = `<p class="warn">Onglet indisponible : ${esc(err.message || String(err))}</p>`;
  }
  const flatTabs = EFLAT.map(([k, ico, l]) => `<button type="button" role="tab" aria-selected="${k === ETAB}" class="b2 ${k === ETAB ? 'on' : ''}" onclick="setTab('${k}')"><span class="pp-ti" aria-hidden="true">${ico}</span><span>${l}</span></button>`).join('');
  const accessTag = !e.user_id ? '<span class="tag x">Sans compte</span>' : (e.user_active === false ? '<span class="tag x">Accès suspendu</span>' : '<span class="tag ok">Compte actif</span>');
  return `<div class="card split"><div>${av('employees', e.id, e.photo_path, e.first_name + ' ' + e.last_name, true)}</div><div class="grow"><h2 style="margin:0">${esc(e.first_name + ' ' + e.last_name)}</h2><div style="color:var(--m)">${esc(e.position)} · Matricule ${esc(e.matricule)}${e.user_login ? ' · Login ' + esc(e.user_login) : ''}</div><span class="tag ${e.status == 'actif' ? '' : 'x'}">${e.status}</span> ${accessTag}</div><div style="display:flex;flex-wrap:wrap;gap:6px">${can('settings.edit') || can('hr.view') ? `<button class="b2" onclick="go('emp')">Liste</button>` : ''} ${can('hr.manage') ? `<button onclick="editEmp()">Modifier la fiche</button>` : ''} ${typeof empAccessButtons === 'function' ? empAccessButtons(e) : ''} ${can('user.manage') && e.user_id && e.user_active !== false && e.status === 'actif' ? `<button class="bd" onclick="empResetPassword(${e.id})">Réinitialiser le mot de passe</button>` : ''}</div></div>
  <div class="pp-tabs emp-tabs" role="tablist" aria-label="Sections de la fiche employé">${flatTabs}</div>
  <div class="emp-body">${body}</div>`;
}
function editEmp() {
  const e = EMP, F = [['matricule', 'Matricule'], ['last_name', 'Nom'], ['first_name', 'Prénom'], ['phone', 'Téléphone'], ['position', 'Fonction', 's', ['administrateur', 'gérant', 'caissier', 'pompiste', 'superviseur', 'magasinier', 'comptable']], ['status', 'Statut RH (inactif = tout suspendu)', 's', ['actif', 'inactif']], ['address', 'Adresse'], ['email', 'Email'], ['base_salary', 'Salaire de base mensuel', 'number'], ['contract_type', 'Type de contrat'], ['hired_on', "Date d'embauche", 'date'], ['contract_start', 'Début du contrat', 'date'], ['contract_end', 'Fin du contrat', 'date']];
  form('Modifier la fiche', F, e, async d => { const ch = {}; for (const [k] of F) { const v = d[k] === '' ? null : d[k]; if (String(v ?? '') !== String(e[k] ?? '')) ch[k] = v; } if (!Object.keys(ch).length) return closeM(); await api('PATCH', '/hr/employees/' + e.id, ch); closeM(); toast('Fiche mise à jour (modification historisée)'); go('empf', e.id); });
}
// Rôle individuel : un employé peut avoir des droits propres, séparés des autres employés du même poste
window.accEdit = async id => {
  try {
    const a = await G(`/hr/employees/${id}/access`), have = new Set((a.permissions || []).map(p => p.code));
    modal(`<h3 style="margin-top:0">Rôle individuel — ${esc(a.employee.name)}</h3><p class="muted" style="font-size:12px">Ces droits ne concernent que cet employé. Les autres employés du même poste ne sont pas modifiés. Vous ne pouvez accorder que les droits que vous possédez vous-même.</p>`
      + `<div style="max-height:46vh;overflow:auto">${(a.catalogue || []).map(p => `<label style="flex-direction:row;align-items:center;gap:8px;padding:3px 0"><input type="checkbox" class="acc-p" value="${esc(p.code)}" ${have.has(p.code) ? 'checked' : ''}> ${esc(p.label)} <small style="color:var(--m)">${esc(p.code)}</small></label>`).join('')}</div>`
      + `<div class="r" style="margin-top:12px"><button class="b2" onclick="closeM()">Annuler</button><button onclick="accSave(${Number(id)})">Enregistrer</button></div>`);
  } catch (e) { toast(errMsg(e), 'error'); }
};
window.accSave = async id => {
  const permissions = [...document.querySelectorAll('.acc-p:checked')].map(x => x.value);
  try { await api('PUT', `/hr/employees/${id}/personal-role`, { permissions }); closeM(); toast('Rôle individuel enregistré', 'success'); go('empf', arg); } catch (e) { toast(errMsg(e), 'error'); }
};
window.accRevert = async id => {
  try {
    const roles = await G('/admin/roles/assignable');
    form('Revenir à un rôle commun', [['role', 'Rôle', 's', roles.map(r => [r.code, r.label])]], {}, async d => { await Po(`/hr/employees/${id}/personal-role/revert`, { role: d.role }); closeM(); toast('Rôle commun rétabli', 'success'); go('empf', arg); });
  } catch (e) { toast(errMsg(e), 'error'); }
};
// Historique des actions au nom de l'employé : transparence, rejet possible (l'action n'est jamais supprimée)
const ACT_LABEL = { vente: 'Vente', dette_client: 'Dette client', ecart: 'Écart', anomalie: 'Anomalie', decision_ecart: 'Décision', dette_employe: 'Dette employé', role: 'Accès', autre: 'Autre' };
window.actReject = id => form('Rejeter cette action', [['reason', 'Pourquoi la rejetez-vous ?']], {}, async d => {
  try { await Po(`/hr/actions/${id}/reject`, { reason: d.reason }); closeM(); toast('Rejet enregistré : l’action reste dans l’historique avec votre motif', 'success'); go('empf', arg); } catch (e) { toast(errMsg(e), 'error'); }
});
window.actReview = id => form('Répondre au rejet', [['note', 'Votre réponse à l’employé']], {}, async d => {
  try { await Po(`/hr/actions/${id}/review`, { note: d.note }); closeM(); toast('Réponse enregistrée', 'success'); go('empf', arg); } catch (e) { toast(errMsg(e), 'error'); }
});
const ETABS = {
  async actions(e) {
    const h = await G(`/hr/employees/${e.id}/actions`);
    if (!h.actions.length) return `<div class="card"><h3 style="margin-top:0">Historique des actions</h3><p style="color:var(--m)">Aucune action enregistrée à ce nom pour le moment.</p></div>`;
    return `<div class="card"><h3 style="margin-top:0">Historique des actions à ce nom</h3><p class="muted" style="font-size:12px">${h.can_reject ? 'Vous pouvez rejeter une action faite par quelqu’un d’autre en votre nom. Le rejet ne supprime rien : il est mentionné ici et le gérant est prévenu.' : 'Chaque action faite au nom de cet employé est listée ici. L’employé peut la rejeter ; un rejet ne supprime rien.'}</p></div>`
      + T(['Date', 'Type', 'Action', 'Montant', 'Par', 'État', ''], h.actions.map(a => [dt(a.created_at), esc(ACT_LABEL[a.kind] || a.kind), esc(a.description), a.amount == null ? '' : f(a.amount), a.self_made ? 'Vous-même' : esc(a.performed_by_name || ''),
        a.status === 'rejete' ? `<span class="tag" style="background:var(--r);color:#fff">Rejetée</span><div style="font-size:12px">Motif : ${esc(a.rejected_reason || '')}${a.review_note ? `<br><b>Réponse du gérant :</b> ${esc(a.review_note)}` : ''}</div>` : '<span class="tag">Active</span>',
        (h.can_reject && a.status !== 'rejete' && !a.self_made ? `<button class="b2" onclick="actReject(${a.id})">Rejeter</button>` : '') + (h.can_review && a.status === 'rejete' && !a.review_note ? `<button class="b2" onclick="actReview(${a.id})">Répondre</button>` : '')]));
  },
  async creances(e) {
    const d = await G(`/hr/employees/${e.id}/customer-debts`);
    if (!d.items.length) return `<div class="card"><h3 style="margin-top:0">Dettes clients</h3><p style="color:var(--m)">Aucune dette client enregistrée à ce nom.</p></div>`;
    const open = d.items.filter(x => x.status === 'ouverte' || x.status === 'partielle').reduce((a, x) => a + x.remaining, 0);
    return `<div class="card"><h3 style="margin-top:0">Dettes clients enregistrées à ce nom</h3>${kvh([['Reste à encaisser (ventes à crédit ouvertes)', f(open)]])}<p class="muted" style="font-size:12px">${esc(d.note)}</p></div>`
      + T(['Vente', 'Date', 'Client', 'Montant', 'Réglé (lié à la vente)', 'Reste', 'Statut'], d.items.map(x => [x.sale_id, dt(x.sold_at), esc(x.customer), f(x.amount), f(x.paid_linked), f(x.remaining), esc(x.status)]));
  },
  async acces(e) {
    const a = await G(`/hr/employees/${e.id}/access`);
    if (!a.linked) return `<div class="card"><h3 style="margin-top:0">Accès & rôle</h3><p>Aucun compte utilisateur n'est lié à cet employé : il ne peut pas se connecter. Créez ou liez son compte dans Paramètres > Utilisateurs.</p></div>`;
    const chips = (a.permissions || []).map(p => `<span class="tag" title="${esc(p.code)}">${esc(p.label)}</span>`).join(' ') || '-';
    return `<div class="card"><h3 style="margin-top:0">Accès & rôle</h3>${kvh([['Compte', esc(a.account.login)], ['Fonction (poste)', esc(a.employee.position)], ['Rôle', esc(a.role.label) + (a.role.personal ? ' <span class="tag">rôle individuel</span>' : '')], ['Dépenses de l’entreprise', a.expense_allowed ? 'Autorisées' : 'Non autorisées (réservées à l’administrateur local et au gérant)']])}</div>`
      + (a.can_edit ? `<div class="bar"><button onclick="accEdit(${e.id})">${a.role.personal ? 'Ajuster le rôle individuel' : 'Donner un rôle individuel'}</button>${a.role.personal ? `<button class="b2" onclick="accRevert(${e.id})">Revenir à un rôle commun</button>` : ''}</div>` : '')
      + `<h3>Droits actuels</h3><div class="card">${chips}</div>`;
  },
  async id(e, d) {
    return `<div class="card"><h3 style="margin-top:0">Informations administratives</h3>${kvh([['Téléphone', esc(e.phone)], ['Email', esc(e.email)], ['Adresse', esc(e.address)], ["Date d'embauche", esc(e.hired_on)], ['Contrat', esc([e.contract_type, e.contract_start, e.contract_end ? '→ ' + e.contract_end : ''].filter(Boolean).join(' '))], ...(e.base_salary !== undefined ? [['Salaire de base mensuel', f(e.base_salary)]] : [])])}</div>
      <h3>Historique des modifications administratives</h3>` + T(['Date', 'Champ', 'Ancienne valeur', 'Nouvelle valeur', 'Par'], d.history.map(h => [dt(h.changed_at), esc(h.field), esc(h.old_value ?? ''), esc(h.new_value ?? ''), esc(h.login)]));
  },
  async quarts(e) {
    const ls = await G(`/hr/employees/${e.id}/shifts?from=${EPER.from}&to=${EPER.to}`); window.ESH = ls;
    return perBar() + T(['Quart', 'Type', 'Ouverture', 'Fermeture', 'Responsable', 'Pompe', "Chiffre d'affaires", 'Opérations', 'État'], ls.map(s => [s.number, esc(s.kind), dt(s.opened_at), dt(s.closed_at), esc(s.manager), esc(s.pump || ''), f(s.revenue), s.operations, `<span class="tag ${s.state == 'clôturé' ? '' : 'x'}">${s.state}</span>`]), i => `empOps(${ls[i].id},${ls[i].number},'${ls[i].status}')`) + `<p style="color:var(--m)">Cliquez sur un quart pour voir le détail des opérations enregistrées.</p>`;
  },
  async perf(e) {
    const p = await G(`/hr/employees/${e.id}/performance?from=${EPER.from}&to=${EPER.to}`);
    const chartId = `empPerfChart${e.id}_${Date.now()}`;
    const products = Array.isArray(p.by_product) ? p.by_product : [];
    const chart = `<div class="card" style="margin:12px 0"><h3 style="margin-top:0">Diagramme des ventes par produit</h3>${products.length ? `<div style="height:260px;position:relative"><canvas id="${chartId}" role="img" aria-label="Chiffre d'affaires attribué par produit"></canvas></div>` : '<p style="color:var(--m)">Aucune donnée produit pour cette période.</p>'}</div>`;
    if (products.length) chartTask(() => {
      const canvas = document.getElementById(chartId);
      if (!canvas) return;
      new Chart(canvas, {
        type: 'bar',
        data: { labels: products.map(x => String(x.product || 'Sans nom')), datasets: [{ label: 'Chiffre d’affaires', data: products.map(x => Number(x.amount || 0)) }] },
        options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => new Intl.NumberFormat('fr-FR').format(Number(ctx.raw || 0)) + ' FCFA' } } }, scales: { x: { beginAtZero: true, ticks: { callback: v => new Intl.NumberFormat('fr-FR', { notation: 'compact' }).format(v) } } } }
      });
    }, 80);
    return perBar() + `<div class="cards">${card("Chiffre d'affaires attribué", f(p.revenue))}${card('Quarts travaillés', p.shifts)}${card('Moyenne par quart', f(p.avg_per_shift))}${card('Litres de carburant', fmtN(p.liters) + ' L')}${card('Opérations', p.operations)}${card('Période précédente', f(p.previous.revenue), p.variation_pct == null ? 'Comparaison impossible' : (p.variation_pct > 0 ? '+' : '') + p.variation_pct + ' %')}</div>` + chart +
    `<div class="cards" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr))">${hb('Par produit', products.map(x => [x.product, x.amount, fmtN(x.quantity) + ' · ' + f(x.amount)]))}${hb('Carburant par pompe', p.by_pump.map(x => [x.pump, x.amount, fmtN(x.quantity) + ' L · ' + f(x.amount)]))}</div><div class="warn">${esc(p.note)}</div>`;
  },
  async ecarts(e) {
    const [ls, anoms] = await Promise.all([G(`/hr/employees/${e.id}/gaps`), G(`/hr/employees/${e.id}/anomalies`).catch(() => [])]); window.EGP = ls;
    const anomHtml = anoms.length ? `<h3>Anomalies à son nom</h3>` + T(['Quart', 'Type', 'Description', 'Montant', 'Écart lié'], anoms.map(a => [a.shift_number, esc(a.kind), esc(a.description), a.amount == null ? '' : fmtN(a.amount), a.gap_id ? '#' + a.gap_id : ''])) : '';
    return T(['Quart', 'Type', 'Écart', 'Statut', 'Justification', 'Décision du gérant', 'Dette', ''], ls.map(g => [g.shift_number, g.kind + (g.product ? ' · ' + esc(g.product) : ''), fmtN(g.amount), `<span class="tag ${g.status == 'cloture' || g.status == 'regularise' ? '' : 'x'}">${g.status}</span>`, esc(g.employee_justification || ''), esc(g.manager_decision || ''), g.debt_id ? '#' + g.debt_id : '',
      `<button class="b2" onclick="gapHist(${g.id})">Historique</button>` + (g.status != 'cloture' ? ` <button class="b2" onclick="gapJust(${g.id})">Justifier</button>` : '') + ((can('hr.gaps') || can('hr.payroll')) && g.status != 'cloture' ? ` <button class="b2" onclick="gapDecide(${g.id},'${g.status}')">Décider</button>` : '') + ((can('hr.gaps') || can('hr.payroll')) && g.status == 'accepte' && !g.debt_id ? ` <button onclick="gapDebt(${g.id},${g.kind === 'stock' ? 'null' : Math.abs(g.amount)})">Créer la dette</button>` : '')])) + `<div class="warn">Un écart n'entraîne jamais de retenue automatique : la dette et la retenue sur salaire résultent de décisions enregistrées.</div>` + anomHtml;
  },
  async dettes(e) {
    const [ds, av2] = await Promise.all([G(`/hr/employees/${e.id}/debts`), G(`/hr/employees/${e.id}/advances`)]); window.EDB = ds;
    const ini = ds.filter(d => d.status != 'annule').reduce((a, d) => a + d.amount, 0), paid = ds.filter(d => d.status != 'annule').reduce((a, d) => a + d.paid, 0);
    return `<div class="cards">${card('Dettes initiales', f(ini))}${card('Remboursé', f(paid))}${card('Solde des dettes', f(ini - paid))}${card('Avances à déduire', f(av2.reduce((a, x) => a + (x.status == 'en_cours' ? x.remaining : 0), 0)))}</div>
    <div class="bar">${can('hr.debts') ? `<button onclick="newDebt()">Nouvelle dette</button>` : ''}${can('hr.payroll') ? `<button class="b2" onclick="newAdv()">Nouvelle avance sur salaire</button>` : ''}</div><h3>Dettes</h3>` +
    T(['Date', 'Motif', 'Initial', 'Remboursé', 'Solde', 'Statut', 'Règlements', ''], ds.map(d => [esc(d.debt_date), esc(d.reason) + (d.has_attachment ? ` <a onclick="dlFile('/hr/debts/${d.id}/attachment','piece-${d.id}')" style="cursor:pointer">📎</a>` : ''), f(d.amount), f(d.paid), f(d.balance), `<span class="tag ${d.status == 'solde' ? '' : 'x'}">${d.status}</span>`,
      d.payments.map(p => `<a style="cursor:pointer" onclick="dlFile('/hr/debt-payments/${p.id}/receipt.pdf',${jsArg(p.receipt_no)})">${esc(p.receipt_no)}</a> ${f(p.amount)} (${esc(p.method)})`).join('<br>') || '-',
      can('hr.debts') ? (d.status == 'en_cours' ? `<button onclick="payDebt(${d.id},${d.balance})">Rembourser</button> ` : '') + (['en_cours', 'conteste'].includes(d.status) ? `<button class="b2" onclick="editDebt(${d.id})">Modifier</button> ` : '') + (d.paid == 0 && d.status != 'annule' ? `<button class="bd" onclick="cancelDebt(${d.id})">Annuler</button>` : '') : ''])) +
    '<h3>Avances sur salaire</h3>' + T(['Date', 'Mois', 'Montant', 'Déduit', 'Reste', 'Mode', 'Référence', 'Statut'], av2.map(a => [esc(a.advance_date), esc(a.pay_month.slice(0, 7)), f(a.amount), f(a.deducted), f(a.remaining), esc(a.method), esc(a.reference || a.reason || ''), `<span class="tag ${a.status == 'solde' ? '' : 'x'}">${a.status}</span>`]));
  },
  async paie(e) {
    const [adj, sl] = await Promise.all([G(`/hr/adjustments?employee_id=${e.id}&month=${EMON}`).catch(() => []), G(`/hr/payroll?employee_id=${e.id}`)]), P = can('hr.payroll');
    return monBar() + (P ? `<div class="bar"><button onclick="newAdj()">Ajouter prime / indemnité / retenue</button><button onclick="prepPay()">Préparer la paie du mois</button><button class="b2" onclick="dryRunOne()">Simulation (dry-run)</button></div>` : '') + '<h3>Éléments de paie du mois</h3>' +
      T(['Type', 'Libellé', 'Montant', ''], adj.map(a => [a.kind, esc(a.label), f(a.amount), P ? `<button class="bd" onclick="delAdj(${a.id})">Supprimer</button>` : ''])) + '<h3>Bulletins de paie</h3>' +
      T(['N°', 'Mois', 'Brut', 'Retenues', 'Net à payer', 'État', ''], sl.map(s => [esc(s.number), esc(s.month.slice(0, 7)), f(s.gross), f(s.total_deductions), f(s.net_pay), `<span class="tag ${s.status == 'paye' ? '' : 'x'}">${s.status}</span>`,
        `<button class="b2" onclick="dlFile('/hr/payroll/${s.id}/pdf',${jsArg(s.number)})">PDF</button> <button class="b2" onclick="slipDetail(${s.id})">Détail</button>` + (P && s.status == 'brouillon' ? ` <button onclick="valSlip(${s.id})">Valider</button> <button class="bd" onclick="delSlip(${s.id})">Supprimer</button>` : '') + (P && s.status == 'valide' ? ` <button onclick="paySlip(${s.id},${s.net_pay})">Payer</button>` : '') + (P && ['valide', 'paye'].includes(s.status) && !s.rectifies_id ? ` <button class="b2" onclick="rectSlip(${s.id})">Rectifier</button>` : '')]));
  },
  async fin(e) {
    const m = await G(`/hr/employees/${e.id}/finance?month=${EMON}`), r = m.remuneration, pl = r.payslip;
    return monBar() + `<div class="bar"><button onclick="dlFile('/hr/employees/${e.id}/finance.pdf?month=${EMON}',${jsArg(`situation-${e.matricule}-${EMON}`)})">Exporter en PDF</button><button class="b2" onclick="window.print()">Imprimer</button></div>
    <div class="card"><h3 style="margin-top:0">Activité de vente <small style="color:var(--m)">(ne pas confondre avec la rémunération)</small></h3>${kvh([["Chiffre d'affaires réalisé", f(m.operational.revenue)], ['Litres de carburant', fmtN(m.operational.liters) + ' L'], ['Opérations', m.operational.operations]])}</div>
    <div class="card"><h3 style="margin-top:0">Rémunération du mois</h3>${pl ? kvh([['Bulletin', esc(pl.number) + ' (' + pl.status + ')'], ['Salaire de base', f(pl.base_salary)], ['Primes', f(pl.bonuses)], ['Indemnités', f(pl.allowances)], ['Rémunération brute', f(pl.gross)], ['Avances déduites', f(pl.advances_deducted)], ['Remboursement de dettes retenu', f(pl.debts_deducted)], ['Autres retenues', f(pl.other_deductions)]]) : `<p>${esc(r.status_note || '')}</p>`}${kvh([['Net à payer (validé)', f(r.net_due)], ['Salaire déjà payé', f(r.paid)], ['Reste à payer', f(r.remaining)], ['Trop-perçu', f(r.overpaid)]])}</div>
    <div class="card"><h3 style="margin-top:0">Avances et dettes</h3>${kvh([['Avances reçues ce mois', f(m.advances.received_this_month)], ['Avances restant à déduire', f(m.advances.outstanding)], ['Dettes initiales (cumul)', f(m.debts.initial_to_date)], ['Remboursements du mois', f(m.debts.repaid_this_month)], ['Remboursements cumulés', f(m.debts.repaid_to_date)], ['dont retenues sur salaire', f(m.debts.deducted_from_salary_to_date)], ['Solde des dettes', f(m.debts.balance)]])}</div>`;
  },
};
async function empOps(shiftId, num, status) {
  const ops = await G(`/hr/employees/${EMP.id}/operations?shift_id=${shiftId}`);
  modal(`<h3>Quart ${num} : opérations de ${esc(EMP.first_name)}</h3>` + T(['N°', 'Heure', 'Type', 'Produit', 'Quantité', 'Montant', 'Pompe', 'Index', 'Statut'], ops.map(o => [o.id, dt(o.sold_at), o.kind == 'carburant' ? 'Carburant (' + esc(o.input_mode) + ')' : 'Produit', esc(o.product), fmtN(o.quantity), f(o.total), esc(o.pump || ''), o.index_new != null ? `${o.index_old} → ${o.index_new}` : '', o.status])) + `<div class="r">${status == 'ferme' ? `<button onclick="closeM();go('rapq',${shiftId})">Rapport du quart</button>` : ''}<button class="b2" onclick="closeM()">Fermer</button></div>`);
}
async function dlFile(path, name) {
  const r = await fetch('/api' + path, { headers: { Authorization: 'Bearer ' + TK, 'X-Station-Id': SID } });
  if (!r.ok) { const j = await r.json().catch(() => ({})); return toast(j.error || 'Téléchargement impossible'); }
  const blob = await r.blob(), ext = ({ 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'text/csv': 'csv' })[blob.type.split(';')[0]] || (blob.type.includes('spreadsheet') ? 'xlsx' : 'bin');
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = /\.\w+$/.test(name) ? name : name + '.' + ext; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
/* écarts */
const NEXT = { en_attente: ['accepte', 'conteste', 'cloture'], conteste: ['accepte', 'cloture'], accepte: ['regularise', 'cloture'], regularise: ['cloture'] };
const gapJust = id => form('Justification', [['text', 'Explication']], {}, async d => { await Po(`/hr/gaps/${id}/justify`, d); closeM(); go('empf', arg); });
const gapDecide = (id, st) => form('Décision du gérant', [['status', 'Nouvel état', 's', NEXT[st] || []], ['decision', 'Décision / justification']], {}, async d => { await Po(`/hr/gaps/${id}/decide`, d); closeM(); go(cur, arg); });
const gapDebt = (id, amt) => form("Créer une dette à partir de l'écart", [['amount', 'Montant de la dette', 'number'], ['reason', 'Motif']], { amount: amt }, async d => { await Po(`/hr/gaps/${id}/to-debt`, d); closeM(); setTab('dettes'); });
async function gapHist(id) { const g = (window.EGP || []).find(x => x.id == id); modal('<h3>Historique de l\'écart</h3>' + T(['Date', 'Action', 'De', 'Vers', 'Note', 'Par'], (g.events || []).map(x => [dt(x.created_at), esc(x.action), esc(x.from_status || ''), esc(x.to_status || ''), esc(x.note || ''), esc(x.login)])) + '<div class="r"><button class="b2" onclick="closeM()">Fermer</button></div>'); }
/* dettes et avances */
function newDebt() {
  modal(`<h3>Nouvelle dette</h3><div class="g"><label>Montant<input id="dm" type="number"></label><label>Date<input id="dd" type="date" value="${dayNow()}"></label><label>Motif<input id="dr"></label><label>Argent sorti de la caisse ?<select id="dc"><option value="non">Non (ex. manquant)</option><option value="oui">Oui (prêt)</option></select></label><label>Mode si prêt<select id="dp">${pmOpts(['credit']).map(([c, l]) => `<option value="${c}">${esc(l)}</option>`).join('')}</select></label><label>Pièce justificative (PNG, JPEG ou PDF, 2 Mo)<input id="da" type="file" accept="image/png,image/jpeg,application/pdf"></label></div><div class="r"><button class="b2" onclick="closeM()">Annuler</button><button id="dok">Enregistrer</button></div>`);
  $('#dok').onclick = async () => { try { let att; const fl_ = $('#da').files[0]; if (fl_) { if (fl_.size > 2 * 1024 * 1024) throw new Error('Pièce trop volumineuse'); att = await new Promise(r => { const rd = new FileReader(); rd.onload = () => r(rd.result); rd.readAsDataURL(fl_); }); }
    await Po('/hr/debts', { employee_id: EMP.id, amount: parseFloat($('#dm').value) || 0, reason: $('#dr').value, debt_date: $('#dd').value, cash_out: $('#dc').value == 'oui', method: $('#dc').value == 'oui' ? $('#dp').value : undefined, attachment: att }); closeM(); go('empf', EMP.id); } catch (e) { toast(errMsg(e)); } };
}
const payDebt = (id, bal) => form('Remboursement (solde ' + fl(bal) + ')', [['amount', 'Montant', 'number'], ['method', 'Mode de paiement', 's', pmOpts(['credit'])], ['note', 'Motif / note']], { amount: bal }, async d => { const r = await Po(`/hr/debts/${id}/pay`, d); closeM(); toast('Reçu ' + r.receipt_no + ' · solde ' + f(r.balance)); go('empf', EMP.id); });
const editDebt = id => { const d = EDB.find(x => x.id == id); form('Modifier la dette', [['amount', 'Montant', 'number'], ['reason', 'Motif'], ['status', 'État', 's', ['en_cours', 'conteste']], ['edit_reason', 'Motif de la modification (obligatoire)']], d, async x => { const ch = { edit_reason: x.edit_reason }; if (x.amount != d.amount) ch.amount = x.amount; if (x.reason != d.reason) ch.reason = x.reason; if (x.status != d.status) ch.status = x.status; await api('PATCH', '/hr/debts/' + id, ch); closeM(); go('empf', EMP.id); }); };
const cancelDebt = id => form('Annuler la dette', [['reason', 'Motif']], {}, async d => { await Po(`/hr/debts/${id}/cancel`, d); closeM(); go('empf', EMP.id); });
const newAdv = () => form('Avance sur salaire', [['amount', 'Montant', 'number'], ['method', 'Mode de paiement', 's', pmOpts(['credit'])], ['pay_month', 'Mois de rattachement', 'month'], ['reason', 'Motif'], ['reference', 'Référence']], { pay_month: monthNow() }, async d => { await Po('/hr/advances', { employee_id: EMP.id, amount: d.amount, method: d.method, pay_month: d.pay_month, reason: d.reason || undefined, reference: d.reference || undefined }); closeM(); go('empf', EMP.id); });
/* paie */
const newAdj = () => form('Élément de paie', [['kind', 'Type', 's', [['prime', 'Prime'], ['indemnite', 'Indemnité'], ['autre_gain', 'Autre gain'], ['retenue', 'Retenue']]], ['label', 'Libellé'], ['amount', 'Montant', 'number']], {}, async d => { await Po('/hr/adjustments', { ...d, employee_id: EMP.id, month: EMON }); closeM(); go('empf', EMP.id); });
const delAdj = id => ask('Supprimer cet élément de paie ?', async () => { await api('DELETE', '/hr/adjustments/' + id); go('empf', EMP.id); });
function prepPay() {
  form('Préparer la paie ' + EMON, [['debt_mode', 'Dettes de l’employé', 's', [['none', 'Ne pas déduire les dettes ce mois-ci'], ['all', 'Déduire toutes les dettes admissibles'], ['partial', 'Déduire un montant partiel']]], ['debt_amount', 'Montant partiel (si partiel)', 'number']], { debt_mode: 'none' }, async d => {
    const b = { employee_id: EMP.id, month: EMON, debt_mode: d.debt_mode, debt_amount: d.debt_mode == 'partial' ? d.debt_amount : undefined }, p = await Po('/hr/payroll/preview', b);
    modal(`<h3>Aperçu avant validation : ${esc(p.employee || '')} · ${p.month}</h3>` + kvh([
      ['Salaire de base', f(p.base_salary)], ['Primes', f((p.bonuses || 0) - (p.commission_total || 0))], ...(p.commission_total > 0 ? [['Commission sur vente', f(p.commission_total)]] : []), ['Indemnités et autres gains', f(p.allowances)],
      ['<b>Rémunération brute</b>', '<b>' + f(p.gross) + '</b>'],
      ['Autres retenues', f(p.other_deductions)], ['Avances déduites', f(p.advances_deducted)],
      ['Dettes admissibles', f(p.debts_eligible)], ['Retenue de dettes', f(p.debts_deducted)],
      ['AMO salarié', f(p.amo_employee || 0)], ['INPS salarié', f(p.inps_employee || 0)], ['ITS', f(p.its_amount || 0)],
      ['Net avant retenues facultatives', f(p.net_before_debt)],
      ['<b>NET FINAL À PAYER</b>', '<b>' + f(p.net_pay) + '</b>'],
      ['AMO employeur (hors net)', f(p.amo_employer || 0)], ['INPS employeur (hors net)', f(p.inps_employer || 0)],
      ['Charges patronales autres (hors net)', f(p.employer_charges_total || 0)],
      ['<b>Coût employeur</b>', '<b>' + f(p.employer_cost || p.gross) + '</b>'],
      ['Solde des dettes après paie', f(p.debt_remaining)]
    ]) + `<h4>Vérification des montants à zéro</h4><div class="warn">${Number(p.allowances || 0) === 0 ? 'Indemnités et autres gains : 0 FCFA. Aucun élément de type Indemnité / Autre gain n’est enregistré pour ce mois, ou leur total est nul. Ajoutez-les depuis « Élément de paie » si nécessaire.' : 'Indemnités et autres gains : montant calculé à partir des éléments de paie saisis.'}</div>` + ['payroll_amo_enabled','payroll_inps_enabled','payroll_its_enabled','payroll_employer_charges_enabled'].map((flag, i) => { const names = ['AMO salarié / employeur','INPS salarié / employeur','ITS','Autres charges patronales']; const amounts = [Number(p.amo_employee||0)+Number(p.amo_employer||0), Number(p.inps_employee||0)+Number(p.inps_employer||0), Number(p.its_amount||0), Number(p.employer_charges_total||0)]; const active = !!(p.feature_flags && p.feature_flags[flag]); const details = [p.amo_detail,p.inps_detail,p.its_detail,p.employer_charges_detail][i] || {}; const reason = details.reason || (active ? 'Module activé ; vérifier les règles et leur assiette si le montant reste nul.' : 'Module désactivé dans les règles de paie.'); return amounts[i] === 0 ? `<div class="warn">${esc(names[i])} : 0 FCFA — ${esc(reason)} ${active ? '' : 'N’activez le module qu’après validation des taux/barèmes applicables et des règles confirmées + actives.'}</div>` : ''; }).join('') + (p.warnings || []).map(w => `<div class="warn">${esc(w)}</div>`).join('') + `<div class="warn">${esc(p.rules_unverified || '')}</div><div class="r"><button class="b2" onclick="closeM()">Retour</button><button id="pk">Créer le bulletin (brouillon)</button></div>`);
    $('#pk').onclick = async () => { try { await Po('/hr/payroll', b); closeM(); toast('Bulletin créé en brouillon : à valider'); go('empf', EMP.id); } catch (e) { toast(errMsg(e)); } }; return 'keep';
  });
}
const valSlip = id => ask('Valider ce bulletin ? Il sera figé et les retenues (avances, dettes) seront appliquées.', async () => { await Po(`/hr/payroll/${id}/validate`); go('empf', EMP.id); });
const delSlip = id => ask('Supprimer ce brouillon ?', async () => { await api('DELETE', '/hr/payroll/' + id); go('empf', EMP.id); });
const paySlip = (id, net) => form('Paiement du net : ' + fl(net), [['method', 'Mode de paiement', 's', pmOpts(['credit'])]], {}, async d => { await Po(`/hr/payroll/${id}/pay`, d); closeM(); go('empf', EMP.id); });
const rectSlip = id => form('Rectification du bulletin', [['reason', 'Motif'], ['label', 'Libellé de la correction'], ['amount', 'Montant (+ gain, − retenue)', 'number']], {}, async d => { const r = await Po(`/hr/payroll/${id}/rectify`, { reason: d.reason, lines: [{ label: d.label, amount: d.amount }] }); closeM(); toast('Rectification ' + r.number + ' créée en brouillon'); go('empf', EMP.id); });
window.slipDetail = safe(async id => {
  const d = await G('/hr/payroll/' + id + '/detail');
  const sf = d.social_fiscal || {};
  modal(`<h3>Détail du calcul — ${esc(d.number || '')}</h3>
    ${kvh([['Employé', esc((d.employee && d.employee.name) || '')], ['Mois', esc(d.month || '')], ['État', esc(d.status)], ['Moteur', esc(d.engine_version || '-')], ['Mode', esc(d.calculation_mode || '-')]])}
    <h4>Gains / Net</h4>${kvh([['Brut', f(d.gross)], ['Retenues', f(d.total_deductions)], ['<b>Net à payer</b>', '<b>' + f(d.net_pay) + '</b>'], ['Coût employeur', f(d.employer_cost)]])}
    <h4>Social / Fiscal</h4>${kvh([['Base ITS', f((d.bases && d.bases.its) || 0)], ['ITS', f(sf.its_amount || 0)], ['Base INPS', f((d.bases && d.bases.inps) || 0)], ['INPS salarié', f(sf.inps_employee || 0)], ['INPS employeur', f(sf.inps_employer || 0)], ['Base AMO', f((d.bases && d.bases.amo) || 0)], ['AMO salarié', f(sf.amo_employee || 0)], ['AMO employeur', f(sf.amo_employer || 0)], ['Charges patronales autres', f(sf.employer_charges_total || 0)]])}
    ${(d.warnings || []).map(w => `<div class="warn">${esc(w)}</div>`).join('')}
    <div class="r"><button class="b2" onclick="dlFile('/hr/payroll/${id}/pdf',${jsArg(d.number || 'bulletin')})">PDF</button><button class="b2" onclick="emailSlip(${id})">✉ E-mail</button><button class="b2" onclick="closeM()">Fermer</button></div>`);
});
window.dryRunOne = safe(async () => {
  if (!EMP) return toast('Aucun employé');
  const d = await Po('/hr/payroll/dry-run', { employee_id: EMP.id, month: EMON, debt_mode: 'none' });
  const p = d.result || {};
  modal(`<h3>Simulation (dry-run) — ${esc((d.employee && d.employee.name) || '')}</h3>
    <div class="warn">Aucune écriture financière · ROLLBACK forcé · can_pay = false</div>
    ${kvh([['Brut', f(p.gross)], ['Net', f(p.net_pay)], ['Coût employeur', f(p.employer_cost)], ['ITS', f(p.its_amount)], ['INPS sal.', f(p.inps_employee)], ['AMO sal.', f(p.amo_employee)]])}
    ${(p.warnings || []).map(w => `<div class="warn">${esc(w)}</div>`).join('')}
    <div class="r"><button class="b2" onclick="closeM()">Fermer</button></div>`);
});

/* ---------- Gestion RH : vue d'ensemble ---------- */
let RMON = monthNow();
async function vRh() {
  const [gaps, debts, advs, sl, rec] = await Promise.all([G('/hr/gaps').catch(() => []), G('/hr/debts?status=en_cours').catch(() => []), G('/hr/advances').catch(() => []), G('/hr/payroll?month=' + RMON).catch(() => []), G('/hr/gaps/recurrence').catch(() => null)]), todo = gaps.filter(g => g.status != 'cloture' && g.status != 'regularise');
  return `<div class="cards">${card('Écarts à traiter', todo.length)}${card('Dettes en cours', f(debts.reduce((a, d) => a + d.balance, 0)), debts.length + ' dette(s)')}${card('Avances à déduire', f(advs.filter(a => a.status == 'en_cours').reduce((a, x) => a + x.remaining, 0)))}${card('Bulletins du mois', sl.length, 'à payer : ' + f(sl.filter(s => s.status == 'valide').reduce((a, s) => a + s.net_pay, 0)))}</div>
  ${rec && rec.recurrent ? `<h3>Écarts répétés (${rec.days} derniers jours)</h3><p class="muted">Employés ayant des écarts sur au moins ${rec.min_shifts} quarts. Simple signal à examiner avec l'employé : aucune retenue n'est automatique.</p>` + T(['Employé', 'Quarts avec écart', 'Écarts caisse', 'Total caisse', 'Écarts stock', 'Taux'], rec.employees.filter(e => e.recurrent).map(e => [`<a style="cursor:pointer" onclick="ETAB='ecarts';go('empf',${e.employee_id})">${esc(e.employee)}</a>`, `<span class="tag ${e.level == 'critical' ? 'x' : ''}">${e.shifts_with_gap}${e.shifts_worked ? ' / ' + e.shifts_worked : ''}</span>`, e.cash_gaps, fmtN(e.cash_total), e.stock_gaps, e.rate_pct == null ? '—' : e.rate_pct + ' %'])) : ''}
  <h3>Écarts de caisse et de stock</h3>` + T(['Quart', 'Type', 'Écart', 'Employé', 'Statut', ''], todo.map(g => [g.shift_number, g.kind + (g.product ? ' · ' + esc(g.product) : ''), fmtN(g.amount), g.employee ? `<a style="cursor:pointer" onclick="ETAB='ecarts';go('empf',${g.employee_id})">${esc(g.employee)}</a>` : '<i>non attribué</i>', `<span class="tag x">${g.status}</span>`, can('hr.gaps') && !g.employee_id ? `<button onclick="assignGap(${g.id})">Attribuer</button>` : ''])) +
  '<h3>Dettes en cours</h3>' + T(['Employé', 'Date', 'Motif', 'Initial', 'Solde'], debts.map(d => [`<a style="cursor:pointer" onclick="ETAB='dettes';go('empf',${d.employee_id})">${esc(d.employee)}</a>`, esc(d.debt_date), esc(d.reason), f(d.amount), f(d.balance)])) +
  `<h3>Bulletins</h3><div class="bar"><label style="flex-direction:row;align-items:center;gap:6px">Mois <input type="month" value="${RMON}" onchange="RMON=this.value;go('rh')"></label>
  <button class="b2" onclick="go('rhr')">Rapports RH</button>
  <button class="b2" onclick="go('act')">Activation progressive</button>
  <button class="b2" onclick="go('audrh')">Audit RH</button></div>` + T(['N°', 'Employé', 'Brut', 'Retenues', 'Net', 'État'], sl.map(s => [esc(s.number), `<a style="cursor:pointer" onclick="ETAB='paie';go('empf',${s.employee_id})">${esc(s.employee)}</a>`, f(s.gross), f(s.total_deductions), f(s.net_pay), `<span class="tag ${s.status == 'paye' ? '' : 'x'}">${s.status}</span>`]));
}
async function assignGap(id) { const em = await G('/employees'); form("Attribuer l'écart", [['employee_id', 'Employé', 's', em.map(e => [e.id, e.first_name + ' ' + e.last_name])]], {}, async d => { try { await Po(`/hr/gaps/${id}/assign`, { employee_id: +d.employee_id }); } catch (e) { if (/force/.test(e.message)) { await Po(`/hr/gaps/${id}/assign`, { employee_id: +d.employee_id, force: true }); } else throw e; } closeM(); go('rh'); }); }
async function vMoi() {
  const m = await G('/hr/me').catch(() => null);
  if (!m || !m.id) {
    return `<div class="card"><p>Aucune fiche employé n’est liée à votre compte.</p>
      <p style="font-size:13px;color:var(--m)">Demandez au gérant de créer votre fiche puis de vous octroyer un accès.</p>
      <button class="b2" onclick="go('msg')">Messagerie</button></div>`;
  }
  let slips = [];
  try { slips = await G('/hr/payroll?employee_id=' + m.id).catch(() => []); } catch (_) {}
  const slipRows = (slips || []).slice(0, 24);
  const slipHtml = slipRows.length
    ? T(['N°', 'Mois', 'Statut', 'Brut', 'Net', ''], slipRows.map(s => [
        esc(s.number || s.id), esc(s.month || s.month_s || ''), esc(s.status),
        f(s.gross), f(s.net_pay),
        (s.status && s.status !== 'brouillon')
          ? `<button class="b2" onclick="dlFile('/hr/payroll/${s.id}/pdf','bulletin-${s.id}.pdf')">PDF</button>` : '—'
      ]))
    : '<p style="color:var(--m);font-size:13px">Aucun bulletin disponible pour le moment.</p>';
  return `<h2 style="margin-top:0">Mon espace</h2>
    <div class="card"><b>${esc((m.first_name || '') + ' ' + (m.last_name || ''))}</b>
      <div style="color:var(--m)">${esc(m.position || '')} · Matricule ${esc(m.matricule || '')}</div>
      <div class="bar" style="margin-top:10px">
        <button class="b2" onclick="ETAB='id';EGROUP='identite';go('empf',${m.id})">Ma fiche complète</button>
        <button class="b2" onclick="ETAB='actions';EGROUP='activite';go('empf',${m.id})">Historique de mes actions</button>
        <button class="b2" onclick="go('msg')">Messagerie</button>
      </div>
    </div>
    <h3>Mes bulletins de paie</h3>${slipHtml}`;
}

/* ---------- Rapports RH (Phase 10) ---------- */
let RHR_FROM = new Date().toISOString().slice(0, 7) + '-01';
let RHR_TO = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).toISOString().slice(0, 10);
async function vRhr() {
  return `<h2 style="margin-top:0">Rapports RH</h2>
  <div class="card"><div class="g">
    <label>Du <input type="date" id="rhr_from" value="${RHR_FROM}"></label>
    <label>Au <input type="date" id="rhr_to" value="${RHR_TO}"></label>
  </div>
  <p style="color:var(--m);font-size:13px">Les montants proviennent des bulletins enregistrés. Cotisations à 0 si les feature flags sont OFF.</p>
  <div class="bar">
    <button onclick="rhrPrev('payroll')">Aperçu masse salariale</button>
    <button class="b2" onclick="rhrExp('payroll','pdf')">PDF</button>
    <button class="b2" onclick="rhrExp('payroll','xlsx')">Excel</button>
  </div>
  <div class="bar" style="margin-top:8px">
    <button onclick="rhrPrev('employer-cost')">Aperçu coût personnel</button>
    <button class="b2" onclick="rhrExp('employer-cost','pdf')">PDF</button>
    <button class="b2" onclick="rhrExp('employer-cost','xlsx')">Excel</button>
  </div>
  <div class="bar" style="margin-top:8px">
    <button onclick="rhrPrev('social-fiscal')">Aperçu social / fiscal</button>
    <button class="b2" onclick="rhrExp('social-fiscal','pdf')">PDF</button>
    <button class="b2" onclick="rhrExp('social-fiscal','xlsx')">Excel</button>
  </div>
  <div class="bar" style="margin-top:8px">
    <button class="b2" onclick="rhrExp('employees','pdf')">Liste salariés PDF</button>
    <button class="b2" onclick="rhrExp('employees','xlsx')">Liste salariés Excel</button>
  </div>
  <div class="bar" style="margin-top:8px">
    <button onclick="rhrPrev('forecast')">Prévision masse salariale</button>
    <button onclick="rhrPrev('stats')">Statistiques RH</button>
  </div>
  </div>
  <div id="rhrout"></div>
  <div class="bar"><button class="b2" onclick="go('rh')">Retour Gestion RH</button></div>`;
}
function rhrQ() {
  RHR_FROM = ($('#rhr_from') && $('#rhr_from').value) || RHR_FROM;
  RHR_TO = ($('#rhr_to') && $('#rhr_to').value) || RHR_TO;
  return `from=${encodeURIComponent(RHR_FROM)}&to=${encodeURIComponent(RHR_TO)}`;
}
window.rhrExp = safe(async (kind, fmt) => {
  await dlFile(`/hr/reports/${kind}?${rhrQ()}&format=${fmt}`, `${kind}-${RHR_TO}`);
});
window.rhrPrev = safe(async kind => {
  const out = $('#rhrout');
  if (!out) return;
  if (kind === 'forecast') {
    const month = (RHR_FROM || new Date().toISOString().slice(0, 10)).slice(0, 7);
    const d = await G('/hr/reports/forecast?month=' + month);
    const t = d.totals || {};
    out.innerHTML = `<div class="card"><h3 style="margin-top:0">Prévision masse salariale ${esc(d.month || '')}</h3>
      <div class="warn">Simulation pure — aucun impact financier (ROLLBACK)</div>
      ${kvh([['Effectif', d.headcount], ['Avec salaire', d.with_salary], ['Brut prévu', f(t.gross)], ['Net prévu', f(t.net_pay)], ['Coût employeur', f(t.employer_cost)], ['ITS', f(t.its)], ['INPS emp.', f(t.inps_employer)], ['AMO emp.', f(t.amo_employer)]])}
      ${T(['Employé', 'Brut', 'Net', 'Coût'], (d.lines || []).filter(l => !l.skipped).map(l => [esc(l.name), f(l.gross), f(l.net_pay), f(l.employer_cost)]))}</div>`;
    return;
  }
  if (kind === 'stats') {
    const d = await G('/hr/reports/stats');
    const h = d.headcount || {};
    out.innerHTML = `<div class="card"><h3 style="margin-top:0">Statistiques RH</h3>
      ${kvh([['Actifs', h.actifs], ['Suspendus', h.suspendus], ['Inactifs', h.inactifs], ['Total', h.total]])}
      <h4>Paie année en cours</h4>
      ${kvh([['Bulletins', (d.payroll_year||{}).bulletins], ['Payés', (d.payroll_year||{}).payes], ['Validés', (d.payroll_year||{}).valides], ['Net payé YTD', f((d.payroll_year||{}).net_paid_ytd)]])}
      <h4>Dettes / Avances</h4>
      ${kvh([['Dettes en cours', (d.debts||{}).en_cours], ['Solde dettes', f((d.debts||{}).solde)], ['Avances en cours', (d.advances||{}).en_cours], ['Avances restantes', f((d.advances||{}).outstanding)]])}</div>`;
    return;
  }
  const d = await G(`/hr/reports/${kind}?${rhrQ()}&format=json`);
  if (kind === 'payroll') {
    const t = d.totals || {};
    out.innerHTML = `<div class="card"><h3 style="margin-top:0">Masse salariale ${esc((d.period && d.period.from) || '')} → ${esc((d.period && d.period.to) || '')}</h3>
      ${kvh([['Bulletins', t.count], ['Brut', f(t.gross)], ['Net', f(t.net_pay)], ['ITS', f(t.its)], ['INPS sal./emp.', f(t.inps_employee) + ' / ' + f(t.inps_employer)], ['AMO sal./emp.', f(t.amo_employee) + ' / ' + f(t.amo_employer)], ['Charges patronales', f(t.employer_charges)], ['Coût employeur', f(t.employer_cost)]])}
      <p style="color:var(--m);font-size:12px">${esc(d.note || '')}</p>
      ${T(['N°', 'Mois', 'Employé', 'Brut', 'Net', 'État'], (d.lines || []).slice(0, 50).map(l => [esc(l.number), esc(l.month), esc(l.employee), f(l.gross), f(l.net_pay), esc(l.status)]))}</div>`;
  } else if (kind === 'employer-cost') {
    const t = d.totals || {};
    out.innerHTML = `<div class="card"><h3 style="margin-top:0">Coût du personnel</h3>
      ${kvh([['Salariés', t.employees], ['Brut', f(t.gross)], ['Charges employeur', f(t.employer_social)], ['Coût total', f(t.employer_cost)], ['Net versé', f(t.net_pay)]])}
      <p style="font-size:12px;color:var(--m)">${esc(d.formula || '')}</p>
      ${T(['Employé', 'Matricule', 'Mois', 'Brut', 'Coût', 'Net'], (d.lines || []).map(l => [esc(l.employee), esc(l.matricule), l.months, f(l.gross), f(l.employer_cost), f(l.net_pay)]))}</div>`;
  } else if (kind === 'social-fiscal') {
    out.innerHTML = `<div class="card"><h3 style="margin-top:0">État social / fiscal</h3>
      ${kvh([['ITS total', f((d.its && d.its.total) || 0)], ['INPS salarié', f((d.inps && d.inps.employee) || 0)], ['INPS employeur', f((d.inps && d.inps.employer) || 0)], ['AMO salarié', f((d.amo && d.amo.employee) || 0)], ['AMO employeur', f((d.amo && d.amo.employer) || 0)]])}
      <p style="color:var(--m);font-size:12px">${esc(d.note || '')}</p></div>`;
  }
});

/* ---------- Activation progressive paie Mali (AMO / INPS / ITS) ---------- */
/* Interrupteur Actif / Inactif placé dans l'en-tête de chaque module.
   Actif = activation manuelle (taux + motif) ; Inactif = désactivation. */
function pmSwitchHtml(m) {
  const code = esc(m.code);
  const label = esc(m.label);
  if (!m.authorized) {
    return `<span class="pm-sw" title="Non autorisé par le SuperAdmin" aria-label="Non autorisé par le SuperAdmin : ${label}">
      <button type="button" class="pm-seg pm-on dim" disabled>Actif</button><button type="button" class="pm-seg pm-off dim" disabled>Inactif</button></span>`;
  }
  const on = !!m.flag_on;
  return `<span class="pm-sw" role="group" aria-label="Statut de ${label}">
    <button type="button" class="pm-seg pm-on ${on ? 'sel' : 'dim'}" aria-pressed="${on}" ${on ? 'disabled' : ''} onclick="openPayrollActivate('${code}')" title="${on ? 'Module déjà actif' : 'Activer : saisir les taux et le motif'}">Actif</button>
    <button type="button" class="pm-seg pm-off ${on ? 'dim' : 'sel'}" aria-pressed="${!on}" ${on ? '' : 'disabled'} onclick="payrollDeactivate('${code}')" title="${on ? 'Désactiver ce module' : 'Module déjà inactif'}">Inactif</button></span>`;
}

async function vAct() {
  const d = await G('/hr/payroll-modules').catch(e => ({ error: e.message || String(e), modules: [] }));
  if (d.error && !(d.modules || []).length) {
    return `<p class="warn">Impossible de charger les modules paie : ${esc(d.error)}</p>
      <p style="font-size:13px;color:var(--m)">Vérifiez le droit hr.manage et que le SuperAdmin a autorisé les modules AMO/INPS/ITS sur le contrat.</p>
      <div class="bar"><button class="b2" onclick="go('rh')">Retour RH</button></div>`;
  }
  const cards = (d.modules || []).map(m => {
    const status = pmSwitchHtml(m);
    let actions = '';
    if (!m.authorized) {
      actions = `<p style="font-size:12px;color:var(--m)">Demandez au SuperAdmin d'autoriser « ${esc(m.label)} » sur votre contrat client.</p>`;
    } else if (m.flag_on) {
      actions = `<button class="b2" onclick="openPayrollActivate('${m.code}', true)">Reconfigurer les taux</button>`;
    }
    const cfg = m.config || {};
    const cfgSummary = m.flag_on && cfg.effective_from
      ? `<p style="font-size:12px;color:var(--m)">Effet : ${esc(cfg.effective_from)} · Périmètre : ${esc(cfg.apply_to || 'all')}</p>`
      : '';
    return `<div class="card" style="margin-bottom:12px">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap">
        <b>${esc(m.label)}</b>${status}
      </div>
      <p style="font-size:13px;color:var(--m);margin:6px 0">${esc(m.description || '')}</p>
      ${cfgSummary}
      <div class="r" style="gap:6px;flex-wrap:wrap;margin-top:8px">${actions}</div>
    </div>`;
  }).join('');
  const sources = (d.sources || []).map(s => `<li>${esc(s)}</li>`).join('');
  const authorizedMods = (d.modules || []).filter(m => m.authorized);
  const activeCount = authorizedMods.filter(m => m.flag_on).length;
  const canActivateAll = authorizedMods.some(m => !m.flag_on);
  const globalBar = `<div class="pm-global">
      <div><b>Activation globale</b>
        <div style="font-size:12px;color:var(--m)">${activeCount} sur ${authorizedMods.length} module(s) autorisé(s) actif(s). Vous pouvez aussi activer ou désactiver chaque module séparément, avec le bouton Actif / Inactif de son en-tête.</div></div>
      <button onclick="payrollActivateAll()" ${canActivateAll ? '' : 'disabled'}>Tout activer</button>
    </div>`;
  return `<style>
      .pm-sw{display:inline-flex;border-radius:4px;overflow:hidden;box-shadow:0 1px 2px rgba(0,0,0,.18);flex-shrink:0}
      .pm-seg{border:0;margin:0;padding:7px 14px;min-width:76px;font-size:13px;font-weight:600;font-family:inherit;line-height:1;color:#fff;border-radius:0;cursor:pointer;transition:opacity .15s,filter .15s}
      .pm-on{background:#5e9e3a}
      .pm-off{background:#e11d1d;font-style:italic}
      .pm-seg.sel{opacity:1}
      .pm-seg.dim{opacity:.4}
      .pm-seg:disabled{cursor:default}
      .pm-seg:not(:disabled):hover{filter:brightness(1.1)}
      .pm-seg:focus-visible{outline:2px solid #1d4ed8;outline-offset:1px}
      .pm-global{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;background:#eef3fb;border-left:4px solid #2563eb;border-radius:6px;padding:12px 14px;margin-bottom:12px}
    </style>
    <h2 style="margin-top:0">Modules de paie (AMO, INPS, ITS)</h2>
    <div class="warn" style="margin-bottom:12px">
      <b>Processus en 2 étapes</b><br>
      1. Le <b>SuperAdmin</b> autorise le module sur le contrat client.<br>
      2. Le <b>client</b> active manuellement et saisit les taux / paramètres de calcul (modifiables à tout moment).
    </div>
    <p style="font-size:13px;color:var(--m)">${esc(d.note || '')}</p>
    ${authorizedMods.length ? globalBar : ''}
    ${cards || '<p>Aucun module disponible.</p>'}
    <div class="bar" style="flex-wrap:wrap;gap:8px">
      <button class="b2" onclick="go('rh')">Retour RH</button>
      <button class="b2" onclick="go('rhr')">Rapports paie</button>
    </div>
    <div class="card" style="margin-top:14px"><b>Sources de référence (indicatives)</b>
      <ul style="font-size:12px;color:var(--m)">${sources || '<li>CLEISS / INPS / DGI Mali</li>'}</ul>
      <p style="font-size:11px;color:var(--m)">Les taux légaux peuvent évoluer. Le client reste responsable de la conformité de ses paramètres.</p>
    </div>`;
}

/** Formulaire d'activation / reconfiguration avec champs de calcul. */
window.openPayrollActivate = async function (code, reconfig) {
  try {
    const d = await G('/hr/payroll-modules');
    const m = (d.modules || []).find(x => x.code === code);
    if (!m) return toast('Module introuvable', 'error');
    if (!m.authorized) return toast('Non autorisé par le SuperAdmin', 'error');
    const fields = m.fields || [];
    const vals = { ...(m.defaults || {}), ...(m.config || {}) };
    if (!vals.effective_from) vals.effective_from = new Date().toISOString().slice(0, 10);
    if (vals.deduct_inps_before_its === true) vals.deduct_inps_before_its = 'true';
    if (vals.deduct_inps_before_its === false) vals.deduct_inps_before_its = 'false';

    const formFields = fields.map(f => {
      if (f.type === 'select') return [f.key, f.label, 's', f.options || []];
      if (f.type === 'date') return [f.key, f.label, 'date'];
      if (f.type === 'number') return [f.key, f.label, 'number'];
      return [f.key, f.label];
    });
    formFields.push(['reason', 'Motif (obligatoire, min. 5 car.)']);

    form(
      (reconfig ? 'Reconfigurer — ' : 'Activer — ') + m.label,
      formFields,
      { ...vals, reason: '' },
      async data => {
        const reason = String(data.reason || '').trim();
        if (reason.length < 5) throw Object.assign(new Error('Motif trop court'), { status: 400 });
        const config = {};
        for (const f of fields) {
          if (data[f.key] !== undefined && data[f.key] !== '') {
            if (f.type === 'number') config[f.key] = parseFloat(data[f.key]);
            else config[f.key] = data[f.key];
          }
        }
        if (reconfig) {
          await api('PUT', '/hr/payroll-modules/' + encodeURIComponent(code) + '/config', { config, reason });
          toast('Paramètres mis à jour', 'success');
        } else {
          if (!confirm('Confirmer l\'activation de « ' + m.label + ' » ? Les NOUVEAUX bulletins appliqueront ces taux.')) return;
          await Po('/hr/payroll-modules/' + encodeURIComponent(code) + '/activate', { config, reason, confirm: true });
          toast(m.label + ' activé', 'success');
        }
        closeM();
        go('act');
      }
    );
  } catch (e) {
    toast(typeof errMsg === 'function' ? errMsg(e) : e.message, 'error');
  }
};

window.payrollDeactivate = async function (code) {
  try {
    const reason = prompt('Motif de désactivation (min. 5 caractères) :');
    if (!reason || reason.length < 5) return toast('Motif trop court');
    await Po('/hr/payroll-modules/' + encodeURIComponent(code) + '/deactivate', { reason });
    toast('Module désactivé', 'success');
    go('act');
  } catch (e) {
    toast(typeof errMsg === 'function' ? errMsg(e) : e.message, 'error');
  }
};

window.payrollActivateAll = async function () {
  try {
    if (!confirm('Activer tous les modules autorisés par le SuperAdmin avec les taux par défaut (CLEISS / DGI) ? Vous pourrez les ajuster ensuite.')) return;
    const reason = prompt('Motif (min. 5 caractères) :', 'Activation groupée modules paie');
    if (!reason || reason.length < 5) return toast('Motif trop court');
    const out = await Po('/hr/payroll-modules/activate-all', {
      reason, confirm: true,
      effective_from: new Date().toISOString().slice(0, 10)
    });
    const n = (out.results || []).filter(r => r.status === 'activated').length;
    toast(n + ' module(s) activé(s)', 'success');
    go('act');
  } catch (e) {
    toast(typeof errMsg === 'function' ? errMsg(e) : e.message, 'error');
  }
};

// Compat anciens handlers
window.actEnable = (code) => openPayrollActivate(code, false);
window.actDisable = (code) => payrollDeactivate(code);

/* ---------- Audit RH / Paie (Phase 14) ---------- */
let AUD_FROM = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
let AUD_TO = new Date().toISOString().slice(0, 10);
async function vAudRh() {
  const q = `from=${AUD_FROM}&to=${AUD_TO}&limit=80`;
  const [list, integ] = await Promise.all([
    G('/hr/audit?' + q).catch(() => ({ lines: [], total: 0 })),
    G('/hr/audit/integrity?from=' + AUD_FROM + '&to=' + AUD_TO).catch(() => null)
  ]);
  const checks = (integ && integ.integrity_checks || []).map(c =>
    `<li>${c.ok ? '✔' : '⚠'} ${esc(c.label)}${c.count != null ? ' : ' + c.count : ''}</li>`).join('');
  const sev = (integ && integ.by_severity) || {};
  return `<h2 style="margin-top:0">Audit RH & Paie</h2>
  <div class="card"><div class="g">
    <label>Du <input type="date" id="aud_from" value="${AUD_FROM}"></label>
    <label>Au <input type="date" id="aud_to" value="${AUD_TO}"></label>
  </div>
  <div class="bar">
    <button onclick="audRhReload()">Actualiser</button>
    <button class="b2" onclick="audRhExp('pdf')">PDF</button>
    <button class="b2" onclick="audRhExp('xlsx')">Excel</button>
  </div></div>
  <div class="cards">${card('Événements', list.total || 0)}${card('Critiques', sev.critique || 0)}${card('Sensibles', sev.sensible || 0)}${card('Info', sev.info || 0)}</div>
  ${integ ? `<div class="card"><b>Contrôles d'intégrité</b><ul style="font-size:13px">${checks}</ul>
    <p style="font-size:12px;color:var(--m)">${esc(integ.note || '')}</p></div>` : ''}
  <h3>Journal</h3>
  ${T(['Date', 'User', 'Module', 'Action', 'Table', 'Sévérité'], (list.lines || []).map(a => [
    dt(a.created_at), esc(a.user_login || ''), esc(a.module), esc(a.action), esc(a.table_name || ''),
    `<span class="tag ${a.severity === 'critique' ? 'x' : ''}">${esc(a.severity)}</span>`
  ]))}
  <div class="bar"><button class="b2" onclick="go('rh')">Retour RH</button><button class="b2" onclick="go('act')">Activation</button></div>`;
}
window.audRhReload = safe(async () => {
  AUD_FROM = ($('#aud_from') && $('#aud_from').value) || AUD_FROM;
  AUD_TO = ($('#aud_to') && $('#aud_to').value) || AUD_TO;
  go('audrh');
});
window.audRhExp = safe(async fmt => {
  AUD_FROM = ($('#aud_from') && $('#aud_from').value) || AUD_FROM;
  AUD_TO = ($('#aud_to') && $('#aud_to').value) || AUD_TO;
  await dlFile(`/hr/audit/export?from=${AUD_FROM}&to=${AUD_TO}&format=${fmt}`, `audit-rh-${AUD_TO}`);
});

Object.assign(V, { emp: ['Employés', 'settings.edit|hr.view|hr.manage|hr.employee.view'], rh: ['Gestion RH', 'hr.view|hr.payroll|hr.debts|hr.gaps'], rhr: ['Rapports RH', 'hr.view|hr.payroll|hr.manage'], act: ['Activation paie', 'hr.manage'], audrh: ['Audit RH', 'hr.view|hr.manage|hr.payroll'], moi: ['Mon profil', '*'] });

/** Actions accès compte / statut employé */
window.empToggleStatus = async function (id, nextStatus) {
  try {
    const reason = prompt(nextStatus === 'inactif'
      ? 'Motif de mise en inactif (suspend tout, y compris le compte) :'
      : 'Motif de réactivation :', '');
    if (reason == null) return;
    if (nextStatus === 'inactif' && reason.trim().length < 3) return toast('Motif trop court', 'error');
    await api('PATCH', '/employees/' + id + '/status', { status: nextStatus, reason: reason || undefined });
    toast(nextStatus === 'inactif' ? 'Employé inactif — accès compte coupé' : 'Employé réactivé (réactivez l’accès compte séparément si besoin)', 'success');
    go('empf', id);
  } catch (e) { toast(typeof errMsg === 'function' ? errMsg(e) : e.message, 'error'); }
};
window.empRevokeAccess = async function (id) {
  try {
    const reason = prompt('Motif de suspension de l’accès compte (l’employé reste actif pour les quarts) :');
    if (!reason || reason.trim().length < 3) return toast('Motif trop court', 'error');
    await Po('/employees/' + id + '/revoke-access', { reason });
    toast('Accès compte suspendu — l’employé reste actif', 'success');
    go('empf', id);
  } catch (e) { toast(typeof errMsg === 'function' ? errMsg(e) : e.message, 'error'); }
};
window.empGrantAccess = async function (id) {
  try {
    await Po('/employees/' + id + '/grant-access', { reason: 'Rétablissement accès' });
    toast('Accès compte rétabli', 'success');
    go('empf', id);
  } catch (e) {
    const msg = typeof errMsg === 'function' ? errMsg(e) : e.message;
    if (/Aucun compte lié|aucun compte/i.test(msg) && typeof addU === 'function') {
      toast('Pas de compte — ouvrez « Octroyer un accès compte »', 'info');
      addU();
    } else toast(msg, 'error');
  }
};
window.empResetPassword = async function (id) {
  try {
    const reason = prompt('Motif de réinitialisation du mot de passe (minimum 3 caractères) :');
    if (reason == null) return;
    if (reason.trim().length < 3) return toast('Motif trop court', 'error');
    if (!confirm('Créer un nouveau mot de passe temporaire et déconnecter toutes les sessions de cet employé ?')) return;
    const result = await Po('/employees/' + id + '/reset-password', { reason: reason.trim() });
    modal(`<h3>Mot de passe temporaire créé</h3><p>Transmettez ce mot de passe à l’employé par un canal sécurisé. Il ne sera plus affiché après fermeture de cette fenêtre.</p><div class="card"><label>Nouveau mot de passe temporaire</label><input id="emp-temp-password" readonly value="${esc(result.temporary_password)}" onclick="this.select()"></div><div class="bar"><button onclick="document.getElementById('emp-temp-password').select();document.execCommand('copy');toast('Mot de passe copié', 'success')">Copier</button><button class="b2" onclick="closeM();go('empf',${id})">Fermer</button></div><p style="font-size:12px;color:var(--m)">Les anciennes sessions ont été révoquées. Le compte n’a pas été réactivé s’il était désactivé.</p>`);
  } catch (e) { toast(typeof errMsg === 'function' ? errMsg(e) : e.message, 'error'); }
};

function empAccessButtons(e) {
  if (!can('user.manage') && !can('settings.edit')) return '';
  let html = '';
  if (e.status === 'actif') {
    if (!e.user_id) {
      html += can('user.manage') ? `<button class="b2" onclick="typeof addU==='function'&&addU(${e.id})">Octroyer un accès</button>` : '';
    } else if (e.user_active === false) {
      html += can('user.manage') ? `<button onclick="empGrantAccess(${e.id})">Rétablir l'accès</button>` : '';
    } else {
      html += can('user.manage') ? `<button class="bd" onclick="empRevokeAccess(${e.id})">Suspendre l'accès</button>` : '';
    }
    html += can('settings.edit') ? `<button class="bd" onclick="empToggleStatus(${e.id},'inactif')">Rendre inactif</button>` : '';
  } else {
    html += can('settings.edit') ? `<button onclick="empToggleStatus(${e.id},'actif')">Réactiver l'employé</button>` : '';
  }
  return html;
}

Object.assign(VM, { emp: vEmpList, empf: vEmpf, rh: vRh, rhr: vRhr, act: vAct, audrh: vAudRh, moi: vMoi });

window.emailSlip = safe(async id => {
  try {
    const r = await Po('/hr/payroll/' + id + '/email', {});
    toast('Envoyé à ' + r.recipient, 'success');
  } catch (e) {
    const msg = (e && e.message) || String(e);
    if (/déjà envoyé|409|force/i.test(msg)) {
      if (confirm('Déjà envoyé. Renvoyer ?')) {
        const r = await Po('/hr/payroll/' + id + '/email', { force: true });
        toast('Renvoyé à ' + r.recipient, 'success');
      }
    } else toast(msg || 'Envoi impossible');
  }
});

/* Admin local = rôle ADMIN non global : peut changer son identifiant */
window.isLocalAdmin = function () { return !!(typeof ME !== 'undefined' && ME && ME.role === 'ADMIN' && !ME.is_global); };;
/* ==== /ext-fin.js ==== */
'use strict';
// Extensions du client (suite) : centre de rapports financiers, contrôles, validations, et paramètres réorganisés par catégories.
/* safe() est défini dans app.js (chargé avant ext-core.js, qui l'utilise) */
const cellHtml = v => typeof v == 'number' ? fmtN(v) : (typeof v == 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) ? dt(v) : esc(v ?? ''));

/* ---------- Rapports financiers ---------- */
let FIN = { kind: 'consolide', mode: 'period', from: monthFirst(), to: dayNow(), date: dayNow(), level: 'detail', flt: {} }, FDATA = {};
async function vFin() {
  const [kinds, em, pm, pr] = await Promise.all([G('/finance/kinds'), G('/employees').catch(() => []), G('/pumps').catch(() => []), G('/products').catch(() => [])]), o = (a, sel) => a.map(([v, l]) => `<option value="${v}" ${String(v) == String(sel) ? 'selected' : ''}>${esc(l)}</option>`).join(''), F = FIN.flt;
  return `<div class="card"><div class="g">
    <label>Rapport<select id="fk">${o(kinds.map(k => [k.key, k.label]), FIN.kind)}</select></label>
    <label>Type de période<select id="fmd" onchange="finMode()">${o([['period', 'Période (mouvements)'], ['date', 'Date précise (soldes à cette date)']], FIN.mode)}</select></label>
    <label class="fpp">Du<input type="date" id="ffr" value="${FIN.from}"></label><label class="fpp">Au<input type="date" id="fto" value="${FIN.to}"></label><label class="fdd" style="display:none">Date de situation<input type="date" id="fdt" value="${FIN.date}"></label>
    <label>Raccourci<select id="fqk" onchange="finQuick(this.value)">${o([['', '-'], ['today', "Aujourd'hui"], ['yday', 'Hier'], ['week', 'Cette semaine'], ['month', 'Ce mois'], ['quarter', 'Ce trimestre'], ['year', 'Cette année']], '')}</select></label>
    <label>Niveau de détail<select id="flv">${o([['detail', 'Détaillé'], ['summary', 'Synthèse']], FIN.level)}</select></label></div>
    <details style="margin-top:10px"><summary>Filtres (ventes) : employé, pompe, produit, moyen de paiement, quart</summary><div class="g" style="margin-top:8px">
    <label>Employé<select id="fe2">${o([['', 'Tous'], ...em.map(e => [e.id, e.first_name + ' ' + e.last_name])], F.employee_id)}</select></label>
    <label>Pompe<select id="fp2">${o([['', 'Toutes'], ...pm.map(p => [p.id, p.name])], F.pump_id)}</select></label>
    <label>Produit<select id="fpr">${o([['', 'Tous'], ...pr.map(p => [p.id, p.name])], F.product_id)}</select></label>
    <label>Moyen de paiement<select id="fmt">${o([['', 'Tous'], ...pmOpts()], F.method)}</select></label>
    <label>N° interne du quart<input id="fsh" type="number" value="${F.shift_id || ''}" placeholder="id du quart"></label></div></details>
    <div class="r"><button class="b2" onclick="finControls()">Contrôles et réconciliations</button><button onclick="finPreview()">Aperçu</button><button class="b2" onclick="finExport('pdf')">Exporter en PDF</button><button class="b2" onclick="finExport('xlsx')">Exporter en Excel</button></div></div><div id="finout"><p style="color:var(--m)">Choisissez un rapport puis « Aperçu ». Les chiffres proviennent uniquement des enregistrements de la base ; ils ne constituent pas un résultat comptable certifié.</p></div>`;
}
function finRead() {
  FIN.kind = $('#fk').value; FIN.mode = $('#fmd').value; FIN.from = $('#ffr').value; FIN.to = $('#fto').value; FIN.date = $('#fdt').value; FIN.level = $('#flv').value;
  FIN.flt = { employee_id: $('#fe2').value, pump_id: $('#fp2').value, product_id: $('#fpr').value, method: $('#fmt').value, shift_id: $('#fsh').value };
  const p = new URLSearchParams(FIN.mode == 'date' ? { date: FIN.date } : { from: FIN.from, to: FIN.to }); for (const [k, v] of Object.entries(FIN.flt)) if (v) p.set(k, v); return p;
}
function finMode() { const d = $('#fmd').value == 'date'; document.querySelectorAll('.fpp').forEach(x => x.style.display = d ? 'none' : ''); document.querySelectorAll('.fdd').forEach(x => x.style.display = d ? '' : 'none'); }
function finQuick(v) {
  if (!v) return; const n = new Date(), t = new Date(n.getFullYear(), n.getMonth(), n.getDate()), iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); let a = t, b = t;
  if (v == 'yday') a = b = new Date(t - 864e5); else if (v == 'week') a = new Date(t - ((t.getDay() + 6) % 7) * 864e5); else if (v == 'month') a = new Date(n.getFullYear(), n.getMonth(), 1); else if (v == 'quarter') a = new Date(n.getFullYear(), Math.floor(n.getMonth() / 3) * 3, 1); else if (v == 'year') a = new Date(n.getFullYear(), 0, 1);
  $('#fmd').value = 'period'; finMode(); $('#ffr').value = iso(a); $('#fto').value = iso(b);
}
function renderSection(s) {
  if (s.type == 'kpis') return `<h3>${esc(s.title || '')}</h3><div class="cards">${s.items.map(k => card(esc(k.label), typeof k.value == 'number' ? f(k.value) : esc(k.value), esc(k.note || ''))).join('')}</div>`;
  if (s.type == 'kv') return (s.title ? `<h3>${esc(s.title)}</h3>` : '') + `<div class="card">${kvh(s.rows.map(([k, v]) => [esc(k), cellHtml(v)]))}</div>`;
  if (s.type == 'text') return (s.title ? `<h3>${esc(s.title)}</h3>` : '') + `<div class="warn">${esc(s.text).replace(/\n/g, '<br>')}</div>`;
  const tot = s.sumCols?.length && s.rows.length ? s.head.map((_, i) => i == 0 ? '<b>Total</b>' : s.sumCols.includes(i) ? `<b>${fmtN(fl(s.rows.reduce((a, r) => a + (+r[i] || 0), 0)))}</b>` : '') : null;
  return `<h3>${esc(s.title || '')}</h3>` + T(s.head.map(esc), [...s.rows.map(r => r.map(cellHtml)), ...(tot ? [tot] : [])]) + (s.notes || []).map(n => `<div class="warn">${esc(n)}</div>`).join('');
}
const finPreview = safe(async () => {
  const q = finRead(), [sit, rep] = await Promise.all([G('/finance/situation?' + q), G(`/finance/report?kind=${FIN.kind}&format=json&level=${FIN.level}&${q}`)]); FDATA = { sit, rep };
  const al = sit.alerts.length ? `<div class="warn err"><b>Alertes</b><br>${sit.alerts.slice(0, 15).map(esc).join('<br>')}</div>` : '';
  $('#finout').innerHTML = `<h2>${esc(rep.title)}</h2><p style="color:var(--m)">${FIN.mode == 'date' ? 'Situation au ' + FIN.date : 'Période du ' + FIN.from + ' au ' + FIN.to}${rep.notes.length ? '' : ''} · Contrôles : ${sit.controls_summary.ok} conformes, ${sit.controls_summary.ecart} écart(s), ${sit.controls_summary.info} à traiter</p>` + rep.notes.map(n => `<div class="warn">${esc(n)}</div>`).join('') + al + (rep.sections.some(s => s.type == 'kpis') ? '' : `<div class="cards">${sit.kpis.slice(0, 6).map(k => card(esc(k.label), typeof k.value == 'number' ? f(k.value) : esc(k.value), esc(k.note))).join('')}</div>`) + rep.sections.map(renderSection).join('') + valPanel();
});
const finControls = safe(async () => {
  const q = finRead(), ls = await G('/finance/controls?' + q);
  $('#finout').innerHTML = '<h2>Contrôles et réconciliations</h2>' + T(['Contrôle', 'Modules', 'Attendu', 'Constaté', 'Écart', 'Statut', 'Action recommandée'], ls.map(c => [esc(c.label), esc(c.modules || ''), c.expected ?? '', c.actual ?? '', c.diff ?? '', `<span class="tag ${c.status == 'ok' ? '' : 'x'}">${c.status == 'ok' ? 'Conforme' : c.status == 'ecart' ? 'ÉCART' : 'À traiter'}</span>`, esc(c.action || c.note || '')])) + '<div class="warn">Aucune anomalie financière n\'est corrigée automatiquement : toute correction passe par une opération autorisée et tracée.</div>';
});
const finExport = safe(async fmt => { const q = finRead(); q.set('kind', FIN.kind); q.set('format', fmt); q.set('level', FIN.level); await dlFile('/finance/report?' + q, `${FIN.kind}-${FIN.mode == 'date' ? FIN.date : FIN.to}`); });
const valPanel = () => `<h3>Validation du rapport</h3><div class="card"><div class="g"><label>Rôle<select id="vr"><option>Préparé par</option><option>Vérifié par</option><option>Approuvé par</option></select></label><label>Action<select id="vs"><option value="prepare">Préparé</option><option value="verifie">Vérifié</option><option value="approuve">Approuvé</option><option value="conteste">Contesté</option></select></label><label>Commentaire (obligatoire si contesté)<input id="vc"></label></div><div class="r"><button onclick="finValidate()">Enregistrer ma validation</button></div><p style="color:var(--m)">La validation enregistre votre identité authentifiée, la date et l'action ; elle apparaît sur le PDF exporté. Les rôles non validés restent à signer à la main.</p></div>`;
const finValidate = safe(async () => { const q = finRead(), p = Object.fromEntries(q), from = p.date || p.from, to = p.date || p.to; await Po('/finance/validations', { report_key: FIN.kind, from, to, role_label: $('#vr').value, status: $('#vs').value, comment: $('#vc').value || undefined }); toast('Validation enregistrée'); });

/* ---------- Paramètres : navigation par catégories ---------- */
let SEC = 'gen', SET = {};
const SECS = [['gen', 'Général', 'settings.edit', 'Station, logo, devise'], ['ident', "Identité de l'application", 'appearance.manage|settings.edit|user.manage', 'Nom, slogan, logo'], ['app', 'Apparence', 'appearance.manage', 'Thème et couleurs'], ['sec', 'Utilisateurs et sécurité', 'user.manage', 'Comptes, rôles, sessions'], ['exp', 'Exploitation', 'settings.edit', 'Carburant, quarts, ventes'], ['fin', 'Finances', 'settings.edit|money.manage', 'Paiements, banques, mobile money'], ['rh', 'Gestion RH', 'hr.manage', 'Règles de paie'], ['doc', 'Rapports et documents', 'appearance.manage', 'Pied de page, mentions'], ['sig', 'Signature', 'appearance.manage|settings.edit', 'Manuscrite ou image, activation'], ['data', 'Données et maintenance', 'user.manage', 'Sauvegardes, informations']];
const check = (id, v, label) => `<label style="flex-direction:row;align-items:center;gap:8px;color:var(--t)"><input type="checkbox" id="${id}" ${v ? 'checked' : ''} style="width:auto"> ${label}</label>`;
async function vParamHub() {
  const vis = SECS.filter(s => (ME.is_global ? s[0] != 'sig' : !['ident', 'data'].includes(s[0])) && can(s[2])); if (!vis.find(s => s[0] == SEC)) SEC = vis[0][0];
  SET = await G('/settings').catch(() => ({}));
  const body = await SEC_FN[SEC]();
  return `<div class="split"><div class="side card">${vis.map(s => `<a class="${s[0] == SEC ? 'on' : ''}" onclick="SEC='${s[0]}';go('param')">${s[1]}<br><small style="font-weight:400;color:var(--m)">${s[3]}</small></a>`).join('')}</div><div class="grow">${body}</div></div>`;
}
const SEC_FN = {
  async gen() { const s = AP.station; return `<h2 style="margin-top:0">Général</h2><p style="color:var(--m);font-size:13px;margin:0 0 8px">Le nom officiel, le slogan, l'adresse et le logo ci-dessous sont ceux de <b>votre station</b> : ils s'affichent en haut de l'écran et sur vos documents. Ils sont indépendants du nom et du logo du site (Manager Pro), gérés par l'administrateur principal.</p><div class="card"><div class="split"><div>${av('stations', SID, s.has_logo, s.name, true)}<br><small style="color:var(--m)">Logo (cliquer)</small>${can('appearance.manage') ? `<br><br><small style="color:var(--m)">Le grand bandeau du tableau de bord se modifie dans <a onclick="openBannerSettings()" style="cursor:pointer;text-decoration:underline">Paramètres → Apparence</a>.</small>` : ''}</div><div class="grow g"><label>Nom officiel de la station<input id="g_name" value="${esc(s.name)}" maxlength="80"></label><label>Slogan de la station<input id="g_tagline" value="${esc(s.tagline)}" maxlength="120" placeholder="ex. Votre carburant, notre engagement"></label><label>Adresse<input id="g_address" value="${esc(s.address)}"></label><label>Latitude<input id="g_lat" inputmode="decimal" placeholder="ex. 12.6392" value="${esc(s.latitude ?? '')}"></label><label>Longitude<input id="g_lng" inputmode="decimal" placeholder="ex. -7.9981" value="${esc(s.longitude ?? '')}"></label><small style="color:var(--m)">Coordonnées GPS décimales de la station (clic droit sur Google Maps → copier les coordonnées). Elles positionnent la station sur la <a onclick="go('carte')" style="cursor:pointer;text-decoration:underline">carte</a>. Laissez les deux champs vides pour ne pas localiser la station.</small><label>Téléphone<input id="g_phone" value="${esc(s.phone)}"></label><label>Email<input id="g_email" value="${esc(s.email)}"></label><label>Devise<input id="g_currency" value="${esc(s.currency)}" maxlength="4"></label><label>Numéro fiscal<input id="g_tax_id" value="${esc(s.tax_id)}"></label></div></div><div class="r"><button onclick="saveGen()">Enregistrer</button></div></div>${ME.is_global && can('user.manage') ? `<div class="bar"><button class="b2" onclick="newStation()">Ajouter une station</button></div>` : ''}<p style="color:var(--m)">La langue et les formats sont le français (dates JJ/MM/AAAA, nombres à l'espace) ; l'heure est celle de l'appareil.</p>`; },
  async app() {
    const t = { ...AP.theme }, sw = ['#0a6b5c', '#0b5fa5', '#3f51b5', '#8e2b3a', '#b45309', '#334155'];
    const bs = AP.station || {};
    const bannerCard = ME.is_global ? '' : `<div class="card" id="a_banner"><h3 style="margin-top:0">Bandeau d'accueil</h3><p style="color:var(--m);font-size:13px;margin:0 0 10px">Le grand bandeau affiché tout en haut du tableau de bord : photo de couverture, titre, slogan, position et couleur du texte. Il ne se modifie qu'ici.</p><button type="button" onclick="openBannerDialog()">🖼 Personnaliser le bandeau</button>${bs.banner_legibility === 'warn' && bs.has_banner ? '<p style="color:#8a5a00;font-weight:700;margin:10px 0 0">⚠ Le nom est difficile à lire sur la photo actuelle</p>' : ''}</div>`;
    return `<h2 style="margin-top:0">Apparence</h2>${bannerCard}<div class="card"><div class="g"><label>Thème<select id="a_mode" onchange="prevTheme()"><option value="light" ${t.mode == 'light' ? 'selected' : ''}>Clair</option><option value="dark" ${t.mode == 'dark' ? 'selected' : ''}>Sombre</option></select></label>
      <label>Couleur principale personnalisée<input type="color" id="a_pri" value="${t.primary}" onchange="prevTheme()"></label><label>Couleur secondaire (textes discrets)<input type="color" id="a_sec" value="${t.secondary}" onchange="prevTheme()"></label></div>
      <p>Palettes : ${sw.map(c => `<span class="sw ${c == t.primary ? 'on' : ''}" style="background:${c}" onclick="$('#a_pri').value='${c}';prevTheme()"></span>`).join('')}</p>
      <div class="card" id="a_prev"></div><div class="r"><button class="b2" onclick="resetTheme()">Réinitialiser</button><button class="b2" onclick="applyAppearance().then(()=>go('param'))">Annuler l'aperçu</button><button onclick="saveTheme()">Enregistrer</button></div></div>
      <div class="warn">Les couleurs des alertes (rouge, orange) et le fonctionnement ne changent pas. Les boutons gardent un texte lisible quelle que soit la couleur choisie.</div>`;
  },
  async sec() {
    const [roles, users] = await Promise.all([G('/admin/roles'), vParam()]);
    return `<h2 style="margin-top:0">Utilisateurs et sécurité</h2>${users}<h3>Rôles et permissions</h3>` + T(['Rôle', 'Permissions'], roles.map(r => [esc(r.label), r.permissions.map(p => `<span class="tag">${esc(p)}</span>`).join(' ') || '-'])) + `<div class="card"><b>Sessions et mots de passe</b><p>Sessions de 12 h révocables ; connexion temporairement bloquée après 5 échecs depuis la même adresse (déblocage possible par un administrateur) ; mots de passe chiffrés (bcrypt) de 8 caractères minimum.</p><div class="bar"><button class="b2" onclick="chgPwd()">Changer mon mot de passe</button><button class="b2" onclick="go('audit')">Ouvrir le journal d'audit</button></div></div>`;
  },
  async exp() { return `<h2 style="margin-top:0">Exploitation</h2><div class="card"><div class="g"><label>Tolérance d'écart de stock carburant (litres)<input id="x_tol" type="number" step="any" value="${SET.tolerance_fuel_liters}"></label>
    <label>Tolérance d'écart de cuve (% des litres pompés)<input id="x_ttol" type="number" step="0.05" min="0.05" max="10" value="${SET.tank_tolerance_pct}"></label>
    <label>Clôture du quart et écart de cuve<select id="x_tblock"><option value="off"${SET.tank_close_block == 'off' ? ' selected' : ''}>Ne jamais bloquer (alerte seulement)</option><option value="critical"${SET.tank_close_block == 'critical' ? ' selected' : ''}>Justification obligatoire si écart critique</option><option value="warning"${SET.tank_close_block == 'warning' ? ' selected' : ''}>Justification obligatoire dès l'avertissement</option></select></label>
    <label>Écarts répétés : fenêtre (jours)<input id="x_rdays" type="number" step="1" min="7" max="365" value="${SET.gap_recurrence_days}"></label>
    <label>Écarts répétés : nombre de quarts avec écart<input id="x_rmin" type="number" step="1" min="2" max="50" value="${SET.gap_recurrence_min}"></label></div>${check('x_amt', SET.fuel_amount_entry_allowed, "Autoriser la saisie des ventes de carburant par montant (chiffre d'affaires)")}<div class="r"><button onclick="saveExp()">Enregistrer</button></div></div><div class="bar"><button class="b2" onclick="go('pompes')">Pompes et compteurs</button><button class="b2" onclick="go('prod')">Produits et prix</button><button class="b2" onclick="go('quart')">Quarts de service</button></div><p style="color:var(--m)">Les règles de vente sont appliquées par le serveur : prix lus en base, stock vérifié, quart ouvert obligatoire.</p>`; },
  async fin() {
    const accs = await G('/money/accounts').catch(() => []);
    const recent = await G('/money/recent?limit=15').catch(() => ({ statements: [], deposits: [], transfers: [], movements: [] }));
    const m = SET.payment_methods || [];
    // Seuls les comptes actifs sont proposés. Un compte déjà rattaché reste affiché même si inactif, pour ne jamais changer la valeur en silence.
    const opts = a => `<option value="">Aucun (non suivi)</option>${accs.filter(x => x.active || x.id == a).map(x => `<option value="${x.id}" ${x.id == a ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}`;
    const empty = msg => `<p style="color:var(--m);font-size:13px;margin:6px 0">${esc(msg)}</p>`;
    const stmts = (recent.statements || []).length
      ? T(['Date relevé', 'Compte', 'Solde relevé', 'Note', 'Saisi le'], recent.statements.map(x => [
          x.statement_date, esc(x.account_name), f(x.balance), esc(x.note || '—'), esc(x.created_at || '') + (x.login ? ' · ' + esc(x.login) : '')
        ]))
      : empty('Aucun relevé saisi pour le moment.');
    const deps = (recent.deposits || []).length
      ? T(['Date', 'Compte', 'Montant', 'Libellé', 'Saisi le'], recent.deposits.map(x => [
          x.moved_on, esc(x.account_name), f(x.amount), esc(x.label || ''), esc(x.created_at || '')
        ]))
      : empty('Aucune remise en banque enregistrée.');
    const xfers = (recent.transfers || []).length
      ? T(['Date', 'Compte', 'Sens', 'Montant', 'Libellé', 'Réf.'], recent.transfers.map(x => [
          x.moved_on, esc(x.account_name),
          x.kind === 'transfert_sortant' ? 'Sortant' : 'Entrant',
          f(x.amount), esc(x.label || ''), esc(x.reference || '—')
        ]))
      : empty('Aucun transfert entre comptes.');
    const moves = (recent.movements || []).length
      ? T(['Date', 'Compte', 'Nature', 'Montant', 'Libellé'], recent.movements.map(x => [
          x.moved_on, esc(x.account_name), esc(x.kind), f(x.amount), esc(x.label || '')
        ]))
      : empty('Aucun mouvement sur les comptes.');
    return `<h2 style="margin-top:0">Finances</h2><h3>Moyens de paiement</h3>` + T(['Code', 'Libellé', 'Nature', 'Compte rattaché', 'Actif'], m.map(x => [esc(x.code), esc(x.label), x.kind, ['banque', 'mobile_money', 'carte', 'autre'].includes(x.kind) ? `<select onchange="mapMethod('${x.code}',this.value)">${opts(x.account_id)}</select>` : '-', x.code == 'especes' ? 'oui' : `<input type="checkbox" ${x.active ? 'checked' : ''} onchange="actMethod('${x.code}',this.checked)">`])) + `<div class="bar"><button class="b2" onclick="newMethod()">Ajouter un moyen de paiement</button></div>
      <h3>Comptes bancaires et Mobile Money</h3>` + T(['Compte', 'Nature', 'Fournisseur / réf.', 'Solde théorique'], accs.map(a => [esc(a.name), a.kind, esc(a.provider || a.account_ref || ''), f(a.balance)])) + `<div class="bar">${can('money.manage') ? `<button onclick="newAcc()">Nouveau compte</button><button class="b2" onclick="newMove()">Mouvement</button><button class="b2" onclick="newDeposit()">Remise en banque depuis la caisse</button><button class="b2" onclick="newTransfer()">Transfert entre comptes</button><button class="b2" onclick="newStmt()">Saisir un relevé</button>` : ''}</div>
      <h4 style="margin:18px 0 6px">Derniers relevés (rapprochement)</h4>${stmts}
      <h4 style="margin:18px 0 6px">Remises en banque (sortie de caisse)</h4>${deps}
      <h4 style="margin:18px 0 6px">Transferts entre comptes</h4>${xfers}
      <h4 style="margin:18px 0 6px">Mouvements sur les comptes</h4>${moves}
      <h3>Règles financières</h3><div class="card"><label>Catégories de charges (une par ligne)<textarea id="f_cat" rows="8">${esc((SET.expense_categories || []).join('\n'))}</textarea></label>${check('f_cmp', SET.accounting_complete, "Déclarer la comptabilité complète (charges, amortissements, impôts) : autorise l'affichage d'un résultat net")}<div class="r"><button onclick="saveFin()">Enregistrer</button></div></div>`;
  },
  async rh() {
    const r = SET.payroll_rules || {}, ff = r.feature_flags || {};
    const items = await G('/hr/payroll-items/to-confirm').catch(() => ({ count: 0, items: [] }));
    const secMode = r.security_mode || 'strict';
    return `<h2 style="margin-top:0">Gestion RH & Paie</h2>
<div class="card"><b>Règles de retenue (existantes)</b>
${check('r_all', r.allow_debt_deduction, 'Autoriser la déduction des dettes sur salaire')}
<div class="g"><label>Plafond de retenue de dettes (% du net avant dettes)<input id="r_pct" type="number" value="${r.max_debt_deduction_pct ?? 100}"></label>
<label>Mode sécurité paie<select id="r_sec"><option value="strict" ${secMode==='strict'?'selected':''}>STRICT (recommandé)</option><option value="avertissement" ${secMode==='avertissement'?'selected':''}>Avertissement</option><option value="simulation" ${secMode==='simulation'?'selected':''}>Simulation seule</option></select></label>
</div>
<div class="r"><button onclick="saveRh()">Enregistrer</button></div></div>
<div class="card" style="margin-top:12px"><b>Feature flags réglementaires</b>
<p style="color:var(--m);font-size:13px;margin:6px 0 10px">Tous désactivés par défaut. Aucun calcul AMO / INPS / ITS / charges patronales tant que le flag reste OFF.</p>
<div class="g">
<label>AMO <span class="tag ${ff.payroll_amo_enabled?'ok':'x'}">${ff.payroll_amo_enabled?'ON':'OFF'}</span></label>
<label>INPS <span class="tag ${ff.payroll_inps_enabled?'ok':'x'}">${ff.payroll_inps_enabled?'ON':'OFF'}</span></label>
<label>ITS <span class="tag ${ff.payroll_its_enabled?'ok':'x'}">${ff.payroll_its_enabled?'ON':'OFF'}</span></label>
<label>Charges patronales <span class="tag ${ff.payroll_employer_charges_enabled?'ok':'x'}">${ff.payroll_employer_charges_enabled?'ON':'OFF'}</span></label>
</div>
<p style="color:var(--m);font-size:12px;margin-top:8px">Activation progressive : 1) Confirmer juridiquement 2) Activer la branche/barème 3) Passer le flag correspondant à true.</p></div>
<div class="card" style="margin-top:12px"><b>Barèmes ITS</b>
<p style="color:var(--m);font-size:13px">Le moteur ITS est installé. Aucun barème n'est actif par défaut. Les barèmes se gèrent via l'API <code>/hr/its-brackets</code>.</p>
</div>
<div class="card" style="margin-top:12px"><b>Branches INPS</b>
<p style="color:var(--m);font-size:13px">Moteur INPS installé (retraite, PF, AT/MP…). Aucune branche active par défaut. API : <code>/hr/inps-branches</code>.</p>
</div>
<div class="card" style="margin-top:12px"><b>Branches AMO (CANAM)</b>
<p style="color:var(--m);font-size:13px">Moteur AMO installé (salarié + employeur). Taux indicatifs 3,06 % / 3,50 % en structure, à confirmer. Aucune branche active par défaut. API : <code>/hr/amo-branches</code>.</p>
</div>
<div class="card" style="margin-top:12px"><b>Charges patronales (autres)</b>
<p style="color:var(--m);font-size:13px">ANPE, CFCE et contributions configurables. Taux à 0, à confirmer. <b>Jamais déduites du net salarié</b> — uniquement coût employeur. API : <code>/hr/employer-charges</code>.</p>
</div>
<div class="card" style="margin-top:12px"><b>⚠️ Rubriques à confirmer</b>
<p style="margin:6px 0">${items.count || 0} rubrique(s) en statut « À confirmer ». Elles ne produisent <b>aucun calcul</b>.</p>
${items.count ? T(['Code','Libellé','Type','Juridique','Technique','Source'], (items.items||[]).slice(0,25).map(x => [esc(x.code), esc(x.label), x.item_type, `<span class="tag x">${esc(x.legal_status)}</span>`, esc(x.technical_status), esc(x.source_org||'')])) : '<p style="color:var(--m)">Aucune (appliquez la migration 005).</p>'}
</div>
<div class="warn">Le logiciel ne présume ni la légalité ni l'applicabilité d'une retenue. Toute rubrique incertaine reste désactivée.</div>
<div class="bar"><button class="b2" onclick="go('rh')">Écarts, dettes, bulletins</button><button class="b2" onclick="go('emp')">Employés</button></div>`;
  },

  async doc() { const f = SET.footer || {}; return `<h2 style="margin-top:0">Rapports et documents</h2><div class="card"><div class="g"><label>Texte du pied de page<input id="d_text" value="${esc(f.text)}" maxlength="200"></label><label>Mention de copyright (vide : automatique)<input id="d_copy" value="${esc(f.copyright)}" maxlength="200"></label><label>Texte de la mention publicitaire<input id="d_ad" value="${esc(f.ad_text)}" maxlength="120"></label></div>${check('d_sc', f.show_copyright !== false, 'Afficher la mention de propriété / copyright')}${check('d_sa', f.show_ad, 'Afficher la mention publicitaire dans le site et les documents')}<h4>Prévisualisation</h4><div class="card" id="d_prev"></div><div class="r"><button class="b2" onclick="resetFooter()">Réinitialiser</button><button onclick="saveFooter()">Enregistrer</button></div></div><p style="color:var(--m)">Le pied de page, le logo et les coordonnées de la station figurent sur tous les PDF et Excel exportés. La mention publicitaire n'apparaît que si elle est activée.</p>`; },
  async data() {
    if (!ME.is_global) return '';
    const [bk, info, maintenance, platform] = await Promise.all([
      G('/admin/backups').catch(() => []),
      G('/admin/info').catch(() => ({ migrations: [] })),
      G('/admin/maintenance/backup-status').catch(() => ({ backups: [], logs: [], restore_enabled: false, global_reset_enabled: false, email_configured: false })),
      G('/admin/maintenance/platform-backup-history').catch(() => ({backups:[],logs:[]}))
    ]);
    const logs = maintenance.logs || [];
    return `<h2 style="margin-top:0">Maintenance de la plateforme</h2>
      <div class="card"><h3>Sauvegardes</h3><p>Une sauvegarde réelle de la base doit être confirmée dans l'historique avant toute restauration ou réinitialisation.</p>
      <div class="bar"><button onclick="doBackup()">Créer une sauvegarde maintenant</button><button class="b2" onclick="refreshMaintenance()">Actualiser l'historique</button></div>
      <p>${maintenance.email_configured ? 'Email serveur configuré' : 'Email serveur non configuré'} · Pièce jointe : ${maintenance.email_attachment_enabled ? 'activée' : 'désactivée'} · Restauration : ${maintenance.restore_enabled ? 'activée' : 'désactivée'} · Réinitialisation : ${maintenance.global_reset_enabled ? 'activée' : 'désactivée'}</p>
      <h4>Historique des sauvegardes et résultats</h4>${T(['Date','Opération / résultat','Fichier','Taille',''], logs.map(x => [dt(x.finished_at || x.started_at), `<span class="tag ${x.status === 'ok' ? '' : 'x'}">${esc(x.status === 'ok' ? 'Réussie' : x.status === 'failed' ? 'Échec' : 'En cours')}</span><br>${esc(x.kind || '')}${x.error_message ? '<br>'+esc(x.error_message) : ''}${x.email_sent ? '<br>Email de confirmation envoyé' : (x.email_error ? '<br>Email en échec : '+esc(x.email_error) : '')}`, esc(x.file_name || '-'), x.file_size ? Math.round(x.file_size/1024)+' Ko' : '-', x.file_name && /^[a-zA-Z0-9_.-]+\.sql\.gz$/.test(x.file_name) ? `<button class="b2" onclick="dlFile('/admin/backups/${encodeURIComponent(x.file_name)}',${jsArg(x.file_name)})">Télécharger</button>` : '-']))}
      <h4>Fichiers de sauvegarde disponibles</h4>${T(['Fichier','Date','Taille',''], bk.map(b => [esc(b.name), dt(b.created_at), Math.round(b.size / 1024) + ' Ko', `<button class="b2" onclick="dlFile('/admin/backups/${encodeURIComponent(b.name)}',${jsArg(b.name)})">Télécharger</button>`]))}</div>
      <div class="card"><h3>Restaurer une sauvegarde complète</h3><div class="warn err">Cette opération remplace le schéma public et les données de la base entière. Elle ne restaure pas uniquement un client. Utilisez une base de test avant la production.</div>
      ${maintenance.restore_enabled ? `<label>Fichier .sql.gz<input type="file" id="maint_restore_file" accept=".gz,application/gzip,application/x-gzip"></label><label>Mot de passe Super Admin<input type="password" id="maint_restore_password" autocomplete="current-password"></label><div class="r"><button class="b2" onclick="restoreMaintenance()">Confirmer la restauration</button></div>` : '<p>Fonction désactivée par défaut. Activez RESTORE_ENABLED=1 seulement après avoir testé la procédure et vérifié la sauvegarde.</p>'}</div>
      <div class="card"><h3>Réinitialisation globale</h3><div class="warn err">Suspendue par sécurité : le cahier des charges A5 interdit de toucher aux données opérationnelles des clients. La procédure précédente pouvait les effacer. Utilisez A4 pour réinitialiser un client ; la réinitialisation limitée aux seules données plateforme sera réactivée après validation de son périmètre.</div>
      ${maintenance.global_reset_enabled ? `<label>Confirmation exacte : SUPPRIMER TOUTES LES DONNEES<input id="maint_reset_confirmation" autocomplete="off"></label><label>Mot de passe Super Admin<input type="password" id="maint_reset_password" autocomplete="current-password"></label><div class="r"><button class="danger" onclick="resetMaintenance()">Réinitialiser toutes les données</button></div>` : '<p>Fonction suspendue par sécurité : ne pas activer RESET_GLOBAL_ENABLED. Le périmètre plateforme-only doit être défini et testé avant réactivation.</p>'}</div>
      <div class="card"><h3>Sauvegarde propre au Super Admin / plateforme</h3><p>Cette sauvegarde est distincte des archives clients : elle contient uniquement le compte Super Admin et les paramètres globaux compatibles. Elle ne contient pas les ventes, stocks, employés ou finances des clients.</p><div class="bar"><button onclick="createPlatformBackup()">Créer une sauvegarde plateforme</button><button class="b2" onclick="refreshPlatformBackups()">Actualiser</button></div>${T(['Date','Fichier','Taille',''],(platform.backups||[]).map(b=>[dt(b.created_at),esc(b.name),Math.round(b.size/1024)+' Ko',`<button class="b2" onclick="downloadPlatformBackup('${b.name}')">Télécharger</button>`]))}<h4>Historique de la plateforme</h4>${T(['Date','Résultat','Opération','Fichier / erreur'],(platform.logs||[]).map(x=>[dt(x.finished_at||x.started_at),`<span class="tag ${x.status==='ok'?'':'x'}">${esc(x.status)}</span>`,esc(x.kind),esc(x.file_name||x.error_message||'—')]))}${maintenance.platform_restore_enabled?`<label>Restaurer les paramètres plateforme (.json.gz)<input id="platform_restore_file" type="file" accept=".gz,application/gzip"></label><label>Mot de passe Super Admin<input id="platform_restore_password" type="password" autocomplete="current-password"></label><button class="b2" onclick="restorePlatformBackup()">Restaurer les paramètres plateforme</button>`:'<p>Restauration plateforme désactivée par sécurité (PLATFORM_RESTORE_ENABLED=0).</p>'}</div>
      <h3>Informations techniques</h3><div class="card">${kvh([['Serveur Node.js', esc(info.node)], ['PostgreSQL', esc(info.postgres)], ['Durée de fonctionnement', Math.round((info.uptime_s || 0) / 60) + ' min'], ['Sauvegarde automatique', info.backup_auto ? 'activée' : 'désactivée'], ['Email', info.mail_configured ? 'configuré' : 'non configuré']])}</div><h3>Historique des migrations</h3>${T(['Migration','Appliquée le'], (info.migrations || []).map(m => [esc(m.name), dt(m.applied_at)]))}`;
  },
};
window.refreshMaintenance = safe(async () => { SEC = 'data'; await go('param'); toast('Historique de maintenance actualisé.'); });
window.restoreMaintenance = safe(async () => {
  if (!ME.is_global) throw new Error('Réservé au Super Admin.');
  const file = $('#maint_restore_file')?.files?.[0], password = $('#maint_restore_password')?.value || '';
  if (!file || !password) throw new Error('Sélectionnez un fichier .sql.gz et saisissez le mot de passe Super Admin.');
  if (!file.name.toLowerCase().endsWith('.gz')) throw new Error('Le fichier doit être une sauvegarde .sql.gz.');
  if (!confirm('ATTENTION : cette restauration remplace toute la base. Une sauvegarde de sécurité sera créée avant. Continuer ?')) return;
  const r = await fetch('/api/admin/maintenance/restore', { method: 'POST', headers: { 'Content-Type': 'application/gzip', 'X-SuperAdmin-Password': password, ...(TK && { Authorization: 'Bearer ' + TK }) }, body: file });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Restauration échouée.');
  toast('Restauration terminée. Reconnectez-vous.', 'success'); clearSession(); showLogin();
});
window.resetMaintenance = safe(async () => {
  if (!ME.is_global) throw new Error('Réservé au Super Admin.');
  const confirmation = $('#maint_reset_confirmation')?.value || '', superadmin_password = $('#maint_reset_password')?.value || '';
  if (confirmation !== 'SUPPRIMER TOUTES LES DONNEES' || !superadmin_password) throw new Error('Saisissez la confirmation exacte et le mot de passe Super Admin.');
  if (!confirm('DERNIER AVERTISSEMENT : les données opérationnelles de TOUTES les stations seront supprimées après sauvegarde. Continuer ?')) return;
  const out = await Po('/admin/maintenance/reset-global', { confirmation, superadmin_password });
  toast('Réinitialisation terminée. Sauvegarde préalable : ' + out.backup, 'success'); clearSession(); showLogin();
});
const sset = async (key, value, ok = 'Paramètres enregistrés') => { await api('PUT', '/settings/' + key, { value }); toast(ok); };
const nul = id => $('#' + id).value.trim() || null;
window.newStation = () => form('Nouvelle station', [['name', 'Nom de la station'], ['address', 'Adresse'], ['phone', 'Téléphone'], ['currency', 'Devise']], { currency: 'FCFA' }, async d => { const s = await Po('/stations', { name: d.name, address: d.address || undefined, phone: d.phone || undefined, currency: d.currency }); closeM(); toast('Station créée : ' + s.name); await chSt(s.id); });
window.saveGen = safe(async () => { await api('PATCH', '/stations/current', { name: $('#g_name').value, tagline: nul('g_tagline'), address: nul('g_address'), latitude: nul('g_lat'), longitude: nul('g_lng'), phone: nul('g_phone'), email: nul('g_email'), currency: $('#g_currency').value, tax_id: nul('g_tax_id') }); toast('Informations enregistrées'); await applyAppearance(); go('param'); });
window.prevTheme = () => { const t = { mode: $('#a_mode').value, primary: $('#a_pri').value, secondary: $('#a_sec').value }; paint(t); document.querySelectorAll('.sw').forEach(s => s.classList.toggle('on', s.style.background && rgbHex(s.style.background) == t.primary)); $('#a_prev').innerHTML = `<b>Aperçu</b><p><button>Bouton principal</button> <button class="b2">Secondaire</button> <span class="tag">actif</span> <span class="tag x">alerte</span></p><p style="color:var(--m)">Texte discret (couleur secondaire)</p>${lum(t.primary) > .75 ? '<div class="warn err">Couleur trop claire : lisibilité insuffisante, elle sera refusée.</div>' : ''}`; };
const rgbHex = c => { const m = c.match(/\d+/g); return m && m.length >= 3 ? '#' + m.slice(0, 3).map(x => (+x).toString(16).padStart(2, '0')).join('') : c; };
window.saveTheme = safe(async () => { const t = { mode: $('#a_mode').value, primary: $('#a_pri').value, secondary: $('#a_sec').value }; if (lum(t.primary) > .75) throw new Error('Couleur principale trop claire : lisibilité insuffisante'); await sset('theme', t, 'Thème enregistré pour toute la station'); await applyAppearance(); });
window.resetTheme = () => ask('Revenir au thème par défaut ?', async () => { await Po('/settings/reset/theme'); await applyAppearance(); toast('Thème par défaut rétabli'); go('param'); });
window.saveExp = safe(async () => { await sset('tolerance_fuel_liters', parseFloat($('#x_tol').value) || 0); await sset('fuel_amount_entry_allowed', $('#x_amt').checked); await sset('tank_tolerance_pct', parseFloat($('#x_ttol').value) || 0.5); await sset('tank_close_block', $('#x_tblock').value); await sset('gap_recurrence_days', parseInt($('#x_rdays').value, 10) || 30); await sset('gap_recurrence_min', parseInt($('#x_rmin').value, 10) || 3); await applyAppearance(); });
window.saveRh = safe(async () => { const cur = SET.payroll_rules || {}; await sset('payroll_rules', { ...cur, allow_debt_deduction: $('#r_all').checked, max_debt_deduction_pct: parseFloat($('#r_pct').value) || 0, security_mode: ($('#r_sec') && $('#r_sec').value) || cur.security_mode || 'strict' }); toast('Règles RH enregistrées', 'success'); });
window.saveFin = safe(async () => { await sset('expense_categories', $('#f_cat').value.split('\n').map(x => x.trim()).filter(Boolean)); await sset('accounting_complete', $('#f_cmp').checked); await applyAppearance(); });
const footVal = () => ({ text: $('#d_text').value, copyright: $('#d_copy').value, show_copyright: $('#d_sc').checked, show_ad: $('#d_sa').checked, ad_text: $('#d_ad').value || 'Salon Informatique Log — 70 76 84 94' });
window.prevFooter = () => { const f = footVal(), s = AP.station, parts = [f.text, f.show_copyright ? (f.copyright || `© ${new Date().getFullYear()} ${s.name}`) : ''].filter(Boolean); $('#d_prev').innerHTML = `<div id="ft" style="margin:0;border:0;padding:0">${parts.length ? `<div>${parts.map(esc).join(' · ')}</div>` : ''}${f.show_ad ? `<div class="ad">${esc(f.ad_text)}</div>` : '<small>(mention publicitaire désactivée)</small>'}</div>`; };
window.saveFooter = safe(async () => { await sset('footer', footVal(), 'Pied de page enregistré'); await applyAppearance(); });
window.resetFooter = () => ask('Réinitialiser le pied de page ?', async () => { await Po('/settings/reset/footer'); await applyAppearance(); go('param'); });
window.mapMethod = safe(async (code, v) => { await api('PUT', '/money/methods/' + code, { account_id: v ? +v : null }); toast('Moyen de paiement rattaché'); await applyAppearance(); });
window.actMethod = safe(async (code, v) => { await api('PUT', '/money/methods/' + code, { active: v }); await applyAppearance(); toast(v ? 'Moyen activé' : 'Moyen désactivé'); });
window.newMethod = () => form('Nouveau moyen de paiement', [['code', 'Code (minuscules, ex. moov_money)'], ['label', 'Libellé'], ['kind', 'Nature', 's', ['mobile_money', 'banque', 'carte', 'autre']]], {}, async d => { await Po('/money/methods', d); await applyAppearance(); closeM(); go('param'); });
window.newAcc = () => form('Nouveau compte', [['kind', 'Nature', 's', [['banque', 'Compte bancaire'], ['mobile_money', 'Portefeuille Mobile Money']]], ['name', 'Libellé du compte'], ['provider', 'Banque / opérateur (Orange Money, Wave…)'], ['account_ref', 'Référence autorisée (ex. 4 derniers chiffres)'], ['opening_balance', "Solde d'ouverture", 'number'], ['opening_date', "Date d'ouverture", 'date']], { opening_date: dayNow() }, async d => { await Po('/money/accounts', { ...d, provider: d.provider || undefined, account_ref: d.account_ref || undefined }); closeM(); go('param'); });
const accSel = async () => (await G('/money/accounts')).map(a => [a.id, a.name]);
window.newMove = async () => form('Mouvement sur un compte', [['account_id', 'Compte', 's', await accSel()], ['kind', 'Nature', 's', ['encaissement', 'depot', 'virement_recu', 'virement_emis', 'frais', 'retrait', 'remboursement', 'transfert_entrant', 'transfert_sortant']], ['amount', 'Montant (positif)', 'number'], ['label', 'Libellé'], ['reference', 'Référence'], ['moved_on', 'Date', 'date']], { moved_on: dayNow() }, async d => { await Po('/money/movements', { ...d, account_id: +d.account_id, reference: d.reference || undefined }); closeM(); toast('Mouvement enregistré'); go('param'); });
window.newDeposit = async () => form('Remise en banque (sortie de caisse)', [['account_id', 'Compte', 's', await accSel()], ['amount', 'Montant', 'number'], ['label', 'Libellé']], { label: 'Remise en banque' }, async d => { await Po('/money/deposit', { ...d, account_id: +d.account_id }); closeM(); toast('Remise enregistrée : caisse et compte mis à jour'); go('param'); });
window.newTransfer = async () => form('Transfert entre comptes', [['from_account_id', 'Compte source', 's', await accSel()], ['to_account_id', 'Compte destination', 's', await accSel()], ['amount', 'Montant', 'number'], ['label', 'Libellé'], ['moved_on', 'Date', 'date']], { label: 'Transfert interne', moved_on: dayNow() }, async d => {
  if (+d.from_account_id === +d.to_account_id) { toast('Choisissez deux comptes distincts', 'error'); return; }
  await Po('/money/transfer', { from_account_id: +d.from_account_id, to_account_id: +d.to_account_id, amount: +d.amount, label: d.label, moved_on: d.moved_on || undefined });
  closeM(); toast('Transfert enregistré (sortie + entrée atomiques)'); go('param');
});
window.newStmt = async () => form('Relevé (rapprochement)', [['account_id', 'Compte', 's', await accSel()], ['statement_date', 'Date du relevé', 'date'], ['balance', 'Solde du relevé', 'number'], ['note', 'Note']], { statement_date: dayNow() }, async d => { await Po('/money/statements', { ...d, account_id: +d.account_id, note: d.note || undefined }); closeM(); toast('Relevé enregistré'); go('param'); });
window.doBackup = safe(async () => { const r = await Po('/admin/backups'); toast('Sauvegarde créée : ' + r.name); go('param'); });
// aperçus en direct (apparence, pied de page) après l'affichage des sections
const _go = go;
go = async function (k, a) { await _go(k, a); if (k == 'param' && $('.grow h2')) { if (SEC == 'app' && $('#a_pri')) prevTheme(); if (SEC == 'doc' && $('#d_text')) { prevFooter(); document.querySelectorAll('#d_text,#d_copy,#d_ad,#d_sc,#d_sa').forEach(x => x.addEventListener('input', prevFooter)); } } };

Object.assign(V, { fin: ['Rapports financiers', 'finance.report|money.manage'], param: ['Paramètres', 'user.manage|settings.edit|appearance.manage|hr.manage|money.manage'] });
Object.assign(VM, { fin: vFin, param: vParamHub });

window.createPlatformBackup = safe(async function(){
  if(!ME?.is_global) throw new Error('Réservé au Super Admin.');
  const password=prompt('Saisissez le mot de passe Super Admin pour créer une sauvegarde séparée de la plateforme :');if(!password)return;
  const out=await fetch('/api/admin/maintenance/platform-backups',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+TK},body:JSON.stringify({superadmin_password:password})});const data=await out.json();if(!out.ok)throw new Error(data.error||data.message||'Sauvegarde refusée.');toast('Sauvegarde plateforme créée : '+data.name,'success');go('param');
});
window.refreshPlatformBackups = safe(async function(){SEC='data';await go('param');toast('Historique plateforme actualisé.');});
window.downloadPlatformBackup = async function(name){if(!ME?.is_global)return toast('Réservé au Super Admin.','error');try{const r=await fetch('/api/admin/maintenance/platform-backups/'+encodeURIComponent(name),{headers:{Authorization:'Bearer '+TK}});if(!r.ok)throw new Error('Téléchargement refusé.');const blob=await r.blob(),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){toast(e.message||String(e),'error');}};
window.restorePlatformBackup = safe(async function(){if(!ME?.is_global)throw new Error('Réservé au Super Admin.');const file=$('#platform_restore_file')?.files?.[0],password=$('#platform_restore_password')?.value||'';if(!file||!password)throw new Error('Sélectionnez une archive plateforme et saisissez le mot de passe.');if(!confirm('Restaurer uniquement le compte Super Admin et les paramètres globaux ? Les données clients ne seront pas remplacées.'))return;const r=await fetch('/api/admin/maintenance/platform-restore',{method:'POST',headers:{'Content-Type':'application/gzip','X-SuperAdmin-Password':password,Authorization:'Bearer '+TK},body:file});const out=await r.json();if(!r.ok)throw new Error(out.error||out.message||'Restauration refusée.');toast('Paramètres plateforme restaurés. Reconnectez-vous.','success');clearSession();showLogin();});


/* ---------- Paramètres › Signature du compte client (autorisée par le Super Admin) ---------- */
let SIGST = null;
const SIG_MODES = { none: 'Non autorisée', handwritten: 'Manuscrite', image: 'Image importée', both: 'Manuscrite et image importée' };
SEC_FN.sig = async () => {
  const st = SIGST = await G('/signature');
  const hw = st.allowed === 'both' || st.allowed === 'handwritten', im = st.allowed === 'both' || st.allowed === 'image';
  const head = `<h2 style="margin-top:0">Signature des documents</h2><p style="color:var(--m)">Autorisation accordée par la plateforme : <span class="tag ${st.allowed == 'none' ? 'x' : 'ok'}">${SIG_MODES[st.allowed]}</span></p>`;
  if (st.allowed == 'none') return head + `<div class="warn">La signature personnalisée n'est pas incluse dans votre contrat. Contactez l'administrateur de la plateforme pour la faire autoriser.</div>`;
  const prev = u => u ? `<div style="background:#fff;border:1px solid var(--b,#d5dbe2);border-radius:8px;padding:8px;text-align:center"><img src="${u}" alt="Signature" style="max-width:100%;max-height:90px"></div>` : `<p style="color:var(--m)">Aucune signature enregistrée.</p>`;
  const cards = [];
  if (hw) cards.push(`<div class="card"><b>✍️ Signature manuscrite</b><p style="color:var(--m);font-size:13px;margin:4px 0 8px">Dessinez votre signature au doigt, au stylet ou à la souris.</p>
    <canvas id="sg_cv" width="640" height="200" style="width:100%;max-width:520px;height:auto;aspect-ratio:3.2/1;background:#fff;border:1px dashed #9aa5b1;border-radius:8px;touch-action:none"></canvas>
    <div class="r"><button class="b2" onclick="sigClear()">Effacer</button><button onclick="sigSaveHand()">Enregistrer ce tracé</button>${st.handwritten ? `<button class="b2" onclick="sigDelete('handwritten')">Supprimer l'actuelle</button>` : ''}</div>
    <h4>Enregistrée</h4>${prev(st.handwritten)}</div>`);
  if (im) cards.push(`<div class="card"><b>🖼️ Image de signature</b><p style="color:var(--m);font-size:13px;margin:4px 0 8px">Importez une image (PNG, JPEG, WebP) sur laquelle figure votre signature. Fond transparent ou blanc recommandé.</p>
    <input type="file" id="sg_file" accept="image/png,image/jpeg,image/webp" onchange="sigPickImage(this)"><div id="sg_imgprev" style="margin-top:8px"></div>
    <div class="r"><button onclick="sigSaveImage()">Enregistrer cette image</button>${st.image ? `<button class="b2" onclick="sigDelete('image')">Supprimer l'actuelle</button>` : ''}</div>
    <h4>Enregistrée</h4>${prev(st.image)}</div>`);
  const avail = [['handwritten', 'Manuscrite', st.handwritten], ['image', 'Image importée', st.image]].filter(x => x[2] && ((x[0] == 'handwritten' && hw) || (x[0] == 'image' && im)));
  const act = `<div class="card" style="margin-bottom:12px"><b>Activation</b><p style="color:var(--m);font-size:13px;margin:4px 0 8px">Une fois activée, cette signature est apposée automatiquement sur les prochains documents PDF qui comportent un bloc de signature (hors cases destinées à un tiers : employé, client de la station…).</p>
    <div class="g"><label>Nom du signataire (imprimé sur les documents)<input id="sg_name" maxlength="80" value="${esc(st.signer_name)}"></label>
    <label>Signature utilisée<select id="sg_mode">${avail.length ? avail.map(a => `<option value="${a[0]}" ${st.active_mode == a[0] ? 'selected' : ''}>${a[1]}</option>`).join('') : '<option value="">Enregistrez d\'abord une signature</option>'}</select></label></div>
    <p>État : <span class="tag ${st.active ? 'ok' : 'x'}">${st.active ? 'ACTIVE' : 'Désactivée'}</span></p>
    <div class="r">${st.active ? `<button class="b2" onclick="sigActivate(false)">Désactiver</button><button onclick="sigActivate(true)">Appliquer le changement</button>` : `<button ${avail.length ? '' : 'disabled'} onclick="sigActivate(true)">Activer la signature</button>`}</div></div>`;
  const pend = !st.active && avail.length ? `<div class="warn" style="margin-bottom:12px"><b>⚠️ Signature enregistrée mais NON ACTIVE.</b> Tant que vous n'avez pas cliqué sur « Activer la signature » ci-dessous, vos documents PDF restent sans signature.</div>` : '';
  return head + pend + act + cards.join('') + `<div class="warn">La signature engage son titulaire : n'activez que votre propre signature. Chaque modification est tracée dans le journal d'audit.</div>`;
};
let SIGIMG = null, SIGDRAW = false, SIGINK = false;
const sigInit = () => {
  const cv = document.getElementById('sg_cv'); if (!cv) return; SIGINK = false;
  const c = cv.getContext('2d'); c.lineWidth = 3; c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = '#111827';
  const pt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
  cv.onpointerdown = e => { SIGDRAW = true; SIGINK = true; cv.setPointerCapture(e.pointerId); const [x, y] = pt(e); c.beginPath(); c.moveTo(x, y); c.lineTo(x + .1, y + .1); c.stroke(); e.preventDefault(); };
  cv.onpointermove = e => { if (!SIGDRAW) return; const [x, y] = pt(e); c.lineTo(x, y); c.stroke(); e.preventDefault(); };
  cv.onpointerup = cv.onpointercancel = () => { SIGDRAW = false; };
};
const sigObserver = new MutationObserver(() => { const cv = document.getElementById('sg_cv'); if (cv && !cv.onpointerdown) sigInit(); });
sigObserver.observe(document.body, { childList: true, subtree: true });
window.sigClear = () => { const cv = $('#sg_cv'); cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); SIGINK = false; };
const sigName = () => ($('#sg_name')?.value || '').trim() || undefined;
const sigPut = async (kind, dataUrl) => { SIGST = await Pu('/signature', { kind, data_url: dataUrl, signer_name: sigName() }); toast('Signature enregistrée'); go('param'); };
window.sigSaveHand = safe(async () => {
  if (!SIGINK) throw new Error("Tracez d'abord votre signature.");
  const cv = $('#sg_cv'), c = cv.getContext('2d'), d = c.getImageData(0, 0, cv.width, cv.height).data;
  let x0 = cv.width, y0 = cv.height, x1 = 0, y1 = 0;
  for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) if (d[(y * cv.width + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0 || y1 <= y0) throw new Error('Tracé trop court.');
  const m = 8, w = x1 - x0 + 2 * m, h = y1 - y0 + 2 * m, o = document.createElement('canvas'); o.width = w; o.height = h;
  o.getContext('2d').drawImage(cv, x0 - m, y0 - m, w, h, 0, 0, w, h);
  await sigPut('handwritten', o.toDataURL('image/png'));
});
window.sigPickImage = input => {
  const f = input.files && input.files[0]; SIGIMG = null; const box = $('#sg_imgprev'); box.innerHTML = '';
  if (!f) return;
  if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { toast('Formats acceptés : PNG, JPEG, WebP'); input.value = ''; return; }
  if (f.size > 8 * 1024 * 1024) { toast('Image trop volumineuse (8 Mo maximum)'); input.value = ''; return; }
  const img = new Image(), url = URL.createObjectURL(f);
  img.onload = () => { // réduction à 800 px de large max, export PNG (transparence conservée)
    const k = Math.min(1, 800 / img.width), cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url); SIGIMG = cv.toDataURL('image/png');
    box.innerHTML = `<div style="background:#fff;border:1px solid #d5dbe2;border-radius:8px;padding:8px;text-align:center"><img src="${SIGIMG}" style="max-width:100%;max-height:90px" alt="Aperçu"></div>`;
  };
  img.onerror = () => { toast("Image illisible"); URL.revokeObjectURL(url); };
  img.src = url;
};
window.sigSaveImage = safe(async () => { if (!SIGIMG) throw new Error("Choisissez d'abord une image."); await sigPut('image', SIGIMG); });
window.sigDelete = kind => ask('Supprimer cette signature ?', safe(async () => { await api('DELETE', '/signature/' + kind); toast('Signature supprimée'); go('param'); }));
window.sigActivate = safe(async active => {
  const mode = $('#sg_mode')?.value || undefined;
  if (active && !mode) throw new Error("Enregistrez d'abord une signature.");
  const nm = sigName(); if (nm && nm !== (SIGST?.signer_name || '')) { const k = SIGST?.[mode]; if (k) await Pu('/signature', { kind: mode, data_url: k, signer_name: nm }); }
  await Po('/signature/activation', { active, mode }); toast(active ? 'Signature activée : elle sera apposée sur vos prochains documents' : 'Signature désactivée'); go('param');
});
