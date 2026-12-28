/* Alerte dette : champ « Délai de paiement » dès qu'un client est choisi dans une vente, et liste « Dettes à suivre ».
 * Le Super Admin active ou désactive la fonction dans la fiche du compte client. */
(function () {
  'use strict';
  var state = null, at = 0;
  async function load(force) {
    if (!force && state && Date.now() - at < 60000) return state;
    try { state = await G('/debt-reminders'); at = Date.now(); } catch (e) { state = { enabled: false, rows: [] }; }
    return state;
  }
  var fr = function (d) { return String(d).split('-').reverse().join('/'); };
  function fieldHtml() {
    var l = document.createElement('label'); l.className = 'smp-due';
    l.innerHTML = 'Délai de paiement (facultatif)<input type="date" id="smp_due" min="' + dayNow() + '">';
    return l;
  }
  // Listes « Client » des fenêtres de vente, et formulaire de facture de la fiche client (client déjà choisi).
  async function place() {
    var sel = document.querySelector('#m #fu, #m #pc, #m #f_c');
    var invoice = document.querySelector('form[onsubmit*="submitCustomerInvoice"]');
    var old = document.querySelector('.smp-due');
    var host = invoice || (sel && sel.value && /client/i.test((sel.closest('label') || {}).textContent || '') ? sel : null);
    if (!host) { if (old) old.remove(); return; }
    if (old || !(await load()).enabled || document.querySelector('.smp-due')) return;
    if (invoice) { var btn = invoice.querySelector('[type="submit"]'); if (btn) btn.parentNode.insertBefore(fieldHtml(), btn); else invoice.appendChild(fieldHtml()); }
    else if (sel.isConnected && sel.value) sel.closest('label').after(fieldHtml());
  }
  document.addEventListener('change', function (ev) { if (/^(fu|pc|f_c)$/.test(ev.target.id)) place(); });

  // La date suit la vente envoyée (en ligne ou gardée hors ligne).
  function addDue(body) {
    var input = document.getElementById('smp_due');
    // Une vente gardée hors ligne garde sa propre date : elle ne reprend pas celle d’une fenêtre ouverte ensuite.
    if (!input || !input.value || !input.offsetParent || !body || body.offline_at || !body.customer_id) return;
    if (body.payments && !body.payments.some(function (p) { return p.method === 'credit'; }))
      throw new Error('Le délai de paiement concerne une vente à crédit : choisissez « À crédit » ou videz la date.');
    body.payment_due_date = input.value;
  }
  var baseApi = window.api;
  if (typeof baseApi === 'function') window.api = async function (m, p, b) {
    if (m === 'POST' && (p === '/sales' || p === '/sales/fuel')) addDue(b);
    return baseApi.apply(this, arguments);
  };
  var baseFuel = window.smpFuelSale;
  if (baseFuel) window.smpFuelSale = async function (b) { addDue(b); return baseFuel.apply(this, arguments); };

  // Une fiche par client : son nom en en-tête, puis ses dettes suivies.
  var CSS = '.dd-sec{margin:14px 0}.dd-title{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 8px;font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--m)}'
    + '.dd-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,420px),1fr));gap:12px}'
    + '.dd-card{background:var(--c);border:1px solid var(--bd);border-radius:16px;overflow:hidden;box-shadow:0 6px 18px rgba(15,23,42,.07);text-align:left}'
    + '.dd-head{display:flex;align-items:center;gap:12px;padding:14px 16px;background:linear-gradient(135deg,#0f2a5f,#1d4ed8);color:#fff}'
    + '.dd-av{flex:0 0 44px;height:44px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.18);font-weight:800}'
    + '.dd-who{flex:1;min-width:0}.dd-who h3{margin:0;font-size:18px;color:#fff;overflow-wrap:anywhere}.dd-who small{color:rgba(255,255,255,.8)}'
    + '.dd-sum{text-align:right}.dd-sum small{display:block;color:rgba(255,255,255,.8)}.dd-sum b{font-size:17px;white-space:nowrap}'
    + '.dd-row{display:grid;grid-template-columns:1fr 1fr auto;align-items:center;gap:10px;padding:11px 16px;border-top:1px solid var(--bd)}.dd-head+.dd-row{border-top:0}'
    + '.dd-row small{display:block;color:var(--m);font-size:11px}.dd-row b{font-size:14px}.dd-late b.dd-date{color:var(--r)}.dd-row button{margin:0;white-space:nowrap}'
    + '@media (max-width:520px){.dd-row{grid-template-columns:1fr 1fr}.dd-row button{grid-column:1/-1}}';
  function initials(n) { return String(n).trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join(''); }
  async function card() {
    var s = await load(true);
    if (!s.manager || !s.rows.length) return '';
    var late = s.rows.filter(function (x) { return x.days_late > 0; }).length, by = new Map();
    s.rows.forEach(function (x) { if (!by.has(x.customer_id)) by.set(x.customer_id, []); by.get(x.customer_id).push(x); });
    var cards = Array.from(by.values()).map(function (list) {
      var c = list[0], total = list.reduce(function (a, x) { return a + x.amount; }, 0);
      return '<article class="dd-card"><header class="dd-head"><span class="dd-av" aria-hidden="true">' + esc(initials(c.customer)) + '</span><div class="dd-who"><h3>' + esc(c.customer) + '</h3><small>' + esc(c.phone || 'Téléphone non renseigné') + '</small></div>'
        + '<div class="dd-sum"><small>Dettes suivies</small><b>' + f(total) + '</b></div></header>' + list.map(function (x) {
          return '<div class="dd-row' + (x.days_late ? ' dd-late' : '') + '"><div><small>Montant</small><b>' + f(x.amount) + '</b></div><div><small>' + (x.days_late ? x.days_late + ' jour(s) de retard' : 'À payer le') + '</small><b class="dd-date">' + fr(x.due_date) + '</b></div>'
            + '<button type="button" class="b2" onclick="smpStopDebt(' + Number(x.id) + ')">Arrêter l’alerte</button></div>';
        }).join('') + '</article>';
    }).join('');
    return '<style>' + CSS + '</style><section class="dd-sec" id="smp-debts"><div class="dd-title">Suivi des dettes' + (late ? ' <span class="tag x">' + late + ' en retard</span>' : '') + '</div><div class="dd-grid">' + cards + '</div></section>';
  }
  window.smpStopDebt = function (id) {
    ask('Arrêter l’alerte pour cette dette ? La dette reste enregistrée.', async function () {
      try { await Po('/debt-reminders/' + Number(id) + '/stop', {}); toast('Alerte arrêtée', 'success'); go(cur); } catch (e) { toast(errMsg(e), 'error'); }
    });
  };
  ['cli', 'dash'].forEach(function (k) {
    var base = typeof VM !== 'undefined' && VM[k];
    if (base) VM[k] = async function () {
      var out = await Promise.all([base.apply(this, arguments), card()]);
      if (k === 'dash' || !out[1]) return out[1] + out[0];
      // Liste des clients : sous le titre et les indicateurs de la page, juste avant la recherche.
      var tries = 0, move = function () {
        var sec = document.getElementById('smp-debts'), q = document.getElementById('cli-q');
        if (sec && q) q.closest('.bar, div').before(sec); else if (++tries < 20) setTimeout(move, 100);
      };
      setTimeout(move, 100);
      return out[0] + out[1];
    };
  });
})();
