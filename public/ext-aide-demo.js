/* A8 — Aide intégrée, lien vers le manuel et mode démonstration.
 *
 * MODE DÉMONSTRATION — séparation stricte, par construction :
 *  - Aucune donnée réelle n'est lue : api() (app.js) renvoie les données d'exemple ci-dessous (station « Badialan 3 »).
 *  - Aucune écriture n'est possible : toute requête POST/PUT/PATCH/DELETE est simulée localement (rien n'est envoyé au serveur),
 *    et un garde sur fetch() refuse toute écriture vers /api tant que la démonstration est active (seule la déconnexion passe).
 *  - Seules quelques lectures de configuration sans donnée métier sont autorisées (profil, apparence, notifications…).
 *  - Réservé aux administrateurs de station ; rien n'est conservé : recharger la page quitte le mode démonstration. */
(function () {
  const MANUAL = '/manuel/Manuel_Utilisation_Manager_Pro.pdf?v=11';
  const MANUAL_TEL = '/manuel/Manuel_Utilisation_Manager_Pro_Telephone.pdf?v=11';
  const state = { active: false, realFetch: null, lastToast: 0 };

  /* ===================== Données d'exemple (station fictive) ===================== */
  const iso = (offH) => new Date(Date.now() - offH * 3600e3).toISOString();
  function dataset() {
    const prods = [
      [1, 'Gasoil', null, 'CARBURANT', 'Carburant', 640, 775, 18450, 'L', 3000],
      [2, 'Super sans plomb', null, 'CARBURANT', 'Carburant', 690, 800, 2650, 'L', 3000],
      [3, 'Pétrole lampant', null, 'CARBURANT', 'Carburant', 520, 600, 6200, 'L', 1500],
      [4, 'Huile moteur 15W40 (1 L)', '6111000012345', 'LUBRIFIANT', 'Lubrifiant', 2800, 3500, 64, 'pce', 20],
      [5, 'Huile moteur 20W50 (4 L)', 'HM-20W50-4', 'LUBRIFIANT', 'Lubrifiant', 9500, 12000, 9, 'pce', 12],
      [6, 'Eau minérale 1,5 L', '6111000099871', 'BOUTIQUE', 'Boutique', 300, 500, 240, 'pce', 50],
      [7, 'Liquide de refroidissement', null, 'ACCESSOIRES', 'Accessoires', 1800, 2500, 31, 'pce', 10],
      [8, 'Recharge téléphone 5 000', null, 'AUTRES', 'Autres', 4700, 5000, 120, 'pce', 30]
    ].map(([id, name, barcode, category, category_label, buy_price, sell_price, stock, unit, min_stock]) =>
      ({ id, name, barcode, sku: barcode, category, category_label, buy_price, sell_price, stock, unit, min_stock, active: true }));
    const counter = (pumpId, n, product_id, product, idx) => ({ id: pumpId * 10 + n, counter_number: n, product_id, product, current_index: idx });
    const pumps = [
      { id: 1, number: 1, name: 'Pompe 1', location: 'Îlot A', status: 'active', counters: [counter(1, 1, 1, 'Gasoil', 482310.5), counter(1, 2, 2, 'Super sans plomb', 301775.2)] },
      { id: 2, number: 2, name: 'Pompe 2', location: 'Îlot A', status: 'active', counters: [counter(2, 1, 1, 'Gasoil', 518902), counter(2, 2, 2, 'Super sans plomb', 276440.8)] },
      { id: 3, number: 3, name: 'Pompe 3', location: 'Îlot B', status: 'active', counters: [counter(3, 1, 3, 'Pétrole lampant', 120455)] }
    ];
    const closedAt = iso(20);
    const pumpsStatus = {
      note: 'État des compteurs au dernier quart clôturé (données d\'exemple).',
      pumps: pumps.map(p => ({ ...p, counters: p.counters.map(c => ({ ...c, last_closed_index: c.current_index, last_closed_at: closedAt })) }))
    };
    const sale = (id, shift_id, kind, input_mode, h, total, status) => ({ id, invoice_no: 'FAC-000' + id, shift_id, kind, input_mode, sold_at: iso(h), total, status });
    return {
      products: prods,
      categories: ['CARBURANT', 'LUBRIFIANT', 'BOUTIQUE', 'ACCESSOIRES', 'AUTRES'].map(code => ({ code, label: code.charAt(0) + code.slice(1).toLowerCase() })),
      pumps, pumpsStatus,
      customers: [
        { id: 1, name: 'Transport Sahel SARL', kind: 'entreprise', phone: '', credit_limit: 2000000, balance: 640000, photo_path: null },
        { id: 2, name: 'Mairie de la Commune III', kind: 'professionnel', phone: '', credit_limit: 1500000, balance: 0, photo_path: null },
        { id: 3, name: 'Oumar Maïga', kind: 'particulier', phone: '', credit_limit: 100000, balance: 45000, photo_path: null },
        { id: 4, name: 'Coopérative Agricole du Mandé', kind: 'credit', phone: '', credit_limit: 800000, balance: 215000, photo_path: null }
      ],
      suppliers: [
        { id: 1, name: 'Dépôt Pétrolier de Koulikoro', phone: '20 24 11 00', balance_due: 3250000, photo_path: null },
        { id: 2, name: 'Lubrimali SA', phone: '20 21 35 90', balance_due: 0, photo_path: null },
        { id: 3, name: 'Grossiste Bamako Distribution', phone: '44 90 12 34', balance_due: 180000, photo_path: null }
      ],
      purchases: [
        { id: 1, order_no: 'CMD-2026-0042', supplier: 'Dépôt Pétrolier de Koulikoro', status: 'facture', total: 8400000, invoice_no: 'F-8841', paid: 5150000 },
        { id: 2, order_no: 'CMD-2026-0043', supplier: 'Lubrimali SA', status: 'recu', total: 960000, invoice_no: '', paid: 0 },
        { id: 3, order_no: 'CMD-2026-0044', supplier: 'Grossiste Bamako Distribution', status: 'commande', total: 420000, invoice_no: '', paid: 0 }
      ],
      employees: [
        [1, 'E001', 'Moussa', 'Traoré', 'pompiste'], [2, 'E002', 'Aminata', 'Coulibaly', 'caissier'], [3, 'E003', 'Seydou', 'Diarra', 'pompiste'],
        [4, 'E004', 'Fatoumata', 'Keïta', 'superviseur'], [5, 'E005', 'Ibrahim', 'Sangaré', 'magasinier']
      ].map(([id, matricule, first_name, last_name, position]) => ({ id, matricule, first_name, last_name, position, phone: '', status: 'actif' })),
      shifts: [
        { id: 5, number: 5, kind: 'Matin', opened_at: iso(3), closed_at: null, status: 'ouvert', cash_gap: null },
        { id: 4, number: 4, kind: 'Nuit', opened_at: iso(24), closed_at: iso(12), status: 'cloture', cash_gap: 0 },
        { id: 3, number: 3, kind: 'Après-midi', opened_at: iso(36), closed_at: iso(25), status: 'cloture', cash_gap: -2500 },
        { id: 2, number: 2, kind: 'Matin', opened_at: iso(48), closed_at: iso(37), status: 'cloture', cash_gap: 0 },
        { id: 1, number: 1, kind: 'Nuit', opened_at: iso(60), closed_at: iso(49), status: 'cloture', cash_gap: 500 }
      ],
      currentShift: {
        id: 5, number: 5, kind: 'Matin', opened_at: iso(3), opening_cash: 250000,
        sales: { n: 38, total: 612500 }, fuel_declared: { liters: 1840.5, total: 1431200 },
        anomalies: [{ id: 1, description: 'Pompe 2 : écran lent au démarrage' }]
      },
      sales: [
        sale(120, 5, 'carburant', 'index', 2, 155000, 'valide'), sale(119, 5, 'produits', null, 2.5, 7000, 'valide'),
        sale(118, 5, 'carburant', 'litres', 2.7, 40000, 'valide'), sale(117, 5, 'carburant', 'montant', 3, 20000, 'valide'),
        sale(116, 5, 'produits', null, 3.4, 12000, 'annule'), sale(115, 4, 'carburant', 'index', 16, 310000, 'valide')
      ],
      registers: [{ id: 1, name: 'Caisse principale', balance: 1845000 }, { id: 2, name: 'Caisse boutique', balance: 312500 }],
      movements: [
        { id: 1, created_at: iso(5), kind: 'encaissement', label: 'Versement du quart 4', amount: 450000 },
        { id: 2, created_at: iso(9), kind: 'depot_bancaire', label: 'Dépôt à la banque', amount: -800000 },
        { id: 3, created_at: iso(30), kind: 'decaissement', label: 'Achat fournitures', amount: -18500 }
      ]
    };
  }

  /* ===================== Routage des lectures + simulation des écritures ===================== */
  const READ_THROUGH = ['/me', '/appearance', '/branding', '/stations', '/notifications', '/settings', '/messaging', '/contracts', '/auth/session'];
  const READ_ROUTES = [
    [/^\/shifts\/current$/, d => d.currentShift], [/^\/shifts$/, d => d.shifts], [/^\/pumps\/status$/, d => d.pumpsStatus], [/^\/pumps$/, d => d.pumps],
    [/^\/products$/, d => d.products], [/^\/categories$/, d => d.categories], [/^\/sales$/, d => d.sales], [/^\/customers$/, d => d.customers],
    [/^\/suppliers$/, d => d.suppliers], [/^\/purchases$/, d => d.purchases], [/^\/employees$/, d => d.employees],
    [/^\/cash\/registers$/, d => d.registers], [/^\/cash\/movements$/, d => d.movements]
  ];
  const clone = v => JSON.parse(JSON.stringify(v));
  const notice = () => {
    if (Date.now() - state.lastToast < 1500) return; state.lastToast = Date.now();
    try { toast('Mode démonstration : action simulée, rien n\'est enregistré dans la vraie base.', 'success'); } catch (_) { /* toast indisponible */ }
  };

  /** Point d'entrée appelé par api() (app.js) tant que la démonstration est active : AUCUN appel réseau pour les données. */
  async function handle(method, p, body) {
    const path = String(p || '').split('?')[0];
    if (method !== 'GET') {
      if (method === 'POST' && path === '/auth/logout') return state.realFetch ? realApi(method, p, body) : { ok: true };
      notice();
      return { ok: true, demo: true, id: 9000 + Math.floor(Math.random() * 999) };
    }
    for (const [re, fn] of READ_ROUTES) if (re.test(path)) return clone(fn(dataset()));
    if (READ_THROUGH.some(x => path === x || path.startsWith(x + '/'))) return realApi(method, p, body);
    throw Object.assign(new Error('Cet écran n\'est pas disponible dans le mode démonstration.'), { status: 404, demo: true });
  }
  // Lectures de configuration (profil, apparence…) et déconnexion : seules requêtes réseau autorisées en démonstration.
  async function realApi(method, p, body) {
    const r = await state.realFetch('/api' + p, { method, headers: { 'Content-Type': 'application/json', ...(typeof TK !== 'undefined' && TK && { Authorization: 'Bearer ' + TK }) }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => null);
    if (!r.ok) throw Object.assign(new Error((j && j.error) || 'Erreur'), { status: r.status });
    return j;
  }

  /* ===================== Garde réseau : aucune écriture vers /api en démonstration ===================== */
  function installGuard() {
    if (state.realFetch) return;
    state.realFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      const method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
      if (state.active && /(^|\/\/[^/]+)\/api\//.test(url) && method !== 'GET' && !/\/api\/auth\/logout$/.test(url)) {
        return Promise.reject(Object.assign(new Error('Écriture bloquée : mode démonstration.'), { demo: true }));
      }
      return state.realFetch(input, init);
    };
  }
  function removeGuard() { if (state.realFetch) { window.fetch = state.realFetch; state.realFetch = null; } }

  /* ===================== Entrée / sortie du mode démonstration ===================== */
  const isAdmin = () => typeof ME !== 'undefined' && ME && !ME.is_global && typeof can === 'function' && (can('settings.edit') || can('user.manage'));
  function banner() {
    let b = document.getElementById('demo-banner');
    if (!state.active) { if (b) b.remove(); document.body.classList.remove('demo-on'); return; }
    if (!b) {
      b = document.createElement('div'); b.id = 'demo-banner'; b.setAttribute('role', 'alert');
      b.innerHTML = '<span>🧪 MODE DÉMONSTRATION – rien n\'est enregistré dans la vraie base</span><button type="button" onclick="demoLeave()">Quitter la démonstration</button>';
      document.body.appendChild(b);
    }
    document.body.classList.add('demo-on');
  }
  window.demoEnter = function () {
    if (!isAdmin()) { try { toast('Le mode démonstration est réservé aux administrateurs.', 'error'); } catch (_) { /* toast indisponible */ } return; }
    installGuard(); state.active = true; banner();
    if (typeof go === 'function') go('quart');
  };
  window.demoLeave = function () {
    state.active = false; banner(); removeGuard();
    if (typeof go === 'function') go('dash');
  };
  // Sécurité : plus d'utilisateur connecté (déconnexion, session expirée) = fin de la démonstration.
  setInterval(() => { if (state.active && (typeof ME === 'undefined' || !ME || typeof TK === 'undefined' || !TK)) { state.active = false; banner(); removeGuard(); } }, 2000);

  /* ===================== Aide : manuel, chapitres et boutons « ? » ===================== */
  /* Pagination du manuel du 20/12/2026 (logiciel 1.11.31, 203 pages, signets du PDF) — à mettre à jour si le PDF change. */
  // [titre, page version ordinateur, page version téléphone]
  const CHAPTERS = [
    ['1. Présentation de Station Manager Pro', 5, 7],
    ['2. Rôles, permissions et accès', 6, 9],
    ['3. Se connecter et premiers pas', 7, 11],
    ['4. Naviguer dans l\'application', 9, 14],
    ['5. Tableau de bord', 10, 17],
    ['5.1 Pilotage direction', 10, 17],
    ['5.2 Tableau de bord', 12, 22],
    ['5.3 Mon tableau de bord', 13, 27],
    ['5.4 Vue consolidée', 15, 32],
    ['5.5 Vue par station', 17, 37],
    ['5.6 Fin de journée', 18, 42],
    ['6. Exploitation', 21, 47],
    ['6.1 Ventes', 21, 47],
    ['6.2 Facturation', 23, 52],
    ['6.3 Prix du jour', 25, 57],
    ['6.4 Caisse et dépenses', 26, 61],
    ['6.5 Jour J', 28, 66],
    ['6.6 Quarts de service', 30, 70],
    ['6.7 Pompes et compteurs', 32, 75],
    ['6.8 Cuves et jaugeage', 33, 80],
    ['6.9 Historique des compteurs', 35, 85],
    ['6.10 Gestion des QR Codes', 37, 89],
    ['6.11 Produits et stock', 39, 94],
    ['6.12 Gestion des stocks', 41, 99],
    ['6.13 Prévision de rupture', 43, 104],
    ['6.14 Transferts de stock', 44, 108],
    ['6.15 Bon de commande', 46, 112],
    ['6.16 Risque des quarts', 48, 117],
    ['6.17 Clôture période', 49, 121],
    ['6.18 Alertes', 51, 126],
    ['6.19 Rapprochement', 53, 131],
    ['7. Gestion commerciale', 55, 136],
    ['7.1 Clients', 55, 136],
    ['7.2 Cartes flotte', 57, 141],
    ['7.3 Fidélité', 59, 146],
    ['7.4 Espace client', 60, 150],
    ['7.5 Fournisseurs et achats', 62, 154],
    ['7.6 Achats', 64, 159],
    ['7.7 Vendeurs & commissions', 66, 164],
    ['8. Ressources humaines', 68, 168],
    ['8.1 Employés', 68, 168],
    ['8.2 Tableau RH', 70, 173],
    ['8.3 Gestion RH', 72, 178],
    ['8.4 Alertes RH', 73, 183],
    ['8.5 Rapports RH', 75, 187],
    ['8.6 Audit RH', 77, 192],
    ['8.7 Mon espace RH', 78, 197],
    ['8.8 Présences', 80, 201],
    ['8.9 Congés', 81, 205],
    ['8.10 Heures sup.', 83, 210],
    ['8.11 Planning', 84, 214],
    ['8.12 Équipes', 86, 218],
    ['8.13 Contrats', 87, 223],
    ['8.14 Documents RH', 89, 227],
    ['8.15 Compétences', 90, 231],
    ['8.16 Formations', 92, 236],
    ['8.17 Évaluations', 93, 240],
    ['8.18 Sanctions & récompenses', 95, 245],
    ['8.19 Contrôle paie', 97, 250],
    ['8.20 Périodes paie', 98, 254],
    ['8.21 Règles de paie', 100, 259],
    ['8.22 Déclarations', 101, 264],
    ['8.23 Activation paie', 103, 268],
    ['9. Finance & rapports', 105, 273],
    ['9.1 Trésorerie', 105, 273],
    ['9.2 Créances & dettes', 107, 278],
    ['9.3 Commissions Mobile Money', 109, 283],
    ['9.4 Journal finance', 111, 288],
    ['9.5 Rapport client & marges', 113, 293],
    ['9.6 Rapports financiers', 115, 298],
    ['9.7 Contrôles financiers', 117, 303],
    ['9.8 Rapports', 118, 308],
    ['9.9 Exports', 120, 312],
    ['9.10 Archivage mensuel', 122, 317],
    ['9.11 Imports Excel', 123, 321],
    ['10. Comptabilité', 126, 326],
    ['10.1 Comptabilité', 126, 326],
    ['11. La Fiscalité', 128, 331],
    ['11.1 Fiscalité', 128, 331],
    ['11.2 Fiscalité · Profil', 130, 336],
    ['11.3 Estimation fiscale', 131, 340],
    ['11.4 Fiscalité · Modules', 133, 345],
    ['11.5 Fiscalité · Périodes', 135, 350],
    ['11.6 Fiscalité · Dashboard', 137, 355],
    ['11.7 Fiscalité · Échéances', 139, 360],
    ['11.8 Fiscalité · Pièces', 141, 365],
    ['11.9 Fiscalité · Journal', 143, 370],
    ['11.10 Fiscalité · Règles', 145, 375],
    ['11.11 Fiscalité · Complétude', 147, 380],
    ['11.12 Fiscalité · Activité', 148, 384],
    ['11.13 Fiscalité · Année', 150, 389],
    ['11.14 Fiscalité · Stockage', 152, 394],
    ['12. Messagerie', 154, 399],
    ['12.1 Messagerie', 154, 399],
    ['13. Administration', 156, 404],
    ['13.1 Utilisateurs', 156, 404],
    ['13.2 Rôles de mon équipe', 157, 408],
    ['13.3 Diffusion de messages', 159, 413],
    ['13.4 Paramètres station', 161, 417],
    ['13.5 Config. Dashboard', 162, 421],
    ['13.6 Modules RH', 164, 425],
    ['13.7 Licence & modules', 166, 430],
    ['13.8 Mes stations', 167, 434],
    ['13.9 Carte des stations', 169, 439],
    ['13.10 Journal d\'audit', 171, 443],
    ['13.11 Audit filtré', 172, 448],
    ['14. Mon profil & aide', 174, 452],
    ['14.1 Mon profil', 174, 452],
    ['14.2 Premiers pas', 176, 457],
    ['14.3 Manuel & aide', 178, 462],
    ['14.4 Besoin d\'aide', 179, 467],
    ['15. Autres écrans', 181, 471],
    ['15.1 Abonnement', 181, 471],
    ['15.2 Synthèse hebdo', 183, 476],
    ['15.3 Justificatifs', 184, 480],
    ['15.4 File hors-ligne', 186, 484],
    ['15.5 À venir', 187, 488],
    ['15.6 Config. alertes', 189, 492],
    ['15.7 Règles notification', 190, 497],
    ['15.8 Santé alertes auto', 192, 502],
    ['15.9 A propos de Manager PRO', 194, 507],
    ['Annexe A — Matrice écrans × rôles', 196, 511],
    ['Annexe B — Permissions de chaque rôle', 198, 514],
    ['Annexe C — Glossaire', 199, 516],
    ['Annexe D — Dépannage général', 200, 518],
    ['Annexe E — Index des fonctionnalités', 201, 519],
    ['Annexe F — Contact et assistance', 203, 522]
  ];
  const HELP = { quart: 30, clot: 30, ventes: 21, pompes: 32, prod: 39, stock: 41, cuves: 33, four: 62, cli: 55, flotte: 57, caisse: 26, treso: 105, mmcomm: 109, emp: 68, alert: 51, alertcfg: 189, notifrules: 190, alerthealth: 192, rapports: 118, eod: 18, profit: 113, compta: 126, fiscalhub: 128, fiscal: 130, fiscal2: 133, fiscal3: 135, fiscalest: 131, fiscaldash: 137, fiscaldl: 139, fiscalcheck: 141, fiscalaudit: 143, fiscalrulesview: 145, fiscalscore: 147, fiscalactivity: 148, fiscalyear: 150, fiscalstorage: 152, stations: 167, carte: 169, onboard: 176, aide: 178, besoin_aide: 179, teamroles: 157, roles: 6, dash: 12, direction: 10, moidash: 13, consolidee: 15, parstation: 17, offlineq: 186, moi: 174, licence: 166, subscription: 181, factures: 23, prixjour: 25, jour: 28, bcommande: 46, achats: 64, vendeurs: 66, dettes: 107, histcompteurs: 35, qrcodes: 37, previsions: 43, transferts: 44, risque: 48, periodlock: 49, reconcile: 53, fidelite: 59, espaceclient: 60, ctrlfin: 117, fin: 115, finevents: 111, exports: 120, archive: 122, imports: 123, param: 156, msgroles: 159, settings_hub: 161, dashcfg: 162, rhsettings: 164, audit: 171, auditx: 172, synthese: 183, justificatifs: 184, avenir: 187, apropos: 194, msg: 154, rhdash: 70, rh: 72, rhalerts: 73, rhr: 75, audrh: 77, rhme: 78, rhatt: 80, rhleaves: 81, rhot: 83, rhsched: 84, rhteams: 86, rhcontracts: 87, rhdocs: 89, rhskills: 90, rhtrain: 92, rheval: 93, rhdisc: 95, rhctl: 97, rhperiods: 98, rhrules: 100, declarations: 101, act: 103 };
  // Les pages demandées (HELP, MODAL_HELP) sont celles de la version ordinateur ; sur téléphone elles sont converties.
  const isPhone = () => Math.min(window.innerWidth, window.screen.width, window.screen.height) <= 600;
  const pageFor = (page, phone) => { const c = phone && CHAPTERS.find(x => x[1] === page); return c ? c[2] : page; };
  const manualUrl = (page, phone = isPhone()) => (phone ? MANUAL_TEL : MANUAL) + (page ? '#page=' + pageFor(page, phone) : '');
  window.openManual = page => window.open(manualUrl(page), '_blank', 'noopener');

  function helpButton(k) {
    const ttl = document.getElementById('ttl'); if (!ttl) return;
    let b = document.getElementById('help-btn');
    const page = HELP[k];
    if (!page) { if (b) b.hidden = true; return; }
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.id = 'help-btn'; b.className = 'b2 icon-btn help-btn';
      b.textContent = '?'; b.setAttribute('aria-label', 'Aide : ouvrir le chapitre correspondant du manuel');
      ttl.after(b);
    }
    b.hidden = false; b.dataset.page = String(page);
    b.title = 'Aide : chapitre correspondant du manuel (page ' + pageFor(page, isPhone()) + ')';
    b.onclick = () => openManual(page);
  }
  if (typeof window.go === 'function') {
    const prevGo = window.go;
    window.go = async function (k, a) { const r = await prevGo.call(this, k, a); try { helpButton(k); } catch (_) { /* aide facultative */ } return r; };
  }
  // « ? » dans les fenêtres difficiles (ouverture de quart, vente de carburant, correction d'index, commande)
  const MODAL_HELP = [[/Ouverture de quart/i, 30], [/Vente (de|d.un) carburant|vente carburant/i, 21], [/Corriger index/i, 32], [/Nouvelle commande|Commande fournisseur|Achat/i, 46], [/Clôture/i, 30], [/Dépense/i, 26], [/Nouveau client|Client/i, 55]];
  function decorateModal() {
    const m = document.getElementById('m'); if (!m || m.querySelector('.help-q')) return;
    const h = m.querySelector('h3, h2'); if (!h) return;
    const hit = MODAL_HELP.find(([re]) => re.test(h.textContent || '')); if (!hit) return;
    const q = document.createElement('button'); q.type = 'button'; q.className = 'b2 help-q'; q.textContent = '?'; q.title = 'Aide : voir le chapitre du manuel';
    q.onclick = () => openManual(hit[1]); h.appendChild(q);
  }
  (function watchModal() {
    const m = document.getElementById('m'); if (!m) return setTimeout(watchModal, 500);
    new MutationObserver(() => decorateModal()).observe(m, { childList: true, subtree: true });
  })();

  /* ===================== Page « Manuel d'utilisation & aide » (menu Mon profil & aide) ===================== */
  async function vAide() {
    const phone = isPhone();
    const rows = CHAPTERS.map(([t, pg, tel]) => `<tr><td>${esc(t)}</td><td>page ${phone ? tel : pg}</td><td><button class="b2" onclick="openManual(${pg})">Ouvrir</button></td></tr>`).join('');
    const demoCard = isAdmin() ? `<div class="card" style="text-align:left;margin-top:14px">
        <h3 style="margin-top:0">🧪 Mode démonstration</h3>
        <p style="color:var(--m);font-size:13px">Pour former un nouvel employé <b>sans toucher aux vraies données</b> : une station fictive (« Badialan 3 ») avec pompes, produits, clients, fournisseurs et employés d'exemple.
        Un bandeau orange reste affiché en haut de l'écran. <b>Rien n'est lu ni enregistré dans la vraie base</b> ; recharger la page quitte la démonstration.</p>
        <button onclick="demoEnter()">Entrer en mode démonstration</button>
      </div>` : '';
    return `<h2 style="margin-top:0">Manuel d'utilisation & aide</h2>
      <div class="card" style="text-align:left">
        <p style="margin-top:0">Le guide complet de Manager Pro, en français simple, avec des images de l'écran.</p>
        <a class="btn" href="${phone ? MANUAL_TEL : MANUAL}" target="_blank" rel="noopener" style="display:inline-block;padding:10px 16px;border-radius:10px;background:var(--p);color:var(--on-p);text-decoration:none;font-weight:600">📘 Ouvrir le manuel d'utilisation (PDF)</a>
        <p style="font-size:13px"><a href="${phone ? MANUAL : MANUAL_TEL}" target="_blank" rel="noopener">Ouvrir la version ${phone ? 'ordinateur' : 'téléphone'}</a></p>
        <p style="color:var(--m);font-size:13px">Astuce : le bouton « ? » en haut de certaines pages (Quarts, Clôture, Ventes, Pompes, Achats…) ouvre directement le bon chapitre.</p>
      </div>
      <h3 style="margin:18px 0 8px">Aller directement à un chapitre</h3>
      <div class="tw"><table><thead><tr><th>Chapitre</th><th>Page</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>${demoCard}`;
  }
  Object.assign(V, { aide: ['Manuel & aide', '*'] });
  Object.assign(VM, { aide: vAide });
  if (typeof NAV_ICONS !== 'undefined') NAV_ICONS.aide = '📘';

  window.SMP_DEMO = { handle, installGuard, removeGuard, state, dataset, isAdmin };   // utilisé par app.js (api) et par les tests
})();
