/* i18n.js — multilingue FR / EN (priorité 14)
 *
 * Phase 3 (universalité) : converti en MODULE ES, sur le patron posé en phase 2
 * (table-fit.js, responsive-v3.js).
 *
 * Avant : une IIFE qui posait `window.I18N` et `window.t`, et dont `setLang()` ne
 * re-rendait jamais l'écran — elle testait `cur` sur l'objet global, or `cur` est un
 * `let` de script classique (app.js), jamais exposé sur `window`. Le changement de langue
 * ne mettait donc à jour que le bouton, pas la page.
 *
 * Après :
 *  - `DICT`, `t`, `setLang`, `getLang`, `available`, `locale` sont EXPORTÉS ;
 *  - le pont `window.I18N` / `window.t` / `window.setLang` est conservé, car les
 *    scripts classiques (bundle-core, bundle-app) les consomment ;
 *  - `setLang()` émet un événement `langchange` sur `window` : c'est app.js qui
 *    écoute et re-rend la vue courante. Le module ne connaît plus `cur`/`go`,
 *    donc plus de dépendance à l'ordre de chargement.
 *
 * Le fichier n'est plus chargé en script classique : il garde une balise
 * `<script type="module">`, donc différée. Rien ne l'appelle au chargement des
 * bundles (vérifié : `t()` n'a aucun appelant réel hors de ce fichier), et le
 * module pose lui-même `document.documentElement.lang` à l'initialisation.
 */

export const DICT = {
  fr: {
    app_name: 'Manager PRO',
    dashboard: 'Tableau de bord',
    shifts: 'Quarts',
    sales: 'Ventes',
    stock: 'Stocks',
    cash: 'Caisse',
    finance: 'Finance',
    customers: 'Clients',
    suppliers: 'Fournisseurs',
    hr: 'RH / Paie',
    reports: 'Rapports',
    exports: 'Exports',
    admin: 'Administration',
    settings: 'Paramètres',
    alerts: 'Alertes',
    logout: 'Déconnexion',
    password: 'Mot de passe',
    theme: 'Thème',
    focus: 'Focus',
    search: 'Rechercher…',
    save: 'Enregistrer',
    cancel: 'Annuler',
    confirm: 'Confirmer',
    loading: 'Chargement…',
    error: 'Erreur',
    success: 'Succès',
    no_data: 'Aucune donnée',
    today: "Aujourd'hui",
    yesterday: 'Hier',
    week: 'Cette semaine',
    month: 'Ce mois',
    revenue: 'Chiffre d\'affaires',
    expenses: 'Dépenses',
    cash_balance: 'Solde caisse',
    receivables: 'Créances',
    payables: 'Dettes',
    low_stock: 'Stock bas',
    open_shift: 'Quart ouvert',
    net: 'Résultat net',
    backup: 'Sauvegarde',
    backup_ok: 'Sauvegarde réussie',
    backup_fail: 'Échec de la sauvegarde',
    backup_auto: 'Sauvegarde automatique',
    last_backup: 'Dernière sauvegarde',
    language: 'Langue',
    profile: 'Profil',
    activity: 'Activité récente',
    stations: 'Stations',
    users: 'Utilisateurs',
    roles: 'Rôles',
    contracts: 'Contrats',
    system: 'Système',
    permissions: 'Permissions',
    loans: 'Prêts hors-exploitation',
    personal_loan: 'Prêt personnel',
    borrower: 'Emprunteur',
    due_date: 'Échéance',
    repay: 'Rembourser',
    liquidity: 'Liquidités',
    mobile_money: 'Mobile Money',
    bank: 'Banque',
    cash_in_hand: 'Espèces',
    loyalty: 'Fidélité',
    credit_limit: 'Limite de crédit',
    balance: 'Solde',
    first_steps: 'Premiers pas',
    live_sales: 'Ventes en direct',
    system_alerts: 'Alertes système',
    audit_log: 'Journal d\'audit',
    horizontal_menu: 'Menu',
    my_alerts: 'Mes alertes',
    secondary_emails: 'E-mails secondaires',

    // Libellés de navigation (phase 3) : valeurs identiques aux libellés d'origine
    // de V (app.js), pour qu'aucun écran ne change en français.
    nav_dashboard: 'Tableau de bord',
    nav_shifts: 'Quarts de service',
    nav_sales: 'Ventes',
    nav_stock: 'Produits et stock',
    nav_pumps: 'Pompes et compteurs',
    nav_customers: 'Clients',
    nav_suppliers: 'Fournisseurs et achats',
    nav_purchases: 'Achats',
    nav_sellers: 'Vendeurs & commissions',
    nav_stations: 'Mes stations',
    nav_employees: 'Employés',
    nav_cash: 'Caisse et dépenses',
    nav_alerts: 'Alertes',
    nav_audit: 'Journal d\'audit',
    nav_users: 'Utilisateurs'
  },
  en: {
    app_name: 'Manager PRO',
    dashboard: 'Dashboard',
    shifts: 'Shifts',
    sales: 'Sales',
    stock: 'Stock',
    cash: 'Cash register',
    finance: 'Finance',
    customers: 'Customers',
    suppliers: 'Suppliers',
    hr: 'HR / Payroll',
    reports: 'Reports',
    exports: 'Exports',
    admin: 'Administration',
    settings: 'Settings',
    alerts: 'Alerts',
    logout: 'Log out',
    password: 'Password',
    theme: 'Theme',
    focus: 'Focus mode',
    search: 'Search…',
    save: 'Save',
    cancel: 'Cancel',
    confirm: 'Confirm',
    loading: 'Loading…',
    error: 'Error',
    success: 'Success',
    no_data: 'No data',
    today: 'Today',
    yesterday: 'Yesterday',
    week: 'This week',
    month: 'This month',
    revenue: 'Revenue',
    expenses: 'Expenses',
    cash_balance: 'Cash balance',
    receivables: 'Receivables',
    payables: 'Payables',
    low_stock: 'Low stock',
    open_shift: 'Open shift',
    net: 'Net result',
    backup: 'Backup',
    backup_ok: 'Backup successful',
    backup_fail: 'Backup failed',
    backup_auto: 'Automatic backup',
    last_backup: 'Last backup',
    language: 'Language',
    profile: 'Profile',
    activity: 'Recent activity',
    stations: 'Stations',
    users: 'Users',
    roles: 'Roles',
    contracts: 'Contracts',
    system: 'System',
    permissions: 'Permissions',
    loans: 'Off-operations loans',
    personal_loan: 'Personal loan',
    borrower: 'Borrower',
    due_date: 'Due date',
    repay: 'Repay',
    liquidity: 'Liquidity',
    mobile_money: 'Mobile Money',
    bank: 'Bank',
    cash_in_hand: 'Cash',
    loyalty: 'Loyalty',
    credit_limit: 'Credit limit',
    balance: 'Balance',
    first_steps: 'Getting started',
    live_sales: 'Live sales',
    system_alerts: 'System alerts',
    audit_log: 'Audit log',
    horizontal_menu: 'Menu',
    my_alerts: 'My alerts',
    secondary_emails: 'Secondary emails',

    nav_dashboard: 'Dashboard',
    nav_shifts: 'Service shifts',
    nav_sales: 'Sales',
    nav_stock: 'Products & stock',
    nav_pumps: 'Pumps & meters',
    nav_customers: 'Customers',
    nav_suppliers: 'Suppliers & purchases',
    nav_purchases: 'Purchases',
    nav_sellers: 'Sellers & commissions',
    nav_stations: 'My stations',
    nav_employees: 'Employees',
    nav_cash: 'Cash & expenses',
    nav_alerts: 'Alerts',
    nav_audit: 'Audit log',
    nav_users: 'Users'
  }
};

