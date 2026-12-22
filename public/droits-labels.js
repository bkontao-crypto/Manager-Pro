/* Droits du contrat en français simple. Un seul dictionnaire, pour l'écran (Super Admin et compte client)
   et pour l'export PDF du serveur. Les codes techniques restent inchangés : seul l'affichage est traduit. */
(function (root) {
  'use strict';
  // [famille, libellé, codes]. Plusieurs codes d'une même fonction = une seule ligne.
  const DEF = [
    ['Ventes et carburant', 'Vendre (carburant et produits)', 'sales'],
    ['Ventes et carburant', 'Ouvrir et clôturer les quarts de travail', 'shifts'],
    ['Ventes et carburant', 'Gérer les pompes et les compteurs', 'pumps'],
    ['Ventes et carburant', 'Vendre au nom d’un employé en scannant un code QR', 'qr_delegate'],
    ['Ventes et carburant', 'Imprimer les reçus', 'receipts'],
    ['Ventes et carburant', 'Bilan de fin de journée', 'eod'],
    ['Ventes et carburant', 'Vérifier que les pompes et les ventes concordent', 'reconcile view_reconcile'],
    ['Ventes et carburant', 'Bloquer une période terminée pour qu’elle ne soit plus modifiée', 'period_lock view_periodlock'],
    ['Ventes et carburant', 'Fixer le prix du jour', 'view_prixjour'],
    ['Ventes et carburant', 'Voir les anciens prix du carburant', 'price_history'],
    ['Ventes et carburant', 'Voir l’historique des compteurs', 'view_histcompteurs'],
    ['Ventes et carburant', 'Repérer les quarts à risque', 'view_risque'],
    ['Stocks et achats', 'Suivre le stock', 'stock'],
    ['Stocks et achats', 'Suivre et mesurer les cuves', 'tanks view_cuves'],
    ['Stocks et achats', 'Être averti avant une rupture de stock', 'view_previsions'],
    ['Stocks et achats', 'Déplacer du stock entre stations', 'view_transferts'],
    ['Stocks et achats', 'Enregistrer les achats', 'purchases'],
    ['Stocks et achats', 'Faire des bons de commande', 'view_bcommande'],
    ['Stocks et achats', 'Gérer les fournisseurs', 'suppliers'],
    ['Clients', 'Gérer les clients et leurs dettes', 'customers'],
    ['Clients', 'Faire des factures aux clients', 'billing can_use_billing view_factures'],
    ['Clients', 'Cartes carburant pour les entreprises (flottes)', 'fleet view_flotte'],
    ['Clients', 'Points de fidélité', 'loyalty view_fidelite'],
    ['Clients', 'Espace privé pour vos clients', 'portal view_espaceclient'],
    ['Argent et comptes', 'Gérer la caisse et les finances', 'finance can_access_finance'],
    ['Argent et comptes', 'Trésorerie : argent disponible, créances et dettes', 'treasury view_treso'],
    ['Argent et comptes', 'Commissions Mobile Money', 'mm_commission view_mmcomm'],
    ['Argent et comptes', 'Journal des opérations d’argent', 'view_finevents'],
    ['Argent et comptes', 'Contrôles de l’argent', 'view_ctrlfin'],
    ['Argent et comptes', 'Voir les bénéfices et les marges', 'profit view_profit'],
    ['Employés et paie', 'Fiches des employés', 'employees'],
    ['Employés et paie', 'Ressources humaines', 'hr can_access_hr'],
    ['Employés et paie', 'Gestion complète des ressources humaines', 'can_manage_hr'],
    ['Employés et paie', 'Paie : assurance maladie (AMO)', 'payroll_amo'],
    ['Employés et paie', 'Paie : sécurité sociale (INPS)', 'payroll_inps'],
    ['Employés et paie', 'Paie : impôt sur les salaires (ITS)', 'payroll_its'],
    ['Employés et paie', 'Paie : charges de l’employeur', 'payroll_charges'],
    ['Employés et paie', 'Les employés voient leurs bulletins de paie', 'employee_portal_payslips'],
    ['Employés et paie', 'Les employés voient leurs commissions', 'employee_portal_commissions'],
    ['Employés et paie', 'Commissions des vendeurs et pompistes', 'seller_commissions view_vendeurs'],
    ['Rapports et pilotage', 'Voir les rapports', 'reports can_view_reports'],
    ['Rapports et pilotage', 'Télécharger les rapports (PDF, Excel)', 'can_export_reports'],
    ['Rapports et pilotage', 'Rapports détaillés', 'can_view_advanced_reports'],
    ['Rapports et pilotage', 'Choisir les couleurs des rapports', 'report_colors can_customize_report_exports'],
    ['Rapports et pilotage', 'Tableau de direction', 'direction view_direction'],
    ['Rapports et pilotage', 'Mon tableau de bord', 'view_moidash'],
    ['Rapports et pilotage', 'Vue de toutes les stations ensemble', 'multistation view_consolidee'],
    ['Rapports et pilotage', 'Vue station par station', 'view_parstation'],
    ['Rapports et pilotage', 'Carte des stations', 'view_carte'],
    ['Messages et alertes', 'Messagerie entre les utilisateurs', 'messaging can_use_messaging'],
    ['Messages et alertes', 'Envoyer des fichiers dans les messages', 'messaging_attachments'],
    ['Messages et alertes', 'Discussions de groupe', 'messaging_groups'],
    ['Messages et alertes', 'Envoyer un message à tout le monde', 'messaging_broadcast view_msgroles'],
    ['Messages et alertes', 'Contacter l’assistance Manager PRO', 'messaging_support'],
    ['Messages et alertes', 'Alertes et rapports envoyés automatiquement', 'auto_alerts can_use_auto_alerts'],
    ['Messages et alertes', 'Choisir ses alertes', 'view_alertcfg'],
    ['Messages et alertes', 'Choisir quand être averti', 'view_notifrules'],
    ['Messages et alertes', 'Alertes sur le téléphone', 'mobile'],
    ['Réglages et personnalisation', 'Réglages de la station', 'can_access_settings'],
    ['Réglages et personnalisation', 'Réglages avancés (paie, comptabilité)', 'can_access_advanced_settings'],
    ['Réglages et personnalisation', 'Choisir les rôles de son équipe', 'view_teamroles'],
    ['Réglages et personnalisation', 'Changer les couleurs et l’apparence', 'personalization can_access_personalization can_personalize'],
    ['Réglages et personnalisation', 'Signature sur les documents', 'can_customize_signature'],
    ['Réglages et personnalisation', 'Gérer les services de la station', 'can_manage_services'],
    ['Réglages et personnalisation', 'Importer des données depuis Excel', 'imports view_imports'],
    ['Réglages et personnalisation', 'Archiver les données chaque mois', 'view_archive'],
    ['Réglages et personnalisation', 'Voir les nouveautés à venir', 'can_view_coming_soon'],
    ['Réglages et personnalisation', 'Mode d’essai (démonstration)', 'demo_mode'],
    ['Comptabilité', 'Comptabilité (OHADA)', 'accounting can_access_accounting'],
    ['Comptabilité', 'Saisir des écritures comptables', 'accounting_entries'],
    ['Comptabilité', 'Suivre le matériel et son usure (immobilisations)', 'accounting_assets'],
    ['Comptabilité', 'Calculer la TVA', 'accounting_vat'],
    ['Comptabilité', 'Clôturer l’année comptable', 'accounting_closing'],
    ['Comptabilité', 'Télécharger les comptes', 'accounting_export'],
    ['Impôts', 'Module impôts', 'fiscal can_access_fiscal'],
    ['Impôts', 'Estimer les impôts à payer', 'can_fiscal_estimates'],
    ['Impôts', 'Télécharger les documents d’impôts', 'can_fiscal_exports'],
    ['Impôts', 'Préparer les déclarations', 'can_fiscal_prepare'],
    ['Impôts', 'Suivre les dates limites', 'can_fiscal_deadlines'],
    ['Impôts', 'TVA', 'fiscal_tva'],
    ['Impôts', 'Impôt synthétique', 'fiscal_synthetique'],
    ['Impôts', 'Impôt sur les bénéfices des commerçants (IBIC)', 'fiscal_ibic'],
    ['Impôts', 'Impôt sur les sociétés (IS)', 'fiscal_is'],
    ['Impôts', 'Impôt sur les salaires (ITS)', 'fiscal_its'],
    ['Impôts', 'Patente (CFE)', 'fiscal_cfe'],
    ['Impôts', 'Taxe formation professionnelle (TFP)', 'fiscal_tfp'],
    ['Impôts', 'Taxe logement', 'fiscal_logement'],
    ['Impôts', 'Impôts retenus à la source', 'fiscal_retenues'],
    ['Impôts', 'Autres impôts et taxes', 'fiscal_autres']
  ];

  /* Fonctions incluses, par famille : au moins un des codes est activé et aucun n'est coupé
     (un onglet coupé ou un module coupé suffit à retirer la fonction). */
  function familles(features) {
    const f = features || {}, m = f.modules || {};
    const out = new Map();
    DEF.forEach(([famille, label, codes]) => {
      const values = [];
      codes.split(' ').forEach(k => { [f[k], m[k]].forEach(v => { if (typeof v === 'boolean') values.push(v); }); });
      if (!values.includes(true) || values.includes(false)) return;
      if (!out.has(famille)) out.set(famille, []);
      out.get(famille).push(label);
    });
    return [...out].map(([titre, libelles]) => ({ titre, libelles }));
  }
  const api = { familles, liste: f => familles(f).reduce((a, x) => a.concat(x.libelles), []), codes: DEF.reduce((a, x) => a.concat(x[2].split(' ')), []) };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DroitsContrat = api;
})(typeof window !== 'undefined' ? window : this);
