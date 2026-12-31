/* ext-pointage.js — Présences : carte « Pointage » de l'employé (accueil, quart, profil) et écran de gestion du gérant.
 * Le serveur décide de tout (mode, QR code, droits) ; ce fichier ne fait qu'afficher et transmettre. */
(function () {
  'use strict';
  if (typeof V === 'undefined' || typeof VM === 'undefined') return;

  const LABEL = { present: 'Présent', absent: 'Absent', retard: 'En retard', conge: 'Congé', maladie: 'Maladie', mission: 'Mission', repos: 'Repos', autre: 'Autre' };
  const COLOR = { present: '#16a34a', retard: '#d97706', absent: '#dc2626' };
  const SOURCE = { manuel_gerant: 'Gérant', manuel_employe: 'Employé', qr: 'QR code', vente: 'Automatique (vente)', quart: 'Automatique (quart)' };
  const say = (m, k) => { if (typeof toast === 'function') toast(m, k || ''); };
  const run = fn => async function () { try { await fn.apply(this, arguments); } catch (e) { say((e && e.message) || 'Erreur', 'error'); } };
  const ymdNow = () => new Date().toISOString().slice(0, 10);   // GMT = heure du Mali
  const hour = v => (v ? new Date(v).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) : '');
  const dayFr = d => new Date(d + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  const tag = s => s ? '<span class="tag" style="background:' + (COLOR[s] || '#64748b') + '22;color:' + (COLOR[s] || '#64748b') + '">' + esc(LABEL[s] || s) + '</span>' : '<span class="tag">Non pointé</span>';
  const canEdit = () => can('hr.attendance.manage|hr.attendance.correct|hr.manage');
  const canSetup = () => can('hr.attendance.manage|hr.manage');

  /* ───────── Carte « Mon pointage » ───────── */
  let ME_STATE = null;
  // Module RH absent du contrat : inutile d'interroger le serveur, il refuserait (403).
  const horsContrat = () => {
    const c = (typeof ME !== 'undefined' && ME && ME.contract) || null;
    if (!c || c.unrestricted) return false;
    const f = c.features || {}, on = v => v === true || v === 'true' || v === 1;
    return !on(f.can_access_hr) && !on(f.modules && f.modules.hr);
  };
  // Rappel du jour concerné quand le départ attendu n'est pas celui de la présence affichée.
  const departure = d => d.departure && (!d.record || d.departure.id !== d.record.id)
    ? '<p class="muted" style="margin:8px 0 0">Départ à saisir pour le ' + esc(dayFr(d.departure.work_date)) + '.</p>' : '';
  async function card() {
    if (horsContrat() || ['ADMIN', 'GERANT'].includes(ME && ME.role)) return '';
    let d; try { d = await G('/hr/v2/me/pointage'); } catch (_) { return ''; }
    ME_STATE = d;
    if (!d || !d.enabled) return '';
    const r = d.record, qr = d.mode === 'qr';
    let info = 'Vous n’avez pas encore pointé aujourd’hui.';
    if (r) info = d.locked ? 'Votre gérant a enregistré : ' + (LABEL[r.status] || r.status) + '.'
      : 'Arrivée ' + (hour(r.time_in) || '—') + (r.time_out ? ' · Départ ' + hour(r.time_out) : '') + (r.late_minutes ? ' · Retard ' + r.late_minutes + ' min' : '') + ' (' + (SOURCE[r.source] || r.source) + ')';
    const btn = (action, label) => '<button type="button" style="width:100%;margin:8px 0 0;padding:14px;font-size:15px;font-weight:700" onclick="smpPointer(\'' + action + '\')">' + (qr && action === 'arrivee' ? '📷 ' : '✅ ') + label + '</button>';
    return '<div class="card" style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>Mon pointage</b>' + (r ? tag(r.status) : tag(null)) + '</div>' +
      '<p class="muted" style="margin:6px 0 0">' + esc(info) + '</p>' +
      // Un seul bouton à la fois : arrivée tant que l'employé n'a pas pointé, départ ensuite.
      (d.can_arrive ? btn('arrivee', qr ? 'Pointage d’arrivée (scanner le QR code)' : 'Pointage d’arrivée')
        : d.can_depart ? departure(d) + btn('depart', 'Saisir mon départ') : '') + '</div>';
  }

  const send = run(async function (action, data) {
    const r = await Po('/hr/v2/me/pointage', Object.assign({ action }, data));
    say(r.late_minutes ? 'Arrivée enregistrée avec ' + r.late_minutes + ' min de retard.' : 'Arrivée enregistrée.', 'success');
    go(cur, arg);
  });
  // Départ : date et heure saisies par l'employé, sans scan.
  function departForm() {
    const now = new Date().toISOString(), min = ((ME_STATE.departure && ME_STATE.departure.time_in) || now).slice(0, 10);
    modal('<h3>Mon départ</h3><label>Date de descente<input id="pt-dd" type="date" min="' + min + '" max="' + now.slice(0, 10) + '" value="' + now.slice(0, 10) + '"></label>' +
      '<label>Heure de descente<input id="pt-dh" type="time" value="' + now.slice(11, 16) + '"></label>' +
      '<div class="r"><button class="b2" type="button" onclick="closeM()">Annuler</button><button type="button" onclick="smpDepart()">Enregistrer</button></div>');
  }
  window.smpDepart = run(async function () {
    const date = document.getElementById('pt-dd').value, time = document.getElementById('pt-dh').value;
    if (!date || !time) return say('Indiquez la date et l’heure.', 'error');
    await Po('/hr/v2/me/pointage', { action: 'depart', date, time });
    closeM(); say('Départ enregistré.', 'success'); go(cur, arg);
  });
  window.smpPointer = function (action) {
    if (action === 'depart') return departForm();
    if (!ME_STATE || ME_STATE.mode !== 'qr') return send(action);
    if (typeof window.smpScanQr !== 'function') return say('Scanner indisponible.', 'error');
    window.smpScanQr(p => send(action, { code: p.code }), { title: 'Pointage d’arrivée',
      hint: 'Placez le QR code de présence de la station dans le cadre.', closeLabel: 'Annuler', noRef: true });
  };

  /* ───────── Écran du gérant ───────── */
  const F = { tab: 'jour', d1: ymdNow(), d2: ymdNow(), from: ymdNow().slice(0, 8) + '01', to: ymdNow() };
  let ROWS = [], SUM = [];
  window.ptTab = t => { F.tab = t; go('rhatt'); };
  // Filtre de la liste : « Du » et « Au ». Une date qui dépasse l'autre l'entraîne avec elle.
  window.ptDates = (d1, d2) => {
    if (d1) { F.d1 = d1; if (F.d2 < d1) F.d2 = d1; }
    if (d2) { F.d2 = d2; if (F.d1 > d2) F.d1 = d2; }
    go('rhatt');
  };
  window.ptToday = () => { F.d1 = F.d2 = ymdNow(); go('rhatt'); };
  window.ptRange = () => { F.from = document.getElementById('pt-from').value || F.from; F.to = document.getElementById('pt-to').value || F.to; go('rhatt'); };

  async function tabDay() {
    const oneDay = F.d1 === F.d2;   // un seul jour : tous les employés, y compris les non pointés
    const d = await G(oneDay ? '/hr/v2/pointage/day?date=' + F.d1 : '/hr/v2/pointage/list?from=' + F.d1 + '&to=' + F.d2);
    ROWS = d.rows.map(x => Object.assign({ work_date: d.date }, x));
    const count = fn => ROWS.filter(fn).length;
    const act = (x, i) => !canEdit() ? '' : x.id
      ? '<button class="b2" type="button" onclick="ptEdit(' + i + ')">Modifier</button>'
      : (canSetup() ? '<button type="button" onclick="ptQuick(' + i + ',\'present\')">Présent</button> <button class="bd" type="button" onclick="ptQuick(' + i + ',\'absent\')">Absent</button> <button class="b2" type="button" onclick="ptEdit(' + i + ')">Détail</button>' : '');
    const dateInput = (label, value, call) => '<label>' + label + '<input type="date" value="' + value + '" max="' + ymdNow() + '" onchange="' + call + '"></label>';
    const head = ['Employé', 'Statut', 'Arrivée', 'Départ', 'Détails', ''];
    return '<div class="bar" style="flex-wrap:wrap;gap:8px;align-items:flex-end">' + dateInput('Du', F.d1, 'ptDates(this.value,null)') + dateInput('Au', F.d2, 'ptDates(null,this.value)') +
      '<button class="b2" type="button" onclick="ptToday()">Aujourd’hui</button></div>' +
      '<p><b>' + esc(oneDay ? dayFr(F.d1) : 'Du ' + dayFr(F.d1) + ' au ' + dayFr(F.d2)) + '</b></p>' +
      (d.truncated ? '<p class="warn">Période trop longue : seules les 2000 présences les plus récentes sont affichées.</p>' : '') +
      '<div class="cards">' + card2('Présents', count(x => x.status === 'present' || x.status === 'mission')) + card2('En retard', count(x => x.status === 'retard')) +
      card2('Absents', count(x => x.status === 'absent')) + (oneDay ? card2('Non pointés', count(x => !x.status)) : '') + '</div>' +
      T(oneDay ? head : ['Date'].concat(head), ROWS.map((x, i) => (oneDay ? [] : [new Date(x.work_date + 'T12:00:00Z').toLocaleDateString('fr-FR', { timeZone: 'UTC' })]).concat([
        esc(x.employee) + (x.position ? '<br><small class="muted">' + esc(x.position) + '</small>' : ''),
        tag(x.status) + (x.late_minutes ? '<br><small>' + Number(x.late_minutes) + ' min</small>' : ''), hour(x.time_in), hour(x.time_out),
        [x.source && (SOURCE[x.source] || x.source), x.notes, x.correction_reason && 'Corrigé : ' + x.correction_reason].filter(Boolean).map(esc).join('<br>'), act(x, i)])));
  }
  const card2 = (t, v) => '<div class="card"><small class="muted">' + t + '</small><div style="font-size:24px;font-weight:800">' + v + '</div></div>';

  window.ptQuick = run(async function (i, status) {
    const x = ROWS[i]; if (!x) return;
    const body = { employee_id: x.employee_id, work_date: x.work_date, status };
    if (status === 'present' && x.work_date === ymdNow()) body.time_in = new Date().toISOString().slice(11, 16);
    await Po('/hr/v2/pointage/mark', body); say('Présence enregistrée.', 'success'); go('rhatt');
  });
  window.ptEdit = function (i) {
    const x = ROWS[i]; if (!x) return;
    modal('<h3>' + esc(x.employee) + '</h3><p class="muted">' + esc(dayFr(x.work_date)) + '</p>' +
      '<label>Statut<select id="pt-s">' + Object.keys(LABEL).map(k => '<option value="' + k + '"' + (k === (x.status || 'present') ? ' selected' : '') + '>' + LABEL[k] + '</option>').join('') + '</select></label>' +
      '<div class="g"><label>Arrivée<input id="pt-in" type="time" value="' + hour(x.time_in) + '"></label><label>Départ<input id="pt-out" type="time" value="' + hour(x.time_out) + '"></label>' +
      '<label>Retard (min)<input id="pt-late" type="number" min="0" max="1440" value="' + (x.late_minutes || 0) + '"></label></div>' +
      '<label>Note<input id="pt-n" maxlength="500" value="' + esc(x.notes || '') + '"></label>' +
      (x.id ? '<label>Motif de la correction (obligatoire)<input id="pt-r" maxlength="400"></label>' : '') +
      '<div class="r"><button class="b2" type="button" onclick="closeM()">Annuler</button><button type="button" onclick="ptSave(' + i + ')">Enregistrer</button></div>');
  };
  window.ptSave = run(async function (i) {
    const x = ROWS[i]; if (!x) return;
    const v = i => (document.getElementById(i) || {}).value;
    await Po('/hr/v2/pointage/mark', { employee_id: x.employee_id, work_date: x.work_date, status: v('pt-s'), time_in: v('pt-in') || null, time_out: v('pt-out') || null,
      late_minutes: Number(v('pt-late') || 0), notes: v('pt-n') || null, reason: v('pt-r') || undefined });
    closeM(); say('Présence enregistrée.', 'success'); go('rhatt');
  });

  async function tabSummary() {
    const d = await G('/hr/v2/pointage/summary?from=' + F.from + '&to=' + F.to); SUM = d.rows;
    return '<div class="bar" style="flex-wrap:wrap;gap:8px"><label>Du<input id="pt-from" type="date" value="' + F.from + '"></label><label>Au<input id="pt-to" type="date" value="' + F.to + '"></label>' +
      '<button type="button" onclick="ptRange()">Afficher</button><button class="b2" type="button" onclick="ptCsv()"' + (SUM.length ? '' : ' disabled') + '>Exporter (CSV)</button></div>' +
      T(['Employé', 'Jours présents', 'Retards', 'Minutes de retard', 'Absences', 'Congés et autres', 'Heures'], SUM.map(x => [esc(x.employee), x.presences, x.retards, x.minutes_retard, x.absences, x.autres, x.heures]));
  }
  window.ptCsv = function () {
    // Un nom commençant par = + - @ serait lu comme une formule par le tableur : on le neutralise.
    const q = s => '"' + String(s).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""') + '"';
    const lines = [['Employé', 'Jours présents', 'Retards', 'Minutes de retard', 'Absences', 'Congés et autres', 'Heures']]
      .concat(SUM.map(x => [x.employee, x.presences, x.retards, x.minutes_retard, x.absences, x.autres, x.heures]));
    const url = URL.createObjectURL(new Blob(['\ufeff' + lines.map(l => l.map(q).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = 'presences_' + F.from + '_' + F.to + '.csv'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  let QR_TIMER = null;
  // L'écran n'est posé qu'après le retour de la vue : on attend la zone d'affichage (3 s au plus).
  const whenShown = (tries = 0) => { if (document.getElementById('pt-qr')) drawQr(); else if (tries < 30) QR_TIMER = setTimeout(() => whenShown(tries + 1), 100); };
  async function drawQr() {
    clearTimeout(QR_TIMER);
    const box = document.getElementById('pt-qr'); if (!box) return;
    try {
      const q = await G('/hr/v2/pointage/qr');
      box.innerHTML = q.svg; const s = box.querySelector('svg'); if (s) s.style.cssText = 'width:100%;height:auto';
      if (q.dynamic) QR_TIMER = setTimeout(drawQr, Math.max(q.expires_in, 1) * 1000 + 300);
    } catch (e) { box.textContent = (e && e.message) || 'QR code indisponible'; if (document.getElementById('pt-qr')) QR_TIMER = setTimeout(drawQr, 10000); }
  }
  async function tabQr() {
    const cfg = await G('/hr/v2/pointage/config');
    clearTimeout(QR_TIMER); whenShown();
    return '<style>@media print{body *{visibility:hidden}#pt-sheet,#pt-sheet *{visibility:visible}#pt-sheet{position:absolute;left:0;top:0;width:100%}}</style>' +
      (cfg.mode !== 'qr' ? '<p class="warn">Le pointage est en mode manuel : ce QR code ne sert qu’après avoir choisi « QR code » dans les réglages.</p>' : '') +
      '<div id="pt-sheet" style="text-align:center;max-width:420px;margin:0 auto"><h3>Présence du personnel</h3><p>Ouvrez l’application, touchez « Pointage » et scannez ce code.</p><div id="pt-qr">Chargement…</div></div>' +
      '<div class="bar" style="justify-content:center;flex-wrap:wrap;gap:8px">' + (cfg.qr_dynamic ? '<span class="muted">Code renouvelé chaque minute : laissez cet écran affiché à la station.</span>' : '<button type="button" onclick="window.print()">Imprimer</button>') +
      '<button class="b2" type="button" onclick="ptRenew()">Annuler ce code et en créer un nouveau</button></div>';
  }
  window.ptRenew = run(async function () {
    if (!confirm('L’ancien QR code ne fonctionnera plus. Continuer ?')) return;
    await Po('/hr/v2/pointage/qr/renew', {}); say('Nouveau QR code créé.', 'success'); go('rhatt');
  });

  async function tabConfig() {
    const c = await G('/hr/v2/pointage/config');
    const box = (id, on, text) => '<label style="display:flex;flex-direction:row;gap:10px;align-items:center;text-align:left"><input type="checkbox" id="' + id + '"' + (on ? ' checked' : '') + ' style="width:auto;flex:0 0 auto;margin:0"><span>' + text + '</span></label>';
    return '<div class="card">' + box('pc-emp', c.employee_pointing, 'Les employés peuvent pointer eux-mêmes') +
      '<label>Manière de pointer<select id="pc-mode"><option value="qr"' + (c.mode === 'qr' ? ' selected' : '') + '>QR code à scanner</option><option value="manuel"' + (c.mode === 'manuel' ? ' selected' : '') + '>Manuelle (un bouton)</option></select></label>' +
      box('pc-dyn', c.qr_dynamic, 'QR code renouvelé chaque minute (il faut un écran à la station ; une photo du code ne sert à rien)') +
      box('pc-sale', c.auto_sales, 'Sans pointage : marquer présent à la première vente à son nom') +
      box('pc-shift', c.auto_shift, 'Marquer présent dès l’affectation à un quart, et noter le départ à la clôture') +
      '<div class="g"><label>Heure de début (si pas de planning)<input id="pc-start" type="time" value="' + esc(c.start_time || '') + '"></label><label>Tolérance de retard (min)<input id="pc-tol" type="number" min="0" max="240" value="' + Number(c.tolerance) + '"></label></div>' +
      '<p class="muted">Sans heure de début ni planning, aucun retard n’est calculé.</p><button type="button" onclick="ptConfigSave()">Enregistrer les réglages</button></div>';
  }
  window.ptConfigSave = run(async function () {
    const el = i => document.getElementById(i);
    await Pu('/hr/v2/pointage/config', { employee_pointing: el('pc-emp').checked, mode: el('pc-mode').value, qr_dynamic: el('pc-dyn').checked,
      auto_sales: el('pc-sale').checked, auto_shift: el('pc-shift').checked, start_time: el('pc-start').value || '', tolerance: Number(el('pc-tol').value || 0) });
    say('Réglages enregistrés.', 'success'); go('rhatt');
  });

  VM.rhatt = async function () {
    const tabs = [['jour', 'Présences'], ['bilan', 'Historique']].concat(canSetup() ? [['qr', 'QR code'], ['reglages', 'Réglages']] : []);
    if (!tabs.some(t => t[0] === F.tab)) F.tab = 'jour';
    let body;
    try { body = await ({ jour: tabDay, bilan: tabSummary, qr: tabQr, reglages: tabConfig })[F.tab](); }
    catch (e) { body = '<p class="warn">' + esc((e && e.message) || 'Chargement impossible') + '</p>'; }
    return (await card()) + '<h2 style="margin-top:0">Gestion des présences</h2><div class="bar" style="flex-wrap:wrap;gap:6px">' +
      tabs.map(t => '<button type="button" class="' + (F.tab === t[0] ? '' : 'b2') + '" onclick="ptTab(\'' + t[0] + '\')">' + t[1] + '</button>').join('') + '</div>' + body +
      '<div class="bar"><button class="b2" type="button" onclick="go(\'rhdash\')">Retour</button></div>';
  };

  /* ───────── Vue « Mon pointage » et carte sur les accueils ───────── */
  V.pointage = ['Mon pointage', '*'];
  if (typeof NAV_ICONS !== 'undefined') NAV_ICONS.pointage = '🕘';
  if (typeof TITLES === 'object' && TITLES) TITLES.pointage = ['Mon pointage'];
  VM.pointage = async function () {
    return (await card()) || '<div class="card"><p class="muted">Le pointage n’est pas disponible pour ce compte : il doit être rattaché à une fiche employé active, et le pointage par les employés doit être activé par le gérant.</p></div>';
  };
  // Accueil du téléphone : la carte se place juste avant les boutons Vente / Scan.
  if (VM.pompiste) {
    const base = VM.pompiste;
    VM.pompiste = async function () {
      const [html, c] = await Promise.all([base.apply(this, arguments), card()]);
      // Juste sous l'en-tête : avant l'avertissement « aucun quart » s'il existe, sinon avant les boutons.
      return c ? html.replace(/<div class="pp-(note-lock|main)">/, m => c + m) : html;
    };
  }
  ['quart', 'moi', 'rhme'].forEach(k => {
    const base = VM[k]; if (!base) return;
    VM[k] = async function () { const [html, c] = await Promise.all([base.apply(this, arguments), card()]); return c + html; };
  });
})();
