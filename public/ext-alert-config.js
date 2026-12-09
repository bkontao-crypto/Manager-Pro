/* Écran « Mes alertes » : réglages communs, puis une ligne Oui / Non par alerte. Enregistrement automatique. */
(function () {
  'use strict';
  if (typeof V === 'undefined' || typeof VM === 'undefined') return;

  var ALERT_KINDS = [
    { id: 'stock_low', label: 'Stock sous le minimum', desc: 'Quand la quantité d’un produit passe sous le seuil défini sur la fiche produit.', needsThreshold: false },
    { id: 'cash_variance', label: 'Écart de caisse', desc: 'Écart entre caisse théorique et caisse comptée.', needsThreshold: true, units: [['XOF', 'Montant (FCFA)'], ['percent', 'Pourcentage %']] },
    { id: 'shift_close', label: 'Écart à la clôture de quart', desc: 'Écart détecté à la fermeture d’un quart.', needsThreshold: true, units: [['XOF', 'Montant (FCFA)'], ['percent', 'Pourcentage %']] },
    { id: 'counter_anomaly', label: 'Compteur / jauge incohérent', desc: 'Index pompe ou jaugeage anormal.', needsThreshold: true, units: [['litres', 'Litres'], ['percent', 'Pourcentage %']] },
    { id: 'tank_variance', label: 'Écart de cuve (jaugeage)', desc: 'Stock mesuré en cuve différent du théorique (jauge d’ouverture + réceptions − litres pompés) au-delà de la tolérance de 0,5 %.', needsThreshold: false },
    { id: 'stock_anomaly', label: 'Écart de stock', desc: 'Différence inventaire / stock système.', needsThreshold: true, units: [['units', 'Unités'], ['litres', 'Litres'], ['percent', 'Pourcentage %']] },
    { id: 'purchase_variance', label: 'Écart facture fournisseur', desc: 'Écart entre commande et facture fournisseur.', needsThreshold: true, units: [['XOF', 'Montant (FCFA)'], ['percent', 'Pourcentage %']] },
    { id: 'late_arrival', label: 'Retard employé', desc: 'Retard au-delà du seuil en minutes.', needsThreshold: true, units: [['minutes', 'Minutes']] },
    { id: 'absence', label: 'Absence', desc: 'Absence signalée ou détectée.', needsThreshold: false },
    { id: 'account_inactive', label: 'Compte utilisateur inactif', desc: 'Compte sans connexion depuis X jours.', needsThreshold: true, units: [['days', 'Jours']] },
    { id: 'account_locked', label: 'Compte bloqué', desc: 'Compte verrouillé après échecs de connexion.', needsThreshold: false },
    { id: 'payroll_pending', label: 'Bulletins de paie en attente', desc: 'Paie non finalisée.', needsThreshold: false },
    { id: 'payroll_anomaly', label: 'Anomalie de paie', desc: 'Incohérence détectée sur la paie.', needsThreshold: false },
    { id: 'incident_note', label: 'Note d’incident', desc: 'Incident saisi dans le système.', needsThreshold: false },
    { id: 'license_expiring', label: 'Licence bientôt expirée', desc: 'Avertissement avant expiration du contrat.', needsThreshold: true, units: [['days', 'Jours']] },
    { id: 'daily_summary', label: 'Résumé du soir', desc: 'Chaque jour, à partir de l’heure choisie : ventes par pompe, quarts, écarts de caisse et anomalies du jour. L’alerte doit d’abord être activée.', needsThreshold: true, units: [['hours', 'Heure d’envoi (1 à 23)']] },
    { id: 'tank_runout', label: 'Rupture de cuve prévue', desc: 'Prévient quand le stock estimé d’un carburant ne couvre plus que X jours de vente (moyenne des 7 derniers jours).', needsThreshold: true, units: [['days', 'Jours']] },
    { id: 'shift_long', label: 'Quart ouvert trop longtemps', desc: 'Prévient quand un quart reste ouvert plus de X heures sans être clôturé.', needsThreshold: true, units: [['hours', 'Heures']] },
    { id: 'login_unusual', label: 'Connexion de nuit', desc: 'Prévient le gérant quand un compte se connecte entre 23 h et 5 h (heure du serveur).', needsThreshold: false },
    { id: 'backup_failure', label: 'Échec de sauvegarde', desc: 'La sauvegarde automatique a échoué.', needsThreshold: false }
  ];

  // Seuils proposés à la première activation (modifiables à l'écran).
  var DEFAULTS = { cash_variance: 1000, shift_close: 1000, counter_anomaly: 5, stock_anomaly: 5, purchase_variance: 1000, late_arrival: 15, account_inactive: 30, license_expiring: 15, daily_summary: 20, tank_runout: 3, shift_long: 12 };
  var RECOMMENDED = ['stock_low', 'cash_variance', 'tank_variance', 'shift_long'];
  var CHANNELS = [['email', 'E-mail'], ['sms', 'SMS'], ['whatsapp', 'WhatsApp']];

  var state = { data: null, common: null, owner: null, queue: Promise.resolve() };

  function canManage() {
    return typeof can === 'function' && (can('settings.edit') || can('user.manage'));
  }
  function metaOf(kind) { return ALERT_KINDS.find(function (x) { return x.id === kind; }); }
  function cfgByKind(kind) {
    var list = (state.data && state.data.configs) || [];
    return list.find(function (c) { return c.alert_kind === kind; }) || null;
  }
  function activeConfigs() {
    return ALERT_KINDS.map(function (m) { return cfgByKind(m.id); }).filter(function (c) { return c && c.active; });
  }
  function signature(c) {
    return JSON.stringify([(c.copy_user_ids || []).map(Number).sort(), (c.channels || ['app']).slice().sort(), !!c.notify_employee]);
  }

  // Réglages communs : repris des alertes actives, sinon le compte connecté.
  function readCommon() {
    var active = activeConfigs();
    var owner = ME ? ME.id : null;
    if (!active.length && state.common && state.owner === owner) return;
    var recipients = new Set(), channels = new Set();
    active.forEach(function (c) {
      (c.copy_user_ids || []).forEach(function (id) { recipients.add(Number(id)); });
      (c.channels || []).forEach(function (ch) { if (ch !== 'app') channels.add(ch); });
    });
    if (!active.length && ME && (state.data.users || []).some(function (u) { return Number(u.id) === Number(ME.id); })) recipients.add(Number(ME.id));
    state.owner = owner;
    state.common = { recipients: recipients, channels: channels, notifyEmp: active.length ? active.some(function (c) { return c.notify_employee; }) : true };
  }

  async function load() {
    state.data = await G('/messaging/alert-config');
    return state.data;
  }

  function channelsHtml() {
    var info = state.data.channels || {};
    var off = [];
    var html = '<label class="ac-chip"><input type="checkbox" checked disabled> Application</label>';
    CHANNELS.forEach(function (c) {
      var i = info[c[0]] || { available: false };
      var on = state.common.channels.has(c[0]);
      if (!i.available && !on) { off.push(c[1]); return; }
      html += '<label class="ac-chip"><input type="checkbox" ' + (on ? 'checked' : '') + ' onchange="alertCfgChannel(\'' + c[0] + '\', this.checked)"> ' + c[1] + '</label>';
    });
    return '<div class="ac-chips">' + html + '</div>' +
      (off.length ? '<p class="muted ac-note">Pas encore disponible : ' + off.join(', ') + '.</p>' : '');
  }

  function commonHtml() {
    var users = state.data.users || [];
    var active = activeConfigs();
    var differ = active.length > 1 && active.some(function (c) { return signature(c) !== signature(active[0]); });
    var recipients = users.map(function (u) {
      var id = Number(u.id);
      return '<label class="ac-chip"><input type="checkbox" ' + (state.common.recipients.has(id) ? 'checked' : '') +
        ' onchange="alertCfgRecipient(' + id + ', this.checked)"> ' + esc(u.full_name || u.login || ('#' + id)) +
        (u.role_label || u.role ? ' <span class="muted">' + esc(u.role_label || u.role) + '</span>' : '') + '</label>';
    }).join('');
    return '<section class="ac-box"><h3>Qui prévenir, et comment ?</h3><p class="muted ac-note">Valable pour toutes les alertes.</p>' +
      (differ ? '<p class="warn ac-note">Certaines alertes ont des réglages différents. Un changement ici les rend identiques.</p>' : '') +
      (users.length ? '<div class="ac-chips">' + recipients + '</div>' : '<p class="warn ac-note">Aucun utilisateur disponible. Créez d’abord un compte.</p>') +
      channelsHtml() +
      '<label class="ac-chip"><input type="checkbox" ' + (state.common.notifyEmp ? 'checked' : '') + ' onchange="alertCfgEmployee(this.checked)"> Prévenir aussi l’employé concerné</label>' +
      '</section>';
  }

  function rowHtml(meta) {
    var cfg = cfgByKind(meta.id);
    var on = !!(cfg && cfg.active);
    var threshold = '';
    if (on && meta.needsThreshold) {
      var unit = cfg.threshold_unit || meta.units[0][0];
      threshold = '<div class="ac-threshold"><label>Seuil <input type="number" min="0" step="any" id="ac-thr-' + meta.id + '" value="' + esc(String(Number(cfg.threshold_value) || DEFAULTS[meta.id])) + '" onchange="alertCfgThreshold(\'' + meta.id + '\')"></label>' +
        '<select id="ac-unit-' + meta.id + '" aria-label="Unité" onchange="alertCfgThreshold(\'' + meta.id + '\')">' +
        meta.units.map(function (u) { return '<option value="' + u[0] + '"' + (u[0] === unit ? ' selected' : '') + '>' + esc(u[1]) + '</option>'; }).join('') +
        '</select></div>';
    }
    return '<div class="ac-row"><div class="ac-text"><b>' + esc(meta.label) + '</b><span class="muted">' + esc(meta.desc) + '</span></div>' + threshold +
      '<button type="button" class="ac-switch' + (on ? ' on' : '') + '" role="switch" aria-checked="' + on + '" aria-label="' + esc(meta.label) + '" onclick="alertCfgToggle(\'' + meta.id + '\')">' + (on ? 'Oui' : 'Non') + '</button></div>';
  }

  function screenHtml() {
    return commonHtml() +
      '<section class="ac-box"><div class="ac-listhead"><b>' + activeConfigs().length + ' alerte(s) active(s) sur ' + ALERT_KINDS.length + '</b>' +
      '<button type="button" class="b2" onclick="alertCfgRecommended()">Activer les alertes conseillées</button></div>' +
      ALERT_KINDS.map(rowHtml).join('') + '</section>';
  }

  function paint() {
    var root = document.getElementById('ac-root');
    if (root) root.innerHTML = screenHtml();
  }

  async function vAlertCfg() {
    if (ME && ME.is_global) return '<p class="warn">La configuration des alertes station est réservée aux comptes clients.</p>';
    if (!canManage()) return '<p class="warn">Permission settings.edit ou user.manage requise.</p>';
    try {
      await load();
    } catch (e) {
      return '<p class="warn">' + esc(e.message || 'Impossible de charger les alertes') + '</p>';
    }
    if (state.data.enabled === false) return '<p class="warn">Alertes automatiques désactivées par le contrat. Demandez à l’Administrateur Principal d’activer cette option.</p>';
    readCommon();
    return '<h2 style="margin-top:0">Mes alertes</h2><p class="muted">Activez ce qui vous intéresse. C’est enregistré automatiquement.</p>' +
      '<div class="bar"><button type="button" class="b2" onclick="msgReportSchedulesOpen()">Rapports programmés</button></div>' +
      '<div id="ac-root">' + screenHtml() + '</div>';
  }

  // Les enregistrements sont faits l'un après l'autre, puis l'écran est relu depuis le serveur.
  function run(task, message) {
    state.queue = state.queue.then(async function () {
      try {
        await task();
        if (message) toast(message, 'success');
      } catch (e) {
        toast(typeof errMsg === 'function' ? errMsg(e) : (e.message || e), 'error');
      }
      try { await load(); readCommon(); } catch (e) { console.warn('[alertes]', e.message); }
      paint();
    });
    return state.queue;
  }

  function commonValues() {
    return {
      copy_user_ids: Array.from(state.common.recipients),
      channels: ['app'].concat(Array.from(state.common.channels)),
      notify_employee: state.common.notifyEmp
    };
  }

  // values : réglages communs ; sans eux, ceux de l'alerte sont conservés.
  function put(meta, values, threshold, unit) {
    var cfg = cfgByKind(meta.id) || {};
    var body = Object.assign({
      alert_kind: meta.id,
      station_id: cfg.station_id != null ? Number(cfg.station_id) : null,
      copy_user_ids: (cfg.copy_user_ids || []).map(Number),
      channels: cfg.channels || ['app'],
      notify_employee: !!cfg.notify_employee,
      active: true
    }, values || {});
    if (meta.needsThreshold) {
      body.threshold_value = threshold || Number(cfg.threshold_value) || DEFAULTS[meta.id];
      body.threshold_unit = unit || cfg.threshold_unit || meta.units[0][0];
      body.threshold_percent = cfg.threshold_percent != null ? Number(cfg.threshold_percent) : null;
    }
    return api('PUT', '/messaging/alert-config', body);
  }

  function hasRecipient() {
    if (state.common.recipients.size) return true;
    toast('Sélectionnez au moins un destinataire.', 'error');
    paint();
    return false;
  }

  window.alertCfgToggle = function (kind) {
    var meta = metaOf(kind), cfg = cfgByKind(kind);
    if (!meta) return;
    if (cfg && cfg.active) {
      return run(function () { return api('PATCH', '/messaging/alert-config/' + cfg.id + '/active', { active: false }); }, 'Désactivée : ' + meta.label);
    }
    if (!hasRecipient()) return;
    return run(function () { return put(meta, commonValues()); }, 'Activée : ' + meta.label);
  };

  window.alertCfgThreshold = function (kind) {
    var meta = metaOf(kind);
    var threshold = Number(document.getElementById('ac-thr-' + kind).value);
    var unit = document.getElementById('ac-unit-' + kind).value;
    if (!(Number.isFinite(threshold) && threshold > 0)) { toast('Le seuil doit être supérieur à 0.', 'error'); paint(); return; }
    return run(function () { return put(meta, null, threshold, unit); }, 'Seuil enregistré');
  };

  // Un réglage commun modifié est appliqué à toutes les alertes actives.
  function applyCommon() {
    if (activeConfigs().length && !hasRecipient()) { state.common = null; readCommon(); paint(); return; }
    var values = commonValues();
    return run(async function () {
      for (var i = 0; i < ALERT_KINDS.length; i++) {
        var cfg = cfgByKind(ALERT_KINDS[i].id);
        if (cfg && cfg.active) await put(ALERT_KINDS[i], values);
      }
    }, activeConfigs().length ? 'Réglages enregistrés' : null);
  }
  function setIn(set, value, on) { if (on) set.add(value); else set.delete(value); }
  window.alertCfgRecipient = function (id, on) { setIn(state.common.recipients, Number(id), on); return applyCommon(); };
  window.alertCfgChannel = function (channel, on) { setIn(state.common.channels, channel, on); return applyCommon(); };
  window.alertCfgEmployee = function (on) { state.common.notifyEmp = !!on; return applyCommon(); };

  window.alertCfgRecommended = function () {
    if (!hasRecipient()) return;
    var values = commonValues();
    return run(async function () {
      for (var i = 0; i < RECOMMENDED.length; i++) {
        var cfg = cfgByKind(RECOMMENDED[i]);
        if (!cfg || !cfg.active) await put(metaOf(RECOMMENDED[i]), values);
      }
    }, 'Alertes conseillées activées');
  };

  // Les boutons « Configurer les alertes » des autres écrans ouvrent cette page.
  window.msgAlertConfigOpen = function () { go('alertcfg'); };

  V.alertcfg = ['Config. alertes', 'settings.edit|user.manage'];
  VM.alertcfg = vAlertCfg;
  if (typeof NAV_ICONS !== 'undefined') NAV_ICONS.alertcfg = '⚙️';
})();