let lang = 'fr';
try {
  const saved = localStorage.getItem('smp-lang');
  if (saved && DICT[saved]) lang = saved;
  else if (navigator.language && navigator.language.toLowerCase().startsWith('en')) lang = 'en';
} catch (_) {}

/**
 * Traduit une clé. Repli : langue courante → français → la clé elle-même.
 * @param {string} key
 * @param {Object} [vars] valeurs d'interpolation, écrites `{{nom}}` dans le texte
 */
export function t(key, vars) {
  let s = (DICT[lang] && DICT[lang][key]) || (DICT.fr && DICT.fr[key]) || key;
  if (vars && typeof vars === 'object') {
    Object.keys(vars).forEach(k => {
      s = s.replace(new RegExp('\\{\\{' + k + '\\}\\}', 'g'), String(vars[k]));
    });
  }
  return s;
}

/**
 * Change la langue, la persiste, met à jour le document et prévient l'interface.
 * L'événement `langchange` est le seul couplage avec app.js : le module ne
 * connaît ni `cur` ni `go`, donc il ne dépend plus de l'ordre de chargement.
 */
export function setLang(l) {
  if (!DICT[l]) return;
  lang = l;
  try { localStorage.setItem('smp-lang', l); } catch (_) {}
  try { document.documentElement.lang = l === 'en' ? 'en' : 'fr'; } catch (_) {}
  const langBtn = document.getElementById('lang-toggle');
  if (langBtn) langBtn.textContent = l === 'fr' ? 'EN' : 'FR';
  try {
    window.dispatchEvent(new CustomEvent('langchange', { detail: { lang: l } }));
  } catch (_) {}
}

export function getLang() { return lang; }
export function available() { return Object.keys(DICT); }

/** Locale BCP-47 pour Intl (nombres, dates). */
export function locale() { return lang === 'en' ? 'en-GB' : 'fr-FR'; }

/* ---------- Pont pour les scripts classiques ----------
   bundle-core et bundle-app sont des scripts classiques : ils lisent `I18N` et
   `t` comme des globales. On les pose ici, une fois, à l'initialisation du module. */
if (typeof window !== 'undefined') {
  window.I18N = { t, setLang, getLang, available, locale, DICT };
  window.t = t;
  window.setLang = setLang;
  try { document.documentElement.lang = lang === 'en' ? 'en' : 'fr'; } catch (_) {}
  // Le module est différé : il s'exécute APRÈS les bundles. On signale donc une
  // première fois la langue pour que l'interface déjà rendue se remette à jour.
  try {
    window.dispatchEvent(new CustomEvent('langchange', { detail: { lang, initial: true } }));
  } catch (_) {}
}
