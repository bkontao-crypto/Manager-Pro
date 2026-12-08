'use strict';
// Phase 3 : la coquille (ext-shell.js) est internationalisée.
//
// Ce que ce test prouve :
//  1) le menu profil ne contient plus de libellé français codé en dur : chaque entrée
//     passe par tr(clé, repli) — le repli est le texte français d'origine, donc l'écran
//     FR ne change pas, et l'EN est fourni par i18n.js ;
//  2) les libellés de groupes de navigation (TREE / SA_TREE / ABOUT_NODE) portent une
//     clé `labelKey` et sont rendus via tr() ;
//  3) la coquille se re-rend au `langchange` (menu + chip + raccourcis) ;
//  4) chaque clé utilisée par ext-shell.js existe en FR ET en EN dans i18n.js.
//
// Usage : node test/ext-shell-i18n-static.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM } = require('jsdom');

const root = path.join(__dirname, '..');
const shell = fs.readFileSync(path.join(root, 'public', 'ext-shell.js'), 'utf8');
const i18nSrc = fs.readFileSync(path.join(root, 'public', 'i18n.js'), 'utf8');

let n = 0;
const check = (label, fn) => { fn(); n++; console.log('✔ ' + label); };

// Charge i18n.js dans un DOM réel et renvoie son API (même patron que le test i18n).
function loadI18n(lang) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://x.test/' });
  const { window } = dom;
  if (lang) window.localStorage.setItem('smp-lang', lang);
  Object.defineProperty(window.navigator, 'language', { value: 'fr-FR', configurable: true });
  const body = i18nSrc.replace(/^export (const|function) /gm, '$1 ')
    + '\n;return { DICT, t, tf, setLang, getLang, available, locale };';
  const factory = new window.Function('window', 'document', 'localStorage', 'navigator', 'CustomEvent', body);
  return factory(window, window.document, window.localStorage, window.navigator, window.CustomEvent);
}

// --- 1. Menu profil ---------------------------------------------------------------
check('le menu profil ne contient plus de libellé français codé en dur', () => {
  const hardcoded = [
    '>📷 Changer ma photo<', ">📲 Installer l'application<", '>📡 File hors-ligne<',
    '>🎨 Mon thème<', '>🎨 Couleurs du menu<', '>🌓 Jour / Nuit<',
    '>🔑 Mot de passe<', '>🆔 Identifiant<', '>⏻ Déconnexion<'
  ];
  for (const h of hardcoded) {
    assert.ok(!shell.includes(h), 'texte codé en dur encore présent : ' + h);
  }
});

check('chaque entrée du menu profil passe par tr() avec sa clé', () => {
  const keys = ['profile_change_photo', 'profile_install_app', 'profile_offline_queue',
    'profile_app_settings', 'profile_my_theme', 'profile_nav_colors', 'profile_day_night',
    'password', 'profile_login_id', 'logout'];
  for (const k of keys) {
    assert.ok(shell.includes(`tr('${k}'`), 'clé non utilisée dans ext-shell.js : ' + k);
  }
});

check('la modale photo est traduite (titre, aide, boutons, messages)', () => {
  for (const k of ['profile_photo_title', 'profile_photo_hint', 'profile_photo_delete',
    'profile_photo_saved', 'profile_photo_deleted', 'profile_photo_format', 'profile_photo_too_big']) {
    assert.ok(shell.includes(`tr('${k}'`), 'clé absente de la modale photo : ' + k);
  }
});

check('le rôle Superadmin est traduit', () => {
  assert.ok(shell.includes("tr('role_superadmin'"), 'role_superadmin non utilisé');
  assert.ok(!shell.includes("return 'Superadmin · Administrateur principal'"), 'texte encore codé en dur');
});

// --- 2. Groupes de navigation -----------------------------------------------------
check('les groupes de navigation portent une labelKey', () => {
  const groups = ['nav_group_dashboard', 'nav_group_operations', 'nav_group_sales_cash',
    'nav_group_shifts_pumps', 'nav_group_stock', 'nav_group_controls', 'nav_group_commercial',
    'nav_group_hr', 'nav_group_hr_pilot', 'nav_group_hr_attendance', 'nav_group_hr_skills',
    'nav_group_hr_payroll', 'nav_group_finance', 'nav_group_treasury', 'nav_group_results',
    'nav_group_reports', 'nav_group_accounting', 'nav_group_fiscal', 'nav_group_fiscal_home',
    'nav_group_fiscal_decl', 'nav_group_fiscal_audit', 'nav_group_communication',
    'nav_group_admin', 'nav_group_admin_access', 'nav_group_admin_station',
    'nav_group_admin_stations', 'nav_group_profile_help', 'nav_group_other',
    'nav_group_sa_clients', 'nav_group_sa_messaging', 'nav_about'];
  for (const k of groups) {
    assert.ok(shell.includes(`labelKey: '${k}'`), 'labelKey manquante : ' + k);
  }
});

check('le rendu d\'un groupe utilise tr(labelKey, label)', () => {
  assert.match(shell, /const glabel = g\.labelKey \? tr\(g\.labelKey, g\.label\) : g\.label;/);
  assert.ok(!shell.includes('${esc(g.label)}'), 'le libellé brut est encore rendu');
});

