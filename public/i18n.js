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
    nav_users: 'Utilisateurs',

    // ---- Menu profil (phase 3) ----
    profile_change_photo: 'Changer ma photo',
    profile_install_app: "Installer l'application",
    profile_offline_queue: 'File hors-ligne',
    profile_app_settings: "Réglages de l'application",
    profile_my_theme: 'Mon thème',
    profile_nav_colors: 'Couleurs du menu',
    profile_day_night: 'Jour / Nuit',
    profile_login_id: 'Identifiant',
    profile_photo_title: 'Ma photo de profil',
    profile_photo_hint: 'PNG ou JPEG, 2 Mo maximum.',
    profile_photo_delete: 'Supprimer',
    profile_photo_saved: 'Photo enregistrée',
    profile_photo_deleted: 'Photo supprimée',
    profile_photo_format: 'Format refusé : PNG ou JPEG uniquement',
    profile_photo_too_big: 'Fichier trop volumineux (2 Mo maximum)',
    push_notifications_on: 'Notifications : ON',
    push_enable: 'Activer les notifications',
    bell_sound_on: 'Son de la cloche : ON',
    bell_sound_off: 'Son de la cloche : OFF',
    role_superadmin: 'Superadmin · Administrateur principal',

    // ---- Groupes de navigation (phase 3) ----
    nav_group_dashboard: 'Tableau de bord',
    nav_group_operations: 'Exploitation',
    nav_group_sales_cash: 'Ventes & caisse',
    nav_group_shifts_pumps: 'Quarts & pompes',
    nav_group_stock: 'Stock & approvisionnement',
    nav_group_controls: 'Contrôles',
    nav_group_commercial: 'Gestion commerciale',
    nav_group_hr: 'Ressources humaines',
    nav_group_hr_pilot: 'Pilotage RH',
    nav_group_hr_attendance: 'Présence & planning',
    nav_group_hr_skills: 'Compétences & suivi',
    nav_group_hr_payroll: 'Paie',
    nav_group_finance: 'Finance & rapports',
    nav_group_treasury: 'Trésorerie',
    nav_group_results: 'Résultats',
    nav_group_reports: 'Rapports & données',
    nav_group_accounting: 'Comptabilité',
    nav_group_fiscal: 'La Fiscalité',
    nav_group_fiscal_home: 'Accueil & profil',
    nav_group_fiscal_decl: 'Déclarations & périodes',
    nav_group_fiscal_audit: 'Audit & score',
    nav_group_communication: 'Communication',
    nav_group_admin: 'Administration',
    nav_group_admin_access: 'Accès & rôles',
    nav_group_admin_station: 'Station & paramètres',
    nav_group_admin_stations: 'Stations & audit',
    nav_group_profile_help: 'Mon profil & aide',
    nav_group_other: 'Autres',
    nav_group_sa_clients: 'Clients & licences',
    nav_group_sa_messaging: 'Messagerie',
    nav_about: 'A propos de Manager PRO',
    nav_section_hub: 'Rubrique',
    nav_section_hub_hint: 'Choisissez une page de cette rubrique.',
    nav_section_hub_empty: 'Aucune page accessible dans cette rubrique.',
    nav_collapse: 'Réduire / développer le menu',
    nav_hide: 'Masquer complètement le menu',
    nav_horizontal_on: 'Menu horizontal activé (écrans larges)',
    nav_horizontal_off: 'Menu vertical rétabli',
    shortcut_sale: 'Vente',
    shortcut_sale_title: 'Nouvelle vente produit ou carburant (N)',
    shortcut_cash: 'Caisse',
    shortcut_cash_title: 'Caisse et dépenses',

    // ---- Tableau de bord (phase 3) ----
    period_today: "Aujourd'hui",
    period_yday: 'Hier',
    period_week: 'Semaine',
    period_month: 'Mois',
    period_quarter: 'Trimestre',
    period_year: 'Année',
    period_custom: 'Période personnalisée',
    kpi_revenue: "Chiffre d'affaires",
    kpi_fuel_sales: 'Ventes carburant',
    kpi_product_sales: 'Ventes produits',
    kpi_expenses: 'Dépenses',
    kpi_revenue_minus_expenses: 'CA moins dépenses',
    kpi_gross_margin: 'Marge brute',
    kpi_gross_margin_partial: 'Marge brute (partielle)',
    kpi_gross_margin_partial_suffix: '(partielle)',
    kpi_shift_no: 'N° {{n}}',
    kpi_gross_margin_rate: 'Taux de marge brute',
    kpi_operating_result: 'Résultat de gestion',
    kpi_cash: 'Caisse',
    kpi_open_shift: 'Quart ouvert',
    kpi_none: 'Aucun',
    kpi_receivables: 'Créances clients',
    kpi_payables: 'Dettes fournisseurs',
    kpi_connected_users: 'Utilisateurs connectés',
    pilot_title: 'Centre de pilotage',
    pilot_compare: 'Comparaison avec la période précédente ({{from}} au {{to}}). Les variations sont affichées uniquement si la période précédente comporte une valeur de référence.',
    pilot_revenue_change: 'Variation du chiffre d’affaires',
    pilot_expenses_change: 'Variation des dépenses',
    pilot_no_reference: 'Référence indisponible',
    pilot_fuel_liters: 'Litres de carburant',
    pilot_product_sales: 'Ventes produits validées',
    pilot_cash_gaps: 'Écarts de caisse à traiter',
    pilot_hr_alerts: 'Alertes RH ouvertes',
    pilot_actions: 'Actions prioritaires',
    pilot_no_actions: 'Aucune action prioritaire détectée par les contrôles disponibles.',
    chart_revenue_7d: "Chiffre d'affaires sur 7 jours",
    chart_fuel_by_product: 'Carburant par produit',
    chart_payments_by_method: 'Encaissements par mode',
    chart_low_stock: 'Stock sous le seuil',
    chart_threshold: 'seuil',

    // ---- Ventes (phase 3) ----
    sales_new: 'Nouvelle vente',
    sales_product: 'Produit',
    sales_fuel: 'Carburant',
    sales_expense: 'Dépense',
    sales_scan: 'Vente par scan',
    sales_shift_no: 'Quart N° {{n}}',
    sales_in_progress: '(En cours…)',
    sales_no_open_shift: 'Aucun quart ouvert',
    sales_kind_fuel: 'Carburant ({{mode}})',
    sales_kind_product: 'Produits',
    sales_cancel: 'Annuler',
    sales_bill: 'Facturer',
    col_number: 'N°',
    col_invoice: 'Facture',
    col_shift: 'Quart',
    col_type: 'Type',
    col_date: 'Date',
    col_total: 'Total',
    col_status: 'Statut',
    col_label: 'Libellé',
    col_amount: 'Montant',
    status_valide: 'Validé',
    status_annule: 'Annulé',
    status_ouvert: 'Ouvert',
    status_cloture: 'Clôturé',
    status_facture: 'Facturé',
    status_recu: 'Reçu',
    status_commande: 'Commandé',
    status_active: 'Actif',
    status_inactive: 'Inactif',

    // ---- Caisse (phase 3) ----
    cash_new_expense: 'Nouvelle dépense',
    cash_movement: 'Mouvement de caisse',
    expense_title: 'Dépense',
    expense_category: 'Catégorie',
    expense_amount: 'Montant',
    expense_method: 'Mode',
    expense_beneficiary: 'Bénéficiaire',
    expense_responsible: 'Responsable (obligatoire, désigné par une autre personne)',
    expense_reason: 'Motif (obligatoire)',
    expense_choose_responsible: '— Choisir le responsable —',
    expense_cat_fuel: 'Carburant véhicule',
    expense_cat_power: 'Électricité',
    expense_cat_water: 'Eau',
    expense_cat_salaries: 'Salaires',
    expense_cat_maintenance: 'Maintenance',
    expense_cat_transport: 'Transport',
    expense_cat_supplies: 'Fournitures',
    expense_cat_security: 'Sécurité',
    expense_cat_other: 'Autres',
    cash_mv_kind: 'Type',
    cash_mv_label: 'Libellé',
    cash_mv_account: 'Compte (obligatoire si dépôt/retrait banque)',
    cash_mv_need_account: 'Sélectionnez le compte bancaire / Mobile Money pour un dépôt ou un retrait.',
    cash_kind_encaissement: 'Encaissement',
    cash_kind_decaissement: 'Décaissement',
    cash_kind_depot: 'Dépôt bancaire',
    cash_kind_retrait: 'Retrait',

    // ---- Tableau de bord / caisse : compléments (phase 3) ----
    dash_greeting: 'Bonjour, {{name}} 👋',
    dash_intro_today: "Voici un aperçu de l'activité de votre station aujourd'hui.",
    dash_intro_period: "Voici un aperçu de l'activité de votre station {{period}}.",
    cash_title: 'Caisse & liquidités',
    cash_kind_cash: 'Espèces',
    cash_kind_mm: 'Mobile Money',
    cash_kind_bank: 'Banques',
    cash_total_liquidity: 'Liquidité totale',
    cash_net_position: 'Position nette',
    cash_expenses_today: 'Dépenses du jour',
    cash_gaps_open: '{{n}} écart(s) de caisse non clôturé(s)',
    cash_finance_journal: 'Journal finance',
    cash_receivables: 'Créances',
    cash_payables_short: 'Dettes four.',
    cash_registers: 'Caisses',
    cash_accounts: 'Comptes (MM / banques)',
    cash_journal_today: 'Journal financier du jour',
    export_pdf: 'Export PDF',
    col_name: 'Nom',
    col_balance: 'Solde',
    col_count: 'Nb',
    col_direction: 'Sens'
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
    nav_users: 'Users',

    // ---- Profile menu (phase 3) ----
    profile_change_photo: 'Change my photo',
    profile_install_app: 'Install the app',
    profile_offline_queue: 'Offline queue',
    profile_app_settings: 'App settings',
    profile_my_theme: 'My theme',
    profile_nav_colors: 'Menu colors',
    profile_day_night: 'Day / Night',
    profile_login_id: 'Login ID',
    profile_photo_title: 'My profile photo',
    profile_photo_hint: 'PNG or JPEG, 2 MB maximum.',
    profile_photo_delete: 'Delete',
    profile_photo_saved: 'Photo saved',
    profile_photo_deleted: 'Photo deleted',
    profile_photo_format: 'Unsupported format: PNG or JPEG only',
    profile_photo_too_big: 'File too large (2 MB maximum)',
    push_notifications_on: 'Notifications: ON',
    push_enable: 'Enable notifications',
    bell_sound_on: 'Bell sound: ON',
    bell_sound_off: 'Bell sound: OFF',
    role_superadmin: 'Superadmin · Main administrator',

    // ---- Navigation groups (phase 3) ----
    nav_group_dashboard: 'Dashboard',
    nav_group_operations: 'Operations',
    nav_group_sales_cash: 'Sales & cash',
    nav_group_shifts_pumps: 'Shifts & pumps',
    nav_group_stock: 'Stock & supply',
    nav_group_controls: 'Controls',
    nav_group_commercial: 'Commercial management',
    nav_group_hr: 'Human resources',
    nav_group_hr_pilot: 'HR management',
    nav_group_hr_attendance: 'Attendance & scheduling',
    nav_group_hr_skills: 'Skills & tracking',
    nav_group_hr_payroll: 'Payroll',
    nav_group_finance: 'Finance & reports',
    nav_group_treasury: 'Treasury',
    nav_group_results: 'Results',
    nav_group_reports: 'Reports & data',
    nav_group_accounting: 'Accounting',
    nav_group_fiscal: 'Tax',
    nav_group_fiscal_home: 'Home & profile',
    nav_group_fiscal_decl: 'Returns & periods',
    nav_group_fiscal_audit: 'Audit & score',
    nav_group_communication: 'Communication',
    nav_group_admin: 'Administration',
    nav_group_admin_access: 'Access & roles',
    nav_group_admin_station: 'Station & settings',
    nav_group_admin_stations: 'Stations & audit',
    nav_group_profile_help: 'My profile & help',
    nav_group_other: 'Other',
    nav_group_sa_clients: 'Clients & licenses',
    nav_group_sa_messaging: 'Messaging',
    nav_about: 'About Manager PRO',
    nav_section_hub: 'Section',
    nav_section_hub_hint: 'Choose a page from this section.',
    nav_section_hub_empty: 'No accessible page in this section.',
    nav_collapse: 'Collapse / expand the menu',
    nav_hide: 'Hide the menu completely',
    nav_horizontal_on: 'Horizontal menu enabled (wide screens)',
    nav_horizontal_off: 'Vertical menu restored',
    shortcut_sale: 'Sale',
    shortcut_sale_title: 'New product or fuel sale (N)',
    shortcut_cash: 'Cash',
    shortcut_cash_title: 'Cash & expenses',

    // ---- Dashboard (phase 3) ----
    period_today: 'Today',
    period_yday: 'Yesterday',
    period_week: 'Week',
    period_month: 'Month',
    period_quarter: 'Quarter',
    period_year: 'Year',
    period_custom: 'Custom period',
    kpi_revenue: 'Revenue',
    kpi_fuel_sales: 'Fuel sales',
    kpi_product_sales: 'Product sales',
    kpi_expenses: 'Expenses',
    kpi_revenue_minus_expenses: 'Revenue minus expenses',
    kpi_gross_margin: 'Gross margin',
    kpi_gross_margin_partial: 'Gross margin (partial)',
    kpi_gross_margin_partial_suffix: '(partial)',
    kpi_shift_no: 'No. {{n}}',
    kpi_gross_margin_rate: 'Gross margin rate',
    kpi_operating_result: 'Operating result',
    kpi_cash: 'Cash',
    kpi_open_shift: 'Open shift',
    kpi_none: 'None',
    kpi_receivables: 'Customer receivables',
    kpi_payables: 'Supplier payables',
    kpi_connected_users: 'Connected users',
    pilot_title: 'Management cockpit',
    pilot_compare: 'Comparison with the previous period ({{from}} to {{to}}). Variations are shown only when the previous period has a reference value.',
    pilot_revenue_change: 'Revenue change',
    pilot_expenses_change: 'Expenses change',
    pilot_no_reference: 'Reference unavailable',
    pilot_fuel_liters: 'Fuel liters',
    pilot_product_sales: 'Validated product sales',
    pilot_cash_gaps: 'Cash gaps to handle',
    pilot_hr_alerts: 'Open HR alerts',
    pilot_actions: 'Priority actions',
    pilot_no_actions: 'No priority action detected by the available checks.',
    chart_revenue_7d: 'Revenue over 7 days',
    chart_fuel_by_product: 'Fuel by product',
    chart_payments_by_method: 'Payments by method',
    chart_low_stock: 'Stock below threshold',
    chart_threshold: 'threshold',

    // ---- Sales (phase 3) ----
    sales_new: 'New sale',
    sales_product: 'Product',
    sales_fuel: 'Fuel',
    sales_expense: 'Expense',
    sales_scan: 'Scan sale',
    sales_shift_no: 'Shift No. {{n}}',
    sales_in_progress: '(In progress…)',
    sales_no_open_shift: 'No open shift',
    sales_kind_fuel: 'Fuel ({{mode}})',
    sales_kind_product: 'Products',
    sales_cancel: 'Cancel',
    sales_bill: 'Invoice',
    col_number: 'No.',
    col_invoice: 'Invoice',
    col_shift: 'Shift',
    col_type: 'Type',
    col_date: 'Date',
    col_total: 'Total',
    col_status: 'Status',
    col_label: 'Label',
    col_amount: 'Amount',
    status_valide: 'Validated',
    status_annule: 'Cancelled',
    status_ouvert: 'Open',
    status_cloture: 'Closed',
    status_facture: 'Invoiced',
    status_recu: 'Received',
    status_commande: 'Ordered',
    status_active: 'Active',
    status_inactive: 'Inactive',

    // ---- Cash (phase 3) ----
    cash_new_expense: 'New expense',
    cash_movement: 'Cash movement',
    expense_title: 'Expense',
    expense_category: 'Category',
    expense_amount: 'Amount',
    expense_method: 'Method',
    expense_beneficiary: 'Beneficiary',
    expense_responsible: 'Responsible (required, designated by another person)',
    expense_reason: 'Reason (required)',
    expense_choose_responsible: '— Choose the responsible —',
    expense_cat_fuel: 'Vehicle fuel',
    expense_cat_power: 'Electricity',
    expense_cat_water: 'Water',
    expense_cat_salaries: 'Salaries',
    expense_cat_maintenance: 'Maintenance',
    expense_cat_transport: 'Transport',
    expense_cat_supplies: 'Supplies',
    expense_cat_security: 'Security',
    expense_cat_other: 'Other',
    cash_mv_kind: 'Type',
    cash_mv_label: 'Label',
    cash_mv_account: 'Account (required for bank deposit/withdrawal)',
    cash_mv_need_account: 'Select the bank / Mobile Money account for a deposit or withdrawal.',
    cash_kind_encaissement: 'Cash in',
    cash_kind_decaissement: 'Cash out',
    cash_kind_depot: 'Bank deposit',
    cash_kind_retrait: 'Withdrawal',

    // ---- Dashboard / cash: additions (phase 3) ----
    dash_greeting: 'Hello, {{name}} 👋',
    dash_intro_today: "Here is an overview of your station's activity today.",
    dash_intro_period: "Here is an overview of your station's activity {{period}}.",
    cash_title: 'Cash & liquidity',
    cash_kind_cash: 'Cash',
    cash_kind_mm: 'Mobile Money',
    cash_kind_bank: 'Banks',
    cash_total_liquidity: 'Total liquidity',
    cash_net_position: 'Net position',
    cash_expenses_today: "Today's expenses",
    cash_gaps_open: '{{n}} unresolved cash gap(s)',
    cash_finance_journal: 'Finance journal',
    cash_receivables: 'Receivables',
    cash_payables_short: 'Supplier debts',
    cash_registers: 'Registers',
    cash_accounts: 'Accounts (MM / banks)',
    cash_journal_today: "Today's financial journal",
    export_pdf: 'Export PDF',
    col_name: 'Name',
    col_balance: 'Balance',
    col_count: 'No.',
    col_direction: 'Direction'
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

