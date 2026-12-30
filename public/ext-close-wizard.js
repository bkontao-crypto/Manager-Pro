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
  /* ---------- aide des champs : bulle flottante, la mise en page ne bouge jamais ---------- */
  var HELP = [
    [/^ec\d+$|^cw_solo$/, 'Argent liquide que l’employé vous remet, compté billet par billet. Saisissez 0 s’il ne remet rien.'],
    [/^cp$/, 'Tout l’argent liquide réellement présent dans la caisse à la fin du quart. Saisissez 0 si elle est vide.'],
    [/^em\d+$|^pm$/, 'Montant encaissé par téléphone (Orange Money, Moov Money…). Laissez vide s’il n’y en a pas.'],
    [/^ek\d+$|^pc$/, 'Montant payé par carte bancaire, d’après les reçus du terminal. Laissez vide s’il n’y en a pas.'],
    [/^er\d+$|^pk$/, 'Ventes faites à crédit, à payer plus tard par le client. Choisissez aussi le client concerné.'],
    [/^pk_c$/, 'Client qui doit le montant « À crédit ». Obligatoire seulement si ce montant n’est pas vide.'],
    [/^cw_autre$/, 'Argent liquide de la caisse qui ne vient pas des remises des employés : ventes du gérant, fonds non distribué, dette remboursée.'],
    [/^c\d+$/, 'Chiffre affiché sur le compteur de la pompe à la fin du quart. Il ne peut pas être inférieur à l’index initial.'],
    [/^index_start$/, 'Chiffre du compteur au début du quart, repris automatiquement. Il n’est pas modifiable.'],
    [/^jus$/, 'Raison d’un manque, d’un surplus ou d’une anomalie. Obligatoire quand le bilan signale une anomalie.'],
    [/^obs$/, 'Remarques libres sur le quart : panne, livraison, incident. Facultatif.'],
    [/^cl_date$/, 'Jour de fin du quart. Laissez vide pour utiliser la date du moment de la validation.'],
    [/^cl_time$/, 'Heure de fin du quart. Laissez vide pour utiliser l’heure du moment de la validation.'],
    [/^ecart$/, 'Différence entre l’argent remis et l’argent attendu. Négatif : il manque. Positif : il y a un surplus.'],
    [/^theorique$/, 'Argent liquide qui devrait se trouver en caisse d’après les ventes et les dépenses enregistrées.'],
    [/^comptee$/, 'Argent liquide réellement compté, d’après les montants que vous avez saisis.']
  ];
  var helpText = function (key) { var m = HELP.find(function (x) { return x[0].test(key); }); return m ? m[1] : ''; };
  var tip = function (text) { return text ? '<button type="button" class="cwz-q" data-help="' + h(text) + '" aria-label="Aide sur ce champ" aria-expanded="false">?</button>' : ''; };
  var labelled = function (id, label, help) { return '<span class="cwz-lb"><label for="' + id + '">' + label + '</label>' + tip(help || helpText(id)) + '</span>'; };
  var field = function (id, label, extra, help, detail) { return '<div class="cwz-r cwz-f">' + labelled(id, label, help) + (detail ? '<small>' + h(detail) + '</small>' : '') + '<input id="' + id + '" type="number" inputmode="decimal" step="any" min="0" ' + (extra || 'data-money') + '></div>'; };
  function hideTip() {
    var pop = el('cwz-pop'); if (!pop || pop.hidden) return;
    pop.hidden = true;
    var b = document.querySelector('.cwz-q[aria-expanded="true"]'); if (b) { b.setAttribute('aria-expanded', 'false'); b.removeAttribute('aria-describedby'); }
  }
  function toggleTip(btn) {
    var was = btn.getAttribute('aria-expanded') === 'true';
    hideTip(); if (was) return;
    var pop = el('cwz-pop'), r = btn.getBoundingClientRect();
    pop.textContent = btn.dataset.help; pop.hidden = false;
    pop.style.left = Math.max(8, Math.min(r.left - 16, window.innerWidth - pop.offsetWidth - 8)) + 'px';
    var below = r.bottom + 8;
    pop.style.top = (below + pop.offsetHeight > window.innerHeight - 8 ? Math.max(8, r.top - pop.offsetHeight - 8) : below) + 'px';
    btn.setAttribute('aria-expanded', 'true'); btn.setAttribute('aria-describedby', 'cwz-pop');
  }
  var grid = function (inner) { return '<div class="cwz-g">' + inner + '</div>'; };   // cases côte à côte, comme les autres formulaires
  var gapCls = function (v) { return v < -0.004 ? 'cwz-bad' : 'cwz-ok'; };
  var signed = function (v) { return (v > 0.004 ? '+ ' : '') + f(v); };
  var qty = function (v, unit) { return fl(v) + ' ' + h(unit || ''); };
  var productLabel = function (p) {
    var main = p.product_type || p.product || p.name, more = [p.brand, p.pack_format].filter(Boolean).join(' · ');
    return '<b>' + h(main) + '</b><small>' + h([p.product_type ? p.product || p.name : '', more].filter(Boolean).join(' · ')) + '</small>';
  };
  var byCategory = function (list, row) {
    var groups = {};
    list.forEach(function (p) { (groups[p.category] = groups[p.category] || []).push(p); });
    return Object.keys(groups).map(function (k) { return card('<div class="cwz-h">' + h(k) + '</div>' + groups[k].map(row).join('')); }).join('');
  };

  /* ---------- étapes ---------- */
  function payFields(e) {
    return field(e ? 'ec' + e : 'cp', e ? 'Espèces remises' : 'Caisse physique comptée') + field(e ? 'em' + e : 'pm', 'Mobile money') + field(e ? 'ek' + e : 'pc', 'Carte');   // à placer dans grid()
  }
  function clientSelect() {
    return '<div class="cwz-r cwz-f">' + labelled('pk_c', 'Client (si crédit)') + '<select id="pk_c"><option value="">Aucun</option>' + W.cl.map(function (c) { return '<option value="' + Number(c.id) + '">' + h(c.name) + '</option>'; }).join('') + '</select></div>';
  }
  function debtsHtml(list) {
    list = list || [];
    if (!list.length) return card('<div class="cwz-h">Dettes enregistrées pendant ce quart</div><div class="cwz-muted">Aucune vente à crédit enregistrée sur ce quart.</div>');
    var total = list.reduce(function (a, d) { return a + d.amount; }, 0);
    return card('<div class="cwz-h">Dettes enregistrées pendant ce quart</div>' + list.map(function (d) {
      return line('<b>' + h(d.customer) + '</b><small>' + (d.due_date ? 'À payer le ' + h(d.due_date.split('-').reverse().join('/')) : 'Aucun délai promis') + '</small>', f(d.amount));
    }).join('') + '<div class="cwz-total">' + line('Total des dettes', f(fl(total)), 'cwz-h') + '</div>');
  }
  var extraCredit = function (inner) { return '<details class="cwz-more"><summary>Ajouter un crédit non enregistré</summary><div class="cwz-muted">Seulement pour un crédit jamais saisi en vente. Ne ressaisissez pas les dettes déjà affichées : elles seraient comptées deux fois.</div>' + grid(inner) + '</details>'; };
  function pumpNames(ids) {
    return [...new Set((W.cu.counters || []).filter(function (c) { return ids.includes(c.pump_id); }).map(function (c) { return c.pump; }))].join(', ') || 'aucune pompe';
  }
  function buildSteps() {
    var cu = W.cu, team = cu.team || [], multi = team.length >= 2, steps = [];
    var taken = new Set(team.flatMap(function (t) { return t.pump_ids || []; }));
    var free = taken.size || multi ? [...new Set((cu.counters || []).filter(function (c) { return !taken.has(c.pump_id) && !idlePump(cu, c.pump_id); }).map(function (c) { return c.pump_id; }))] : [];
    var sold = W.extra.unassigned || [];
    var split = team.length === 1 || (!multi && (free.length > 0 || sold.length > 0));   // remise de l'employé séparée du reste de la caisse
    var floats = team.reduce(function (a, t) { return a + (Number(t.opening_float) || 0); }, 0), rest = fl((Number(cu.opening_cash) || 0) - floats);
    var others = function (nonCash) {
      var list = sold.map(function (x) { return line(h(x.pump) + '<small>vendu par ' + h(x.seller) + '</small>', x.sales + ' vente(s)'); }).join('');
      return { id: 'caisse', title: 'Gérant et autres espèces', guide: 'Comptez l’argent qui n’appartient à aucune remise d’employé.', html: card('<div class="cwz-muted">Espèces en caisse hors remises des employés : ventes des pompes non attribuées, fonds de caisse non distribué, dette client réglée.' + (rest > 0 ? ' Fonds de caisse à l’ouverture : ' + f(rest) + '.' : '') + '</div>'
        + (free.length ? '<div class="cwz-h">Non attribué à un employé : ' + h(pumpNames(free)) + '</div>' : '') + list + grid(field('cw_autre', 'Espèces en caisse')) + '<input id="cp" type="hidden">')
        + (nonCash && free.length ? card('<div class="cwz-h">Autres paiements de ces pompes (non encore saisis)</div>' + grid(field('pm', 'Mobile money') + field('pc', 'Carte')) + extraCredit(field('pk', 'À crédit') + clientSelect())) : '') + (nonCash && !free.length ? card(extraCredit(clientSelect())) : '') };
    };
    if (multi) {
      team.forEach(function (t) {
        steps.push({ id: 'remise', emp: t, title: 'Remise de ' + t.name, guide: 'Comptez avec l’employé ce qu’il remet, moyen de paiement par moyen de paiement.', html: card('<div class="cwz-muted">Pompes : ' + h(pumpNames(t.pump_ids || [])) + (t.opening_float > 0 ? ' · fonds de départ ' + f(t.opening_float) + ', à remettre avec la recette' : '') + '</div>' + grid(payFields(Number(t.id))) + extraCredit(field('er' + Number(t.id), 'À crédit'))) });
      });
      steps.push(others(true));
      steps[0].html = debtsHtml(W.extra.debts) + steps[0].html;
    } else {
      var fields = split ? field('cw_solo', 'Espèces remises') + field('pm', 'Mobile money') + field('pc', 'Carte') : payFields(0);
      steps.push({ id: 'remise', title: team[0] ? 'Remise de ' + team[0].name : 'Remise de caisse', guide: 'Saisissez ce qui a été réellement remis, moyen de paiement par moyen de paiement.', html: debtsHtml(W.extra.debts) + card(grid(fields) + extraCredit(field('pk', 'À crédit') + clientSelect())) });
      if (split) steps.push(others(false));
    }
    steps.push({ id: 'pompes', title: 'Index des pompes', guide: 'Relevez chaque compteur ; les litres vendus se calculent seuls.', html: (cu.counters || []).map(function (c, i) {
      return idlePump(cu, c.pump_id) ? '' : card('<div class="cwz-h">' + h(c.pump) + ' · compteur ' + h(c.counter_number) + ' · ' + h(c.product) + '</div>' + grid('<div class="cwz-r cwz-f">' + '<span class="cwz-lb"><label>Index initial</label>' + tip(helpText('index_start')) + '</span><input aria-label="Index initial" value="' + h(c.index_start) + '" disabled></div>' + field('c' + i, 'Index final', 'data-index="' + Number(c.index_start) + '"')) + '<div class="cwz-muted" id="cwz-l' + i + '"></div>');
    }).join('') });
    var x = W.extra;
    var total = x.expenses.reduce(function (a, e) { return a + e.amount; }, 0);
    steps.push({ id: 'depenses', title: 'Dépenses du quart', guide: 'Vérifiez les dépenses enregistrées pendant le quart et leurs justificatifs.', html: x.expenses.length ? x.expenses.map(function (e) {
      return card('<div class="cwz-r cwz-h"><span>' + h(e.category) + '</span><span>' + f(e.amount) + '</span></div><div class="cwz-muted">' + h(e.comment || 'Sans motif') + '</div>' + line('Responsable', h(e.responsible)) + line('Bénéficiaire', h(e.beneficiary || '—')) + line('Paiement', h(e.method)) + line('Justificatif', e.has_receipt ? 'Joint' : 'Manquant', e.has_receipt ? 'cwz-ok' : 'cwz-bad'));
    }).join('') + card(line('Total (' + x.expenses.length + ')', f(total), 'cwz-h')) : card('Aucune dépense enregistrée sur ce quart.') });
    steps.push({ id: 'produits', title: 'Produits vendus', guide: 'Vérifiez les produits vendus pendant le quart.', html: x.products.length ? byCategory(x.products, function (p) {
      return line(productLabel(p) + '<small>' + qty(p.quantity, p.unit) + '</small>', f(p.amount));
    }) : card('Aucun produit vendu sur ce quart.') });
    steps.push({ id: 'stock', title: 'Stock physique (facultatif)', guide: 'Comptez ou jaugez seulement ce que vous voulez contrôler.', html: card('<div class="cwz-muted">Saisissez seulement ce que vous avez mesuré ou compté.</div>' + grid(PR.map(function (p) {
      var main = p.product_type || p.product || p.name, more = [p.product_type ? p.product || p.name : '', p.brand, p.pack_format].filter(Boolean).join(' · ');
      return field('s' + Number(p.id), h(main) + (p.unit ? ' (' + h(p.unit) + ')' : ''), '', 'Quantité réellement mesurée ou comptée à la fin du quart (' + p.unit + '). Laissez vide si vous ne l’avez pas contrôlée.', more);
    }).join(''))) });
    // Quart du jour : date et heure vides = « maintenant » (heure du serveur à la validation). Quart ancien : fin proposée 8 h après l'ouverture.
    var today = dayNow(), od = String(cu.opened_at || today).slice(0, 10), past = od < today, t = past ? new Date(new Date(cu.opened_at).getTime() + 8 * 3600 * 1000) : null;
    steps.push({ id: 'bilan', title: 'Bilan et validation', guide: 'Contrôlez les écarts, justifiez-les si besoin, puis clôturez.', html: '<div id="cwz-bilan"></div>' + card(grid('<div class="cwz-r cwz-f cwz-wide">' + labelled('jus', 'Justification des écarts et anomalies') + '<textarea id="jus" rows="2"></textarea></div><div class="cwz-r cwz-f cwz-wide">' + labelled('obs', 'Observations') + '<textarea id="obs" rows="2"></textarea></div>'
      + (past ? '' : '<div class="cwz-muted cwz-wide">Laissez la date et l’heure vides pour clôturer maintenant.</div>')
      + '<div class="cwz-r cwz-f">' + labelled('cl_date', 'Date de fin') + '<input id="cl_date" type="date" value="' + (past ? od : '') + '" min="' + od + '" max="' + today + '"></div>'
      + '<div class="cwz-r cwz-f">' + labelled('cl_time', 'Heure de fin') + '<input id="cl_time" type="time" value="' + (t ? String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0') : '') + '"></div>')) });
    return steps;
  }

  /* ---------- fenêtre ---------- */
  function sync() {   // quart partagé : la caisse comptée est la somme des remises et des espèces hors remises
    if (val('cl_time') && !val('cl_date')) el('cl_date').value = dayNow();
    var team = W.cu.team || [];
    if (team.length >= 2 && el('cp')) el('cp').value = fl(team.reduce(function (a, t) { return a + num('ec' + t.id); }, num('cw_autre')));
    else if (el('cw_solo') && el('cp')) el('cp').value = fl(num('cw_solo') + num('cw_autre'));
    totals();
    (W.cu.counters || []).forEach(function (c, i) {
      var out = el('cwz-l' + i);
      if (out) out.textContent = val('c' + i) === '' ? '' : (num('c' + i) < c.index_start ? 'Inférieur à l’index initial' : 'Vendu : ' + f3n(num('c' + i) - c.index_start) + ' L');
    });
  }
  function totals() {
    var step = W.steps[W.i], sec = W.wrap && W.wrap.querySelectorAll('.cwz-step')[W.i], out = el('cwz-sum');
    var money = sec && (step.id === 'remise' || step.id === 'caisse') ? [...sec.querySelectorAll('input[data-money]')] : [];
    out.hidden = !money.length;
    if (money.length) out.lastElementChild.textContent = f(fl(money.reduce(function (a, e) { return a + (parseFloat(e.value) || 0); }, 0)));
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
    if (step.id === 'caisse' && (W.cu.team || []).length === 1 && val('cw_autre') === '') return 'Saisissez l’argent resté en caisse, hors remise (0 si rien).';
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
    el('cwz-guide').textContent = W.steps[i].guide || '';
    el('cwz-bar').style.width = ((i + 1) / n * 100) + '%';
    W.wrap.querySelectorAll('.cwz-dot').forEach(function (d, k) {
      d.classList.toggle('on', k === i); d.classList.toggle('done', k < i); d.disabled = k > i;
      if (k === i) d.setAttribute('aria-current', 'step'); else d.removeAttribute('aria-current');
    });
    hideTip(); totals();
    el('cwz-prev').textContent = i ? 'Précédent' : 'Annuler';   // comme les autres fenêtres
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
    wrap.innerHTML = '<div class="cwz-box" role="dialog" aria-modal="true" aria-labelledby="cwz-title"><div class="cwz-top"><div class="cwz-r"><span class="cwz-kicker">Clôture · Quart N° ' + h(cu.number) + ' · <span id="cwz-num"></span></span><button type="button" id="cwz-x" aria-label="Fermer">✕</button></div>'
      + '<h3 id="cwz-title"></h3><p id="cwz-guide"></p><div class="cwz-dots">' + W.steps.map(function (s, k) { return '<button type="button" class="cwz-dot" data-go="' + k + '" title="' + h(s.title) + '" aria-label="Étape ' + (k + 1) + ' : ' + h(s.title) + '">' + (k + 1) + '</button>'; }).join('') + '</div><div class="cwz-track"><div id="cwz-bar"></div></div></div>'
      + '<div id="cwz-body">' + W.steps.map(function (s) { return '<section class="cwz-step" data-step="' + s.id + '" hidden>' + s.html + '</section>'; }).join('') + '</div>'
      + '<div class="cwz-foot"><div id="cwz-sum" hidden><span>Total saisi à cette étape</span><b></b></div><div id="cwz-msg" class="cwz-bad" aria-live="polite"></div><div class="cwz-btns"><button type="button" class="b2" id="cwz-prev">Précédent</button><button type="button" id="cwz-next">Suivant</button></div></div></div><div id="cwz-pop" role="tooltip" hidden></div>';
    document.body.appendChild(wrap);
    W.wrap = wrap;
    el('cwz-x').onclick = function () { close(); };
    el('cwz-prev').onclick = function () { if (W.i) show(W.i - 1); else close(); };
    el('cwz-next').onclick = next;
    wrap.addEventListener('input', function () { message(''); sync(); if (window.smpCloseDraft) smpCloseDraft.save(); });
    wrap.addEventListener('click', async function (ev) {
      var q = ev.target.closest('.cwz-q'); if (q) { ev.preventDefault(); toggleTip(q); return; }
      if (!ev.target.closest('#cwz-pop')) hideTip();
      var d = ev.target.closest('[data-go]'); if (d) { show(Number(d.dataset.go)); return; }
      var b = ev.target.closest('[data-fix]'); if (!b) return;
      try { await Po('/shifts/' + Number(W.cu.id) + '/sales/' + Number(b.dataset.fix) + '/reassign-to-pump-owner', {}); toast('Vente remise au responsable de la pompe', 'success'); preview(); } catch (e) { toast(errMsg(e), 'error'); }
    });
    el('cwz-body').addEventListener('scroll', hideTip);
    wrap.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') { hideTip(); return; }
      if (ev.key !== 'Enter' || ev.target.tagName !== 'INPUT') return;   // Entrée = champ suivant, puis étape suivante
      ev.preventDefault();
      var list = [...wrap.querySelectorAll('.cwz-step')[W.i].querySelectorAll('input:not([type=hidden]):not(:disabled),select:not(:disabled)')], nx = list[list.indexOf(ev.target) + 1];
      if (nx) nx.focus(); else if (W.steps[W.i].id !== 'bilan') next();
    });
    if (window.smpCloseDraft) smpCloseDraft.apply();
    wrap.querySelectorAll('details').forEach(function (d) { if ([...d.querySelectorAll('input[data-money]')].some(function (e) { return parseFloat(e.value) > 0; })) d.open = true; });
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
    return card('<div class="cwz-h">Écarts par employé</div>' + rows + '<div class="cwz-total">' + line('Écart global' + tip(helpText('ecart')), signed(r.cash.gap), 'cwz-h ' + gapCls(r.cash.gap)) + '</div>');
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
      + line('Caisse théorique' + tip(helpText('theorique')), f(r.cash.theoretical), 'cwz-h') + line('Caisse comptée' + tip(helpText('comptee')), f(r.cash.counted), 'cwz-h'));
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
    var noTips = function (x) { return x.replace(/<button type="button" class="cwz-q"[^>]*>\?<\/button>/g, ''); };   // bulles d’aide : dans l’assistant seulement
    var gap = Number(r.cash.gap) || 0, state = gap < -0.004 ? ['bad', '⚠️', 'Manquant en caisse : justification à vérifier'] : gap > 0.004 ? ['warn', '➕', 'Excédent en caisse : à vérifier'] : ['ok', '✅', 'Caisse équilibrée'];
    var kpi = function (tone, ico, label, value) { return '<div class="rq-kpi rq-' + tone + '"><i aria-hidden="true">' + ico + '</i><div><span>' + label + '</span><b>' + value + '</b></div></div>'; };
    var sec = function (tone, ico, title, body) { return '<section class="rq-sec rq-' + tone + '"><h3><i aria-hidden="true">' + ico + '</i>' + title + '</h3>' + body + '</section>'; };
    var pill = function (v) { if (v == null) return '<em class="rq-pill">Non calculé</em>'; var t = v < -0.004 ? ['bad', 'Manquant'] : v > 0.004 ? ['warn', 'Excédent'] : ['ok', 'Juste']; return '<em class="rq-pill rq-' + t[0] + '">' + t[1] + ' · ' + signed(v) + '</em>'; };

    var emps = (r.employees || []).map(function (e) {
      return line('<b>' + h(e.name) + '</b>' + (e.cash_gap == null || e.expected_cash == null ? '' : '<small>Attendu ' + f(e.expected_cash) + ' · Remis ' + f(e.counted_cash) + '</small>'), pill(e.cash_gap));
    }).join('');
    var other = r.unassigned && Number(r.unassigned.cash_gap);
    if (other && Math.abs(other) > 0.004) emps += line('<b>Non attribué à un employé</b><small>Gérant et autres espèces</small>', pill(other));
    emps += '<div class="rq-total">' + line('Écart global', pill(r.cash.gap)) + '</div>';

    var pay = r.fuel_payments || {};
    var sales = line('⛽ Carburant', f(r.fuel_total)) + line('🛒 Produits', f(r.other_sales.total))
      + '<div class="rq-sub">Paiements carburant hors espèces</div>'
      + line('<em class="rq-pill rq-warn">Mobile money</em>', f(pay.mobile_money)) + line('<em class="rq-pill rq-info">Carte</em>', f(pay.carte)) + line('<em class="rq-pill rq-violet">Crédit</em>', f(pay.credit))
      + '<div class="rq-total">' + line('Caisse théorique', f(r.cash.theoretical)) + line('Caisse comptée', f(r.cash.counted)) + '</div>';

    var expenses = (r.expense_details || []).map(function (e) {
      return line('<b>' + h(e.category) + '</b><small>' + h([e.comment, e.responsible, e.beneficiary].filter(Boolean).join(' · ')) + '</small>' + (e.has_receipt ? '<em class="rq-pill rq-ok">Justifié</em>' : '<em class="rq-pill rq-bad">Justificatif manquant</em>'), f(e.amount));
    }).join('') || '<p class="rq-empty">Aucune dépense pendant ce quart.</p>';

    var products = (r.product_sales || []).length ? byCategory(r.product_sales, function (p) { return line(productLabel(p) + '<small>' + qty(p.quantity, p.unit) + '</small>', f(p.amount)); }) : '<p class="rq-empty">Aucun produit vendu pendant ce quart.</p>';

    var stock = byCategory(r.stock_available || [], function (p) {
      var low = p.min_stock > 0 && p.quantity <= p.min_stock;
      return line(productLabel(p) + (p.counted ? '<small>Mesuré à la clôture</small>' : ''), qty(p.quantity, p.unit) + ' <em class="rq-pill rq-' + (low ? 'bad">Seuil atteint' : 'ok">Disponible') + '</em>');
    });

    var debts = (r.debts || []).map(function (d) {
      return line('<b>' + h(d.customer) + '</b><small>' + (d.due_date ? 'À payer le ' + h(d.due_date.split('-').reverse().join('/')) : 'Aucun délai promis') + '</small>', f(d.amount));
    }).join('');
    var unassigned = noTips(unassignedHtml(r)), perf = performanceHtml(r);
    return '<div class="cwz-report rq"><div class="rq-state rq-' + state[0] + '" role="status"><i aria-hidden="true">' + state[1] + '</i>' + state[2] + '</div>'
      + '<div class="rq-kpis">' + kpi('info', '💰', 'Ventes totales', f(fl(r.fuel_total + r.other_sales.total))) + kpi('violet', '⛽', 'Litres vendus', f3n(liters) + ' L') + kpi('warn', '🧾', 'Dépenses', f(spent)) + kpi(state[0] === 'ok' ? 'ok' : state[0], '⚖️', 'Écart global', signed(r.cash.gap)) + '</div>'
      + '<div class="rq-grid">' + sec('bad', '👥', 'Écarts par employé', emps) + sec('info', '💳', 'Ventes et encaissements', sales) + (debts ? sec('violet', '📒', 'Dettes du quart', debts) : '') + sec('warn', '🧾', 'Dépenses', expenses) + sec('violet', '🛒', 'Produits vendus', products) + sec('ok', '🛢️', 'Stocks disponibles', stock) + '</div>'
      + unassigned + perf + '</div>';
  };

  /* ---------- écran simple (sans vue de gestion, ou hors ligne) : mêmes aides, écran inchangé ---------- */
  var HEADS = { 'Initial': 'index_start', 'Final': 'c0', 'Espèces remises': 'ec1', 'Mobile money': 'pm', 'Carte': 'pc', 'À crédit': 'pk' };
  var HEAD_TEXT = { 'Stock système': 'Quantité que le logiciel pense avoir en stock.', 'Physique': 'Quantité réellement mesurée ou comptée. Laissez vide si vous ne l’avez pas contrôlée.' };
  function decorate() {
    var cp = el('cp'); if (!cp || cp.closest('#cwz') || cp.dataset.aide) return;
    cp.dataset.aide = '1';
    var page = el('pg') || document.body;
    page.querySelectorAll('label').forEach(function (l) {
      var c = l.querySelector('input,select,textarea'); if (!c || !helpText(c.id)) return;
      l.htmlFor = c.id;   // sans cela, toucher l’intitulé activerait le bouton « ? » au lieu du champ
      var line = document.createElement('span'); line.className = 'cwz-in';   // intitulé et « ? » sur la même ligne
      while (l.firstChild && l.firstChild !== c) line.appendChild(l.firstChild);
      line.insertAdjacentHTML('beforeend', tip(helpText(c.id)));
      l.insertBefore(line, c);
    });
    page.querySelectorAll('th').forEach(function (th) {
      var name = th.textContent.trim(), text = HEADS[name] ? helpText(HEADS[name]) : HEAD_TEXT[name];
      if (!text || th.querySelector('.cwz-q')) return;
      var head = document.createElement('span'); head.className = 'cwz-th';   // « ? » posé en exposant : la colonne ne s’élargit pas
      while (th.firstChild) head.appendChild(th.firstChild);
      head.insertAdjacentHTML('beforeend', tip(text));
      th.appendChild(head);
    });
    if (!el('cwz-pop')) document.body.insertAdjacentHTML('beforeend', '<div id="cwz-pop" role="tooltip" hidden></div>');
  }
  document.addEventListener('click', function (ev) {
    if (ev.target.closest('#cwz')) return;   // l’assistant gère ses propres bulles
    var q = ev.target.closest('.cwz-q');
    if (q) { ev.preventDefault(); ev.stopPropagation(); toggleTip(q); } else if (!ev.target.closest('#cwz-pop')) hideTip();
  }, true);
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') hideTip(); });
  window.addEventListener('scroll', hideTip, true);
  if (window.MutationObserver) new MutationObserver(function () {
    if (el('cp')) decorate();
    var pop = el('cwz-pop'); if (pop && !pop.closest('#cwz') && !el('cp')) pop.remove();   // écran quitté
  }).observe(document.body, { childList: true, subtree: true });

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