check('les raccourcis de la barre supérieure sont traduits', () => {
  for (const k of ['shortcut_sale', 'shortcut_sale_title', 'shortcut_cash', 'shortcut_cash_title']) {
    assert.ok(shell.includes(`tr('${k}'`), 'clé de raccourci absente : ' + k);
  }
});

// --- 3. Re-rendu au langchange ----------------------------------------------------
check('la coquille écoute langchange et re-rend menu + chip + raccourcis', () => {
  assert.match(shell, /addEventListener\('langchange'/);
  const block = shell.slice(shell.indexOf("addEventListener('langchange'"));
  assert.match(block, /renderNav/, 'le menu doit être re-rendu');
  assert.match(block, /refreshChip/, 'le chip profil doit être re-rendu');
  assert.match(block, /shortcutsHtml/, 'les raccourcis doivent être re-rendus');
});

check('tr() retombe sur le texte français quand le module i18n n\'est pas encore chargé', () => {
  assert.match(shell, /const tr = \(key, fr, vars\) => \{/);
  assert.match(shell, /if \(typeof window\.tf === 'function'\)/);
  assert.match(shell, /return fr;/);
});

// --- 4. Toutes les clés utilisées existent en FR et EN ----------------------------
check('chaque clé tr() utilisée par ext-shell.js existe en FR et EN', () => {
  const used = [...shell.matchAll(/tr\('([a-z0-9_]+)'/g)].map(m => m[1]);
  const uniq = [...new Set(used)];
  assert.ok(uniq.length >= 30, 'au moins 30 clés utilisées (' + uniq.length + ')');
  const fr = loadI18n('fr');
  const missingFr = uniq.filter(k => !(k in fr.DICT.fr));
  const missingEn = uniq.filter(k => !(k in fr.DICT.en));
  assert.deepStrictEqual(missingFr, [], 'clés absentes de FR : ' + missingFr.join(', '));
  assert.deepStrictEqual(missingEn, [], 'clés absentes de EN : ' + missingEn.join(', '));
});

check('les libellés de groupes existent en FR et EN', () => {
  const used = [...shell.matchAll(/labelKey: '([a-z0-9_]+)'/g)].map(m => m[1]);
  const uniq = [...new Set(used)];
  const fr = loadI18n('fr');
  const missingFr = uniq.filter(k => !(k in fr.DICT.fr));
  const missingEn = uniq.filter(k => !(k in fr.DICT.en));
  assert.deepStrictEqual(missingFr, [], 'labelKey absentes de FR : ' + missingFr.join(', '));
  assert.deepStrictEqual(missingEn, [], 'labelKey absentes de EN : ' + missingEn.join(', '));
});

// --- 5. Rendu réel du menu profil en FR et EN -------------------------------------
// On évalue chipHtml() dans un DOM, avec un ME minimal et un faux I18N.
function renderChip(lang) {
  const api = loadI18n(lang);
  const dom = new JSDOM('<!doctype html><html><body><div id="user-chip"></div></body></html>', { url: 'https://x.test/' });
  const { window } = dom;
  window.tf = api.tf;
  window.I18N = { getLang: api.getLang, setLang: api.setLang, locale: api.locale, t: api.t, tf: api.tf };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // On extrait chipHtml + ses dépendances minimales du fichier réel.
  const src = shell
    .replace(/^\(function \(\) \{/m, '')
    .replace(/\}\)\(\);\s*$/m, '');
  const start = src.indexOf('const displayName =');
  const end = src.indexOf('window.closeUserMenu =');
  const chunk = src.slice(start, end);
  const factory = new window.Function('window', 'document', 'esc', 'ME', 'I18N', 'isLocalAdmin',
    'const tr = (key, fr, vars) => (typeof window.tf === "function" ? window.tf(key, fr, vars) : fr);\n'
    + chunk + '\n;return chipHtml();');
  return factory(window, window.document, esc,
    { full_name: 'Awa Diop', login: 'awa', role: 'ADMIN', role_label: 'Administrateur', is_global: false, has_photo: false },
    window.I18N, () => true);
}

check('le menu profil rendu en FR garde les libellés français d\'origine', () => {
  const html = renderChip('fr');
  for (const t of ['Changer ma photo', 'Mon thème', 'Couleurs du menu', 'Jour / Nuit',
    'Mot de passe', 'Déconnexion', 'File hors-ligne']) {
    assert.ok(html.includes(t), 'libellé FR manquant : ' + t);
  }
});

check('le menu profil rendu en EN affiche les libellés anglais', () => {
  const html = renderChip('en');
  for (const t of ['Change my photo', 'My theme', 'Menu colors', 'Day / Night',
    'Password', 'Log out', 'Offline queue']) {
    assert.ok(html.includes(t), 'libellé EN manquant : ' + t);
  }
  for (const t of ['Changer ma photo', 'Mon thème', 'Déconnexion']) {
    assert.ok(!html.includes(t), 'libellé FR encore présent en EN : ' + t);
  }
});

console.log('\n' + n + '/' + n + ' contrôles réussis.');