/**
 * Traduit une clé avec un repli explicite.
 *
 * `t()` retombe sur le français puis sur la clé brute : pratique pour du code neuf,
 * mais dangereux quand on remplace un texte français déjà affiché — une clé oubliée
 * ferait apparaître `kpi_revenue` à l'écran. `tf()` prend donc le texte français
 * d'origine comme repli : si la clé n'existe pas encore, l'écran garde exactement
 * son libellé actuel au lieu d'afficher un identifiant technique.
 *
 * @param {string} key clé i18n
 * @param {string} fallback texte français d'origine (repli)
 * @param {Object} [vars] valeurs d'interpolation `{{nom}}`
 */
export function tf(key, fallback, vars) {
  const d = DICT[lang];
  if (d && Object.prototype.hasOwnProperty.call(d, key)) return t(key, vars);
  if (DICT.fr && Object.prototype.hasOwnProperty.call(DICT.fr, key)) return t(key, vars);
  return fallback != null ? fallback : key;
}

export function getLang() { return lang; }
export function available() { return Object.keys(DICT); }

/** Locale BCP-47 pour Intl (nombres, dates). */
export function locale() { return lang === 'en' ? 'en-GB' : 'fr-FR'; }

/* ---------- Pont pour les scripts classiques ----------
   bundle-core et bundle-app sont des scripts classiques : ils lisent `I18N` et
   `t` comme des globales. On les pose ici, une fois, à l'initialisation du module. */
if (typeof window !== 'undefined') {
  window.I18N = { t, tf, setLang, getLang, available, locale, DICT };
  window.t = t;
  window.tf = tf;
  window.setLang = setLang;
  try { document.documentElement.lang = lang === 'en' ? 'en' : 'fr'; } catch (_) {}
  // Le module est différé : il s'exécute APRÈS les bundles. On signale donc une
  // première fois la langue pour que l'interface déjà rendue se remette à jour.
  try {
    window.dispatchEvent(new CustomEvent('langchange', { detail: { lang, initial: true } }));
  } catch (_) {}
}
