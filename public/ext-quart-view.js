/* Quart en cours — mise en page « tableau de bord » (maquette validée).
 * Données : GET /shifts/current (quart, totaux, équipe, pumps[] avec recette / volume / ventes par pompe).
 * Utilisé par vQuart (app.js) ; si absent, l'ancien bloc reste affiché. Aucune donnée n'est inventée :
 * photo de la fiche employé si elle existe, sinon initiales. */
(function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Montants du quart : entiers en FCFA, comme la maquette (« 5 000 FCFA »).
  const money = n => Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: 0 }) + ' ' + (window.CUR || 'FCFA');
  const num = (n, d = 0) => Number(n || 0).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const ini = name => String(name || '').trim().split(/\s+/).slice(0, 2).map(w => w.charAt(0).toUpperCase()).join('') || '—';
  const SVG = (d) => '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const ICON = {
    pump: SVG('<rect x="4" y="3" width="10" height="18" rx="1.5"/><path d="M14 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-2-2"/><path d="M7 7h4"/>'),
    clock: SVG('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    wallet: SVG('<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M16 12h2"/><path d="M3 9h18"/>'),
    chart: SVG('<path d="M4 19V5"/><path d="M4 19h16"/><path d="M8 15l4-4 3 3 5-6"/>'),
    card: SVG('<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>'),
    drop: SVG('<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>'),
    receipt: SVG('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>'),
    person: SVG('<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>'),
    cart: SVG('<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M3 4h2l2.5 11h10L20 7H6"/>'),
    gap: SVG('<path d="M12 3v18M5 8h14M5 16h14"/>')
  };

  // Sommes d'une liste pour des employés donnés.
  const ofEmps = (list, ids) => (list || []).filter(x => ids.includes(Number(x.employee_id)));
  const total = list => list.reduce((a, x) => a + Number(x.amount || 0), 0);
  let current = null;

  // Détail ouvert par les tuiles « Ventes de produits » et « Crédit », regroupé par employé.
  window.qvDetail = function (kind) {
    const cu = current || {}, list = (kind === 'debts' ? cu.debts : cu.sold_products) || [];
    const name = id => ((cu.team || []).find(t => Number(t.id) === Number(id)) || {}).name || 'Non attribué à un employé';
    const groups = new Map();
    list.forEach(x => { const k = name(x.employee_id); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); });
    const body = [...groups].map(([who, l]) => '<h4>' + esc(who) + ' : ' + money(total(l)) + '</h4><ul>' + l.map(x => '<li>' +
      (kind === 'debts' ? esc(x.customer || 'Client') : esc(x.product) + ' × ' + num(x.qty, 0)) + ' : ' + money(x.amount) + '</li>').join('') + '</ul>').join('');
    modal('<h3>' + (kind === 'debts' ? 'Dettes accordées' : 'Produits vendus') + ' par employé</h3>' + (body || '<p>Rien pour ce quart.</p>') +
      '<div class="r"><button type="button" class="b2" onclick="closeM()">Fermer</button></div>');
  };

  function tile(label, icon, value, sub, detail) {
    if (detail) return '<div class="qv-tile qv-click" role="button" tabindex="0" onclick="qvDetail(\'' + detail + '\')" onkeydown="if(event.key===\'Enter\')qvDetail(\'' + detail + '\')"><span class="qv-tico">' + icon + '</span><div><small>' + esc(label) + ' ▸</small><b>' + value + '</b></div></div>';
    return '<div class="qv-tile"><span class="qv-tico">' + icon + '</span><div><small>' + esc(label) + '</small>' +
      '<b>' + value + '</b>' + (sub ? '<em>' + sub + '</em>' : '') + '</div></div>';
  }

  // Recette et volume par produit (Gasoil, Super…). Sans vente : une ligne « Recette » à 0.
  function productRows(p) {
    const list = (p.products || []).filter(x => Number(x.recette) || Number(x.volume));
    if (!list.length) return '<li><span>' + ICON.drop + ' Recette</span><b>' + money(0) + '</b></li>';
    return list.map(x => '<li><span>' + ICON.drop + ' Recette ' + esc(x.name) + '</span><b>' + money(x.recette) + '</b></li>' +
      '<li><span>' + ICON.chart + ' Volume ' + esc(x.name) + '</span><b>' + num(x.volume, 0) + ' litre</b></li>').join('');
  }

  // Photo de la fiche employé (chargée par hydrateImages), sinon initiales.
  const avatar = e => '<div class="qv-av">' + (e.has_photo
    ? '<img data-ent="employees" data-id="' + Number(e.id) + '" data-name="' + esc(e.name) + '" alt="' + esc(e.name) + '">'
    : esc(ini(e.name))) + '</div>';

  // Tous les employés du quart, avec ou sans pompe.
  function teamHtml(cu, pumps) {
    const team = Array.isArray(cu.team) ? cu.team : [];
    const pumpNames = t => pumps.filter(p => (t.pump_ids || []).map(Number).includes(Number(p.pump_id))).map(p => 'Pompe ' + p.number).join(', ');
    return '<div class="qv-team"><h3>Employés du quart</h3>' + (team.length
      ? '<ul>' + team.map(t => '<li>' + avatar(t) + '<div><b>' + esc(t.name) + '</b><small>' + esc([t.role || 'Employé', pumpNames(t) || 'Sans pompe'].join(' – ')) + '</small>' + (pumpNames(t) ? '' : '<small>Produits : ' + money(total(ofEmps(cu.sold_products, [Number(t.id)]))) + ' · Dettes : ' + money(total(ofEmps(cu.debts, [Number(t.id)]))) + '</small>') + '</div></li>').join('') + '</ul>'
      : '<p>Aucun employé enregistré sur ce quart.</p>') + '</div>';
  }

  function pumpCard(p, team, cu, seen) {
    // Un employé affecté à plusieurs pompes : ses produits et dettes ne sont comptés que sur la première.
    const ids = (p.employees || []).map(e => Number(e.id)).filter(id => !seen.has(id));
    ids.forEach(id => seen.add(id));
    const extra = ids.length ? '<li><span>' + ICON.cart + ' Produits vendus</span><b>' + money(total(ofEmps(cu.sold_products, ids))) + '</b></li>' +
      '<li><span>' + ICON.card + ' Dettes accordées</span><b>' + money(total(ofEmps(cu.debts, ids))) + '</b></li>' : '';
    const on = (p.employees || []).length > 0;
    const who = on ? p.employees.map(e => e.name).filter(Boolean).join(' · ') : 'Aucun employé affecté';
    const role = on ? (p.employees[0].role || 'Employé') : '—';
    // Total de l'employé : carburant de la pompe + produits qu'il a vendus (les dettes sont déjà dans ces ventes).
    const sold = total(ofEmps(cu.sold_products, ids));
    const soldN = ofEmps(cu.sold_counts, ids).reduce((a, x) => a + Number(x.n || 0), 0);
    return '<article class="qv-pump">' +
      '<header><span class="qv-pico">' + ICON.pump + '</span><b>Pompe ' + esc(p.number) + '</b>' +
      '<span class="qv-chip ' + (on ? 'ok' : 'off') + '">' + (on ? 'Affectée' : 'Non affectée') + '</span></header>' +
      '<div class="qv-pbody">' + (on
        ? '<div class="qv-avs">' + p.employees.map(e => avatar(team.find(t => Number(t.id) === Number(e.id)) || e)).join('') + '</div>'
        : '<div class="qv-av off">–</div>') +
      '<div class="qv-pname"><b>' + esc(who) + '</b><small>' + esc(role) + ' – ' + esc(p.name || ('Pompe ' + p.number)) + '</small></div>' +
      '<ul class="qv-pstats">' + productRows(p) +
      '<li><span>' + ICON.receipt + ' Nombre de ventes</span><b>' + num(Number(p.n || 0) + soldN, 0) + '</b></li>' + extra +
      '</ul></div>' +
      '<footer><span>Total recette Pompe ' + esc(p.number) + (sold ? ' (carburant + produits)' : '') + '</span><b>' + money(Number(p.recette || 0) + sold) + '</b></footer>' +
      '</article>';
  }

  // Actions du quart (mêmes droits qu'avant : vente, dépense, anomalie, clôture).
  function actions(cu) {
    const ok = k => typeof can === 'function' && can(k);
    return [
      ok('sale.create') ? '<button type="button" class="qv-scan" onclick="openScanSale()">📷 Vente par scan</button>' : '',
      ok('sale.create') ? '<button type="button" class="b2" onclick="addS()">＋ Vente</button>' : '',
      ok('expense.create') ? '<button type="button" class="b2" onclick="addX()">Dépense</button>' : '',
      ok('sale.create') ? '<button type="button" class="b2" onclick="anom(' + Number(cu.id) + ')">Déclarer une anomalie</button>' : '',
      ok('shift.close') ? '<button type="button" onclick="go(\'clot\')">Clôturer le quart</button>' : '',
      ok('shift.cancel') ? '<button type="button" class="b2" style="color:#b91c1c;border-color:#b91c1c" onclick="cancelShift(' + Number(cu.id) + ',' + Number(cu.number) + ')">Annuler le quart</button>' : ''
    ].join('');
  }
  function anomaliesHtml(cu) {
    const list = Array.isArray(cu.anomalies) ? cu.anomalies : [];
    return list.length ? '<div class="qv-anoms">' + list.map(a => '<span class="qv-anom">⚠ ' + esc(a.description) + '</span>').join('') + '</div>' : '';
  }

  // Annulation du quart en cours : motif obligatoire, confirmation explicite.
  window.cancelShift = function (id, number) {
    modal('<h3>Annuler le quart N° ' + Number(number) + ' ?</h3>' +
      '<p>Ses ventes et ses dépenses seront annulées ; le stock, la caisse et les crédits clients seront rétablis. Cette action est définitive.</p>' +
      '<label>Motif (obligatoire)<textarea id="qc-reason" rows="3" maxlength="500"></textarea></label>' +
      '<div class="r"><button type="button" class="b2" onclick="closeM()">Retour</button><button type="button" id="qc-ok">Confirmer l’annulation</button></div>');
    $('#qc-ok').onclick = async () => {
      const reason = $('#qc-reason').value.trim();
      if (reason.length < 3) return toast('Indiquez le motif de l’annulation', 'error');
      const btn = $('#qc-ok'); btn.disabled = true;
      try { await Po('/shifts/' + Number(id) + '/cancel', { reason }); closeM(); toast('Quart annulé', 'success'); go('quart'); }
      catch (e) { btn.disabled = false; toast(errMsg(e), 'error'); }
    };
  };

  // Accueil employé : la même carte que l'écran du quart, avec les seuls chiffres du compte (GET /shifts/current?own=1).
  window.quartMesCartesHtml = function (cu, nom) {
    const q = cu || {}, team = q.team || [], pumps = q.pumps || [], seen = new Set();
    const fuel = pumps.reduce((a, p) => a + Number(p.recette || 0), 0);
    const orphan = Math.max(0, Number((q.fuel_declared || {}).total || 0) - fuel);
    const shop = Number((q.sales || {}).total || 0);
    const cards = pumps.map(p => pumpCard(p, team, q, seen));
    if (!pumps.length) {
      const debt = Number((q.credit || {}).total || 0), n = Number((q.sales || {}).n || 0) + Number((q.fuel_declared || {}).n || 0);
      const li = (icon, label, v) => '<li><span>' + icon + ' ' + label + '</span><b>' + v + '</b></li>';
      cards.push('<article class="qv-pump"><header><span class="qv-pico">' + ICON.pump + '</span><b>Mes ventes</b><span class="qv-chip off">' + (q.id ? 'Sans pompe' : 'Aucun quart') + '</span></header>' +
        '<div class="qv-pbody"><div class="qv-av">' + esc(ini(nom)) + '</div><div class="qv-pname"><b>' + esc(nom) + '</b><small>Employé</small></div><ul class="qv-pstats">' +
        li(ICON.drop, 'Recette', money(orphan)) + li(ICON.receipt, 'Nombre de ventes', num(n)) + li(ICON.cart, 'Produits vendus', money(shop)) + li(ICON.card, 'Dettes accordées', money(debt)) +
        '</ul></div><footer><span>Total recette</span><b>' + money(orphan + shop) + '</b></footer></article>');
    } else if (orphan || pumps.length > 1) {
      cards.push('<article class="qv-pump"><footer><span>Ma recette totale' + (orphan ? ' (dont ' + money(orphan) + ' sans pompe)' : '') + '</span><b>' + money(fuel + orphan + shop) + '</b></footer></article>');
    }
    return '<section class="qv qv-mine" aria-label="Mes ventes"><div class="qv-pumps">' + cards.join('') + '</div></section>';
  };

  // Accueil administrateur : les seules cartes de pompe du quart en cours.
  window.quartPompesHtml = function (cu) {
    const idle = (cu.idle_pump_ids || []).map(Number), seen = new Set();
    const pumps = (cu.pumps || []).filter(p => !idle.includes(Number(p.pump_id)));
    return pumps.length ? '<div class="qv qv-mine"><div class="qv-pumps">' + pumps.map(p => pumpCard(p, cu.team || [], cu, seen)).join('') + '</div></div>' : '';
  };

  window.quartPanelHtml = function (cu, opts) {
    current = cu;
    const idle = (cu.idle_pump_ids || []).map(Number);
    const pumps = (Array.isArray(cu.pumps) ? cu.pumps : []).filter(p => !idle.includes(Number(p.pump_id)));
    const prodTotal = Number((cu.sales || {}).total || 0), prodN = Number((cu.sales || {}).n || 0);
    const fuelTotal = pumps.reduce((a, p) => a + Number(p.recette || 0), 0);
    const fuelLiters = pumps.reduce((a, p) => a + Number(p.volume || 0), 0);
    const fuelN = pumps.reduce((a, p) => a + Number(p.n || 0), 0);
    const general = prodTotal + fuelTotal;
    const gap = cu.cash_gap != null ? money(cu.cash_gap) : '—';
    const liters = Number((cu.fuel_declared || {}).liters || fuelLiters);
    return '<section class="qv" aria-label="Quart en cours">' +
      '<div class="qv-top">' +
        '<div class="qv-id"><span class="qv-idico">' + ICON.pump + '</span>' +
          '<div><h2>Quart N° ' + esc(cu.number) + '</h2>' +
          '<span class="qv-open">✔ OUVERT</span>' + (opts && opts.past ? ' <span class="qv-open past">passé</span>' : '') + '</div>' +
          '<div class="qv-clock">' + ICON.clock + '<span id="shift-timer" data-start="' + esc(cu.opened_at) + '" title="Temps écoulé depuis l\'ouverture du quart">00:00:00</span></div>' +
        '</div>' +
        '<div class="qv-kpis">' +
          tile('Caisse initiale', ICON.wallet, money(cu.opening_cash)) +
          tile('Ventes de produits', ICON.chart, money(prodTotal), '', 'sold_products') +
          tile('Crédit', ICON.card, money((cu.credit || {}).total || 0), '', 'debts') +
          tile('Carburant déclaré', ICON.drop, num(liters, 0) + ' L') +
          tile('Dépense', ICON.receipt, money((cu.expenses || {}).total || 0)) +
          tile('Chef de quart', ICON.person, esc(cu.chief || '—')) +
        '</div>' +
      '</div>' +
      '<div class="qv-actions">' + actions(cu) + '</div>' +
      anomaliesHtml(cu) +
      '<div class="qv-total">' +
        '<div class="qv-tlabel"><span class="qv-tico big">' + ICON.gap + '</span><b>Total Général du Quart</b></div>' +
        '<div class="qv-tamount">' + money(general) + '</div>' +
        '<div class="qv-tstat"><span>' + ICON.drop + ' Total Litres</span><b>' + num(fuelLiters, 0) + ' L</b></div>' +
        '<div class="qv-tstat"><span>' + ICON.cart + ' Total Ventes</span><b>' + num(prodN + fuelN, 0) + '</b></div>' +
        '<div class="qv-tstat"><span>' + ICON.gap + ' Écart Caisse</span><b>' + gap + '</b></div>' +
      '</div>' +
      teamHtml(cu, pumps) +
      '<div class="qv-pumps' + (pumps.length > 2 ? ' qv-many' : '') + '">' + (pumps.length ? pumps.map((p => x => pumpCard(x, cu.team || [], cu, p))(new Set())).join('') : '<p class="qv-empty">Aucune pompe active sur cette station.</p>') + '</div>' +
    '</section>';
  };
})();
