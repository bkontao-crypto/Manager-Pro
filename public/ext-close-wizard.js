/* Clôture de quart par étapes (fenêtre) + rapport de fin de quart.
 * Les champs gardent les mêmes identifiants que l'ancien écran : cbody(), le brouillon hors ligne et le serveur sont inchangés.
 * « Comptage à l'aveugle » : aucun montant attendu avant le bilan, où les remises sont verrouillées. */
(function () {
  'use strict';
  var oldClot = typeof VM !== 'undefined' && VM.clot;
  if (!oldClot) return;
  var W = null;   // état de la fenêtre : { cu, cl, extra, steps, i }

  var h = function (v) { return esc(v == null ? '' : v); };
  var el = function (id) { return document.getElementById(id); };
  var val = function (id) { var e = el(id); return e ? String(e.value).trim() : ''; };
  var num = function (id) { return parseFloat(val(id)) || 0; };
  var lockKey = function () { return 'smp-close-lock:' + W.cu.id; };
  var line = function (label, value, cls) { return '<div class="cwz-r"><span>' + label + '</span><span class="' + (cls || '') + '">' + value + '</span></div>'; };
  var card = function (inner) { return '<div class="cwz-card">' + inner + '</div>'; };
  var field = function (id, label, extra) { return '<div class="cwz-r"><label for="' + id + '">' + label + '</label><input id="' + id + '" type="number" inputmode="decimal" step="any" min="0" ' + (extra || 'data-money') + '></div>'; };
  var gapCls = function (v) { return v < -0.004 ? 'cwz-bad' : 'cwz-ok'; };
  var signed = function (v) { return (v > 0.004 ? '+ ' : '') + f(v); };
  var qty = function (v, unit) { return fl(v) + ' ' + h(unit || ''); };
  var productLabel = function (p) {
    var main = p.product_type || p.product, more = [p.brand, p.pack_format].filter(Boolean).join(' · ');
    return '<b>' + h(main) + '</b><small>' + h([p.product_type ? p.product : '', more].filter(Boolean).join(' · ')) + '</small>';
  };
  var byCategory = function (list, row) {
    var groups = {};
    list.forEach(function (p) { (groups[p.category] = groups[p.category] || []).push(p); });
    return Object.keys(groups).map(function (k) { return card('<div class="cwz-h">' + h(k) + '</div>' + groups[k].map(row).join('')); }).join('');
  };

  /* ---------- étapes ---------- */
  function payFields(e) {
    return field(e ? 'ec' + e : 'cp', e ? 'Espèces remises' : 'Caisse physique comptée') + field(e ? 'em' + e : 'pm', 'Mobile money') + field(e ? 'ek' + e : 'pc', 'Carte') + field(e ? 'er' + e : 'pk', 'À crédit');
  }
  function clientSelect() {
    return '<div class="cwz-r"><label for="pk_c">Client (si crédit)</label><select id="pk_c"><option value="">Aucun</option>' + W.cl.map(function (c) { return '<option value="' + Number(c.id) + '">' + h(c.name) + '</option>'; }).join('') + '</select></div>';
  }
  function pumpNames(ids) {
    return [...new Set((W.cu.counters || []).filter(function (c) { return ids.includes(c.pump_id); }).map(function (c) { return c.pump; }))].join(', ') || 'aucune pompe';
  }
  function buildSteps() {
    var cu = W.cu, team = cu.team || [], multi = team.length >= 2, steps = [];
    var taken = new Set(team.flatMap(function (t) { return t.pump_ids || []; }));
    var free = taken.size || multi ? [...new Set((cu.counters || []).filter(function (c) { return !taken.has(c.pump_id) && !idlePump(cu, c.pump_id); }).map(function (c) { return c.pump_id; }))] : [];
    var sold = W.extra.unassigned || [], split = !multi && (free.length > 0 || sold.length > 0);
    var floats = team.reduce(function (a, t) { return a + (Number(t.opening_float) || 0); }, 0), rest = fl((Number(cu.opening_cash) || 0) - floats);
    var others = function (nonCash) {
      var list = sold.map(function (x) { return line(h(x.pump) + '<small>vendu par ' + h(x.seller) + '</small>', x.sales + ' vente(s)'); }).join('');
      return { id: 'caisse', title: 'Gérant et autres espèces', html: card('<div class="cwz-muted">Espèces en caisse hors remises des employés : ventes des pompes non attribuées, fonds de caisse non distribué, dette client réglée.' + (!split && rest > 0 ? ' Fonds de caisse à l’ouverture : ' + f(rest) + '.' : '') + '</div>'
        + (free.length ? '<div class="cwz-h">Non attribué à un employé : ' + h(pumpNames(free)) + '</div>' : '') + list + field('cw_autre', 'Espèces en caisse') + '<input id="cp" type="hidden">')
        + (nonCash && free.length ? card('<div class="cwz-h">Autres paiements de ces pompes (non encore saisis)</div>' + field('pm', 'Mobile money') + field('pc', 'Carte') + field('pk', 'À crédit')) : '') + (nonCash ? card(clientSelect()) : '') };
    };
    if (multi) {
      team.forEach(function (t) {
        steps.push({ id: 'remise', emp: t, title: 'Remise de ' + t.name, html: card('<div class="cwz-muted">Pompes : ' + h(pumpNames(t.pump_ids || [])) + (t.opening_float > 0 ? ' · fonds de départ ' + f(t.opening_float) + ', à remettre avec la recette' : '') + '</div>' + payFields(Number(t.id))) });
      });
      steps.push(others(true));
    } else {
      var fields = split ? field('cw_solo', 'Espèces remises') + field('pm', 'Mobile money') + field('pc', 'Carte') + field('pk', 'À crédit') : payFields(0);
      steps.push({ id: 'remise', title: team[0] ? 'Remise de ' + team[0].name : 'Remise de caisse', html: card(fields + clientSelect()) });
      if (split) steps.push(others(false));
    }
    steps.push({ id: 'pompes', title: 'Index des pompes', html: (cu.counters || []).map(function (c, i) {
      return idlePump(cu, c.pump_id) ? '' : card('<div class="cwz-h">' + h(c.pump) + ' · compteur ' + h(c.counter_number) + ' · ' + h(c.product) + '</div>' + line('Index initial', h(c.index_start)) + field('c' + i, 'Index final', 'data-index="' + Number(c.index_start) + '"') + '<div class="cwz-muted" id="cwz-l' + i + '"></div>');
    }).join('') });
    var x = W.extra;
    var total = x.expenses.reduce(function (a, e) { return a + e.amount; }, 0);
    steps.push({ id: 'depenses', title: 'Dépenses du quart', html: x.expenses.length ? x.expenses.map(function (e) {
      return card('<div class="cwz-r cwz-h"><span>' + h(e.category) + '</span><span>' + f(e.amount) + '</span></div><div class="cwz-muted">' + h(e.comment || 'Sans motif') + '</div>' + line('Responsable', h(e.responsible)) + line('Bénéficiaire', h(e.beneficiary || '—')) + line('Paiement', h(e.method)) + line('Justificatif', e.has_receipt ? 'Joint' : 'Manquant', e.has_receipt ? 'cwz-ok' : 'cwz-bad'));
    }).join('') + card(line('Total (' + x.expenses.length + ')', f(total), 'cwz-h')) : card('Aucune dépense enregistrée sur ce quart.') });
    steps.push({ id: 'produits', title: 'Produits vendus', html: x.products.length ? byCategory(x.products, function (p) {
      return line(productLabel(p) + '<small>' + qty(p.quantity, p.unit) + '</small>', f(p.amount));
    }) : card('Aucun produit vendu sur ce quart.') });
    steps.push({ id: 'stock', title: 'Stock physique (facultatif)', html: card('<div class="cwz-muted">Saisissez seulement ce que vous avez mesuré ou compté.</div>' + PR.map(function (p) {
      return field('s' + Number(p.id), productLabel(p) + '<small>' + h(p.unit) + '</small>', '');
    }).join('')) });
    // Quart du jour : date et heure vides = « maintenant » (heure du serveur à la validation). Quart ancien : fin proposée 8 h après l'ouverture.
    var today = dayNow(), od = String(cu.opened_at || today).slice(0, 10), past = od < today, t = past ? new Date(new Date(cu.opened_at).getTime() + 8 * 3600 * 1000) : null;
    steps.push({ id: 'bilan', title: 'Bilan et validation', html: '<div id="cwz-bilan"></div>' + card('<label for="jus">Justification des écarts et anomalies</label><textarea id="jus" rows="2"></textarea><label for="obs">Observations</label><textarea id="obs" rows="2"></textarea>'
      + (past ? '' : '<div class="cwz-muted">Laissez la date et l’heure vides pour clôturer maintenant.</div>')
      + '<div class="cwz-r"><label for="cl_date">Date de fin</label><input id="cl_date" type="date" value="' + (past ? od : '') + '" min="' + od + '" max="' + today + '"></div>'
      + '<div class="cwz-r"><label for="cl_time">Heure de fin</label><input id="cl_time" type="time" value="' + (t ? String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0') : '') + '"></div>') });
    return steps;
  }

  /* ---------- fenêtre ---------- */
  function sync() {   // quart partagé : la caisse comptée est la somme des remises et des espèces hors remises
    if (val('cl_time') && !val('cl_date')) el('cl_date').value = dayNow();
    var team = W.cu.team || [];
    if (team.length >= 2 && el('cp')) el('cp').value = fl(team.reduce(function (a, t) { return a + num('ec' + t.id); }, num('cw_autre')));
    else if (el('cw_solo') && el('cp')) el('cp').value = fl(num('cw_solo') + num('cw_autre'));
    (W.cu.counters || []).forEach(function (c, i) {
      var out = el('cwz-l' + i);
      if (out) out.textContent = val('c' + i) === '' ? '' : (num('c' + i) < c.index_start ? 'Inférieur à l’index initial' : 'Vendu : ' + f3n(num('c' + i) - c.index_start) + ' L');
    });
  }
  var f3n = function (v) { return Math.round(v * 1000) / 1000; };
  function locked(on) {
    W.wrap.querySelectorAll('[data-step="remise"] input,[data-step="remise"] select,[data-step="caisse"] input,[data-step="caisse"] select').forEach(function (e) { e.disabled = on; });
    try { if (on) localStorage.setItem(lockKey(), '1'); else localStorage.removeItem(lockKey()); } catch (e) {}
  }
  function message(text) { el('cwz-msg').textContent = text || ''; }
  function missing(step) {
    if (step.id === 'remise') {
      var id = step.emp ? 'ec' + step.emp.id : (el('cw_solo') ? 'cw_solo' : 'cp');
      if (val(id) === '') return 'Saisissez les espèces remises (0 si rien).';
    }
    if (step.id === 'pompes') {
      var bad = (W.cu.counters || []).find(function (c, i) { return !idlePump(W.cu, c.pump_id) && (val('c' + i) === '' || num('c' + i) < c.index_start); });
      if (bad) return 'Index final manquant ou trop bas : ' + bad.pump + ' compteur ' + bad.counter_number + '.';
    }
    return '';
  }
  function show(i) {
    W.i = i;
    var n = W.steps.length, last = i === n - 1;
    W.wrap.querySelectorAll('.cwz-step').forEach(function (s, k) { s.hidden = k !== i; });
    el('cwz-num').textContent = 'Étape ' + (i + 1) + ' sur ' + n;
    el('cwz-title').textContent = W.steps[i].title;
    el('cwz-bar').style.width = ((i + 1) / n * 100) + '%';
    el('cwz-prev').style.visibility = i ? 'visible' : 'hidden';
    el('cwz-next').textContent = last ? 'Clôturer le quart' : (i === n - 2 ? 'Voir le bilan' : 'Suivant');
    W.confirm = false; message('');
    el('cwz-body').scrollTop = 0;
    if (last) preview();
  }
  async function preview() {
    var box = el('cwz-bilan');
    for (var k = 0; k < W.steps.length - 1; k++) { var m = missing(W.steps[k]); if (m) { show(k); message(m); return; } }
    sync(); box.innerHTML = card('Calcul en cours…');
    try {
      var j = await Po('/shifts/' + Number(W.cu.id) + '/close?preview=1', cbody());
      if (!W) return;
      locked(true);
      box.innerHTML = j.restricted ? card('Saisie contrôlée. Le bilan du quart est réservé aux gestionnaires.') : bilanHtml(j.report);
    } catch (e) {
      if (!W) return;
      locked(false);   // le serveur refuse une saisie : elle doit pouvoir être corrigée
      var fix = Array.isArray(e.details) ? e.details.filter(function (d) { return d && d.sale_id != null; }) : [];
      box.innerHTML = card('<p class="cwz-bad">' + h(errMsg(e)) + '</p>' + fix.map(function (d) { return '<div class="cwz-r"><span>' + h(d.description) + '</span><button type="button" class="b2" data-fix="' + Number(d.sale_id) + '">Remettre au responsable</button></div>'; }).join(''));
    }
  }
  async function next() {
    var step = W.steps[W.i], m = missing(step);
    if (m) return message(m);
    if (step.id !== 'bilan') return show(W.i + 1);
    if (!W.confirm) { W.confirm = true; el('cwz-next').textContent = 'Confirmer la clôture'; return message('Le quart sera verrouillé. Touchez à nouveau pour confirmer.'); }
    var id = W.cu.id, btn = el('cwz-next'); btn.disabled = true; sync();
    try {
      await Po('/shifts/' + Number(id) + '/close', cbody());
      if (window.smpCloseDraft) smpCloseDraft.clear(id);
      try { localStorage.removeItem(lockKey()); } catch (e) {}
      close(); go('rapq', id);
    } catch (e) { btn.disabled = false; W.confirm = false; btn.textContent = 'Clôturer le quart'; message(errMsg(e)); }
  }
  function close() { if (W) { W.wrap.remove(); W = null; } }
  function open(cu, cl, extra) {
    close();
    SH = cu;
    W = { cu: cu, cl: cl, extra: extra, i: 0 };
    W.steps = buildSteps();
    var wrap = document.createElement('div');
    wrap.id = 'cwz';
    wrap.innerHTML = '<div class="cwz-box" role="dialog" aria-modal="true" aria-labelledby="cwz-title"><div class="cwz-top"><div class="cwz-r"><span class="cwz-muted">Quart N° ' + h(cu.number) + ' · <span id="cwz-num"></span></span><button type="button" class="b2" id="cwz-x" aria-label="Fermer">✕</button></div><div class="cwz-track"><div id="cwz-bar"></div></div><h3 id="cwz-title"></h3></div>'
      + '<div id="cwz-body">' + W.steps.map(function (s) { return '<section class="cwz-step" data-step="' + s.id + '" hidden>' + s.html + '</section>'; }).join('') + '</div>'
      + '<div class="cwz-foot"><div id="cwz-msg" class="cwz-bad" aria-live="polite"></div><div class="cwz-btns"><button type="button" class="b2" id="cwz-prev">Précédent</button><button type="button" id="cwz-next">Suivant</button></div></div></div>';
    document.body.appendChild(wrap);
    W.wrap = wrap;
    el('cwz-x').onclick = function () { close(); };
    el('cwz-prev').onclick = function () { show(W.i - 1); };
    el('cwz-next').onclick = next;
    wrap.addEventListener('input', function () { sync(); if (window.smpCloseDraft) smpCloseDraft.save(); });
    wrap.addEventListener('click', async function (ev) {
      var b = ev.target.closest('[data-fix]'); if (!b) return;
      try { await Po('/shifts/' + Number(W.cu.id) + '/sales/' + Number(b.dataset.fix) + '/reassign-to-pump-owner', {}); toast('Vente remise au responsable de la pompe', 'success'); preview(); } catch (e) { toast(errMsg(e), 'error'); }
    });
    if (window.smpCloseDraft) smpCloseDraft.apply();
    sync();
    try { if (localStorage.getItem(lockKey())) locked(true); } catch (e) {}
    show(0);
  }

  /* ---------- bilan (avant validation) et rapport final ---------- */
  function gapsHtml(r) {
    var emps = r.employees || [], rows = emps.map(function (e) {
      if (e.cash_gap == null) return line(h(e.name), '—');
      var sub = e.expected_cash == null ? '' : '<small>attendu ' + f(e.expected_cash) + ' · remis ' + f(e.counted_cash) + '</small>';
      return line('<b>' + h(e.name) + '</b>' + sub, signed(e.cash_gap), gapCls(e.cash_gap));
    }).join('');
    var other = r.unassigned && Number(r.unassigned.cash_gap);
    if (other && Math.abs(other) > 0.004) rows += line('Non attribué à un employé<small>gérant et autres espèces</small>', signed(other), gapCls(other));
    return card('<div class="cwz-h">Écarts par employé</div>' + rows + '<div class="cwz-total">' + line('Écart global', signed(r.cash.gap), 'cwz-h ' + gapCls(r.cash.gap)) + '</div>');
  }
  function stockHtml(r) {
    return '<div class="cwz-h">Stocks disponibles</div>' + byCategory(r.stock_available || [], function (p) {
      var low = p.min_stock > 0 && p.quantity <= p.min_stock;
      return line(productLabel(p) + (p.counted ? '<small>mesuré à la clôture</small>' : ''), qty(p.quantity, p.unit) + (low ? '<small>seuil atteint</small>' : ''), low ? 'cwz-bad' : '');
    });
  }
  function cashHtml(r) {
    var pay = r.fuel_payments || {};
    return card('<div class="cwz-h">Ventes et encaissements</div>' + line('Carburant', f(r.fuel_total)) + line('Produits', f(r.other_sales.total)) + line('Carburant en mobile money', f(pay.mobile_money)) + line('Carburant par carte', f(pay.carte)) + line('Carburant à crédit', f(pay.credit))
      + line('Caisse théorique', f(r.cash.theoretical), 'cwz-h') + line('Caisse comptée', f(r.cash.counted), 'cwz-h'));
  }
  function unassignedHtml(r) {
    var list = r.unassigned_sales || [];
    return list.length ? card('<div class="cwz-h">Ventes non attribuées à un employé</div>' + list.map(function (x) {
      return line(h(x.pump) + '<small>vendu par ' + h(x.seller) + ' · ' + f3n(x.liters) + ' L</small>', f(x.amount));
    }).join('')) : '';
  }
  function bilanHtml(r) {
    var an = (r.anomalies || []).map(function (a) { return '<li>' + h(a.description) + '</li>'; }).join('');
    return gapsHtml(r) + unassignedHtml(r) + cashHtml(r) + (an ? card('<div class="cwz-h cwz-bad">Anomalies : justification obligatoire</div><ul>' + an + '</ul>') : '') + stockHtml(r);
  }
  function change(now, avg) {
    if (avg == null || !avg) return '—';
    var p = Math.round((now - avg) / avg * 100);
    return (p > 0 ? '+ ' : '') + p + ' %';
  }
  function performanceHtml(r) {
    var list = r.performance || [];
    if (!list.length) return '';
    var max = Math.max.apply(null, list.map(function (p) { return p.sales; }).concat(1));
    var compare = list.length < 2 ? '' : card('<div class="cwz-h">Comparaison entre employés</div><div class="cwz-muted">Ventes du quart (la pompe et l’horaire influencent le résultat).</div>' + list.slice().sort(function (a, b) { return b.sales - a.sales; }).map(function (p) {
      return line(h(p.name), f(p.sales)) + '<div class="cwz-meter"><div style="width:' + Math.max(0, Math.round(p.sales / max * 100)) + '%"></div></div>';
    }).join(''));
    return compare + card('<div class="cwz-h">Progrès de chacun</div><div class="cwz-muted">Face à la moyenne de ses quarts précédents (5 au maximum).</div>' + list.map(function (p) {
      if (!p.previous_shifts) return line(h(p.name), 'Premier quart');
      return line('<b>' + h(p.name) + '</b><small>litres ' + p.liters + ' (moy. ' + p.avg_liters + ')</small><small>ventes ' + f(p.sales) + ' (moy. ' + f(p.avg_sales) + ')</small>',
        'litres ' + change(p.liters, p.avg_liters) + '<small>ventes ' + change(p.sales, p.avg_sales) + '</small>', p.sales < p.avg_sales ? 'cwz-bad' : 'cwz-ok');
    }).join(''));
  }
  window.cwzReport = function (r) {
    var liters = (r.counters || []).reduce(function (a, c) { return a + (Number(c.liters) || 0); }, 0);
    var spent = (r.expense_details || []).reduce(function (a, e) { return a + e.amount; }, 0);
    var tile = function (label, value, cls) { return '<div class="cwz-tile"><span>' + label + '</span><b class="' + (cls || '') + '">' + value + '</b></div>'; };
    var products = (r.product_sales || []).length ? '<div class="cwz-h">Produits vendus</div>' + byCategory(r.product_sales, function (p) { return line(productLabel(p) + '<small>' + qty(p.quantity, p.unit) + '</small>', f(p.amount)); }) : '';
    var expenses = (r.expense_details || []).length ? card('<div class="cwz-h">Dépenses</div>' + r.expense_details.map(function (e) {
      return line('<b>' + h(e.category) + '</b><small>' + h([e.comment, e.responsible, e.beneficiary].filter(Boolean).join(' · ')) + '</small>' + (e.has_receipt ? '' : '<small class="cwz-bad">justificatif manquant</small>'), f(e.amount));
    }).join('')) : '';
    return '<div class="cwz-report"><div class="cwz-tiles">' + tile('Ventes totales', f(fl(r.fuel_total + r.other_sales.total))) + tile('Litres vendus', f3n(liters) + ' L') + tile('Dépenses', f(spent)) + tile('Écart global', signed(r.cash.gap), gapCls(r.cash.gap)) + '</div>'
      + gapsHtml(r) + unassignedHtml(r) + cashHtml(r) + expenses + products + stockHtml(r) + performanceHtml(r) + '</div>';
  };

  /* ---------- écran de clôture : ouvre directement la première étape ---------- */
  VM.clot = async function () {
    var cu, pr, cl, extra;
    try {
      [cu, pr, cl] = await Promise.all([G('/shifts/current'), G('/products'), G('/customers').catch(function () { return []; })]);
      if (!cu) return '<p>Aucun quart ouvert.</p>';
      extra = await G('/shifts/' + Number(cu.id) + '/close-data');
    } catch (e) { close(); return oldClot(); }   // hors ligne ou refus : l'ancien écran reste disponible (relevé hors ligne)
    if (extra.restricted) { close(); return oldClot(); }   // sans vue de gestion : écran habituel, rien de plus n'est montré
    PR = pr;
    window.cwzResume = function () { open(cu, cl, extra); };
    setTimeout(function () { if (typeof cur === 'undefined' || cur === 'clot') window.cwzResume(); }, 0);
    return '<div class="card"><b>Clôture du quart N° ' + h(cu.number) + '</b><p>Début ' + dt(cu.opened_at) + '. Vos saisies sont conservées si vous fermez la fenêtre.</p><button onclick="cwzResume()">Continuer la clôture</button> <button class="b2" onclick="go(\'quart\')">Retour au quart</button></div>';
  };
  var _go = window.go;
  if (typeof _go === 'function') window.go = function (k) { if (k !== 'clot') close(); return _go.apply(this, arguments); };
  window.addEventListener('popstate', close);
})();
