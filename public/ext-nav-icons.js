/* Une icône dédiée par sous-onglet du menu (toutes différentes).
   Chargé après les autres modules : cette liste fait foi. Une nouvelle vue s'ajoute ici.
   Le menu du superadmin garde ses pictogrammes dessinés (voir ext-shell.js) ; la barre du bas a les siens ci-dessous. */
(function () {
  if (typeof NAV_ICONS === 'undefined') return;
  Object.assign(NAV_ICONS, {
    // Tableaux de bord
    dash: '📊', direction: '🧭', moidash: '🎛️', consolidee: '🏢', parstation: '📍', eod: '🌙',
    // Ventes, caisse, quarts, stock, contrôles
    ventes: '🛒', factures: '🧾', prixjour: '🏷️', caisse: '💰',
    jour: '🎯', quart: '⏱️', pompes: '⛽', cuves: '🛢️', histcompteurs: '🕘', qrcodes: '🔳',
    prod: '📦', stock: '🗃️', previsions: '📉', transferts: '🔁', bcommande: '📝',
    risque: '🚨', periodlock: '🔒', alert: '🔔', reconcile: '🔗',
    // Gestion commerciale
    cli: '👥', flotte: '💳', fidelite: '🎁', espaceclient: '🪪', four: '🏭', achats: '🚚', vendeurs: '🏆',
    // Ressources humaines
    emp: '👤', rhdash: '🖥️', rh: '🗂️', gestecarts: '⚖️', rhalerts: '📣', rhr: '📃', audrh: '🔍', rhme: '🙋',
    pointage: '📲', rhatt: '✅', rhleaves: '🏖️', rhot: '⏳', rhsched: '🗓️', rhteams: '👷',
    rhcontracts: '✍️', rhdocs: '📁', rhskills: '🧠', rhtrain: '🎓', rheval: '⭐', rhdisc: '🏅',
    rhctl: '🧐', rhperiods: '📅', rhrules: '🧮', declarations: '📤', act: '🟢',
    // Finance, rapports, comptabilité
    treso: '🏦', dettes: '💸', mmcomm: '📱', finevents: '📔',
    profit: '💹', fin: '📈', ctrlfin: '🕵️',
    rapports: '📑', exports: '⬇️', archive: '🗄️', imports: '⬆️', synthese: '🗒️', justificatifs: '🧷', compta: '📒',
    // Fiscalité
    fiscalhub: '🏛️', fiscal: '🆔', fiscalest: '🔢', fiscal2: '🧩', fiscal3: '⌛', fiscaldash: '📟',
    fiscaldl: '⏰', fiscalcheck: '📎', fiscalstorage: '💾', fiscalaudit: '📓', fiscalrulesview: '📏',
    fiscalscore: '💯', fiscalactivity: '🕐', fiscalyear: '📆',
    // Communication, administration, profil et aide
    msg: '💬', msgroles: '📢', param: '⚙️', teamroles: '🧑‍🤝‍🧑', roles: '🛂', packs: '🎟️',
    settings_hub: '🔧', dashcfg: '🧱', rhsettings: '🧰', licence: '🔐', alertcfg: '🛎️', notifrules: '📬',
    stations: '🏪', carte: '🗺️', admin: '🛡️', audit: '📋', auditx: '🔎',
    moi: '🧑', clients: '📇', subscription: '💠', onboard: '🚀', aide: '📘', besoin_aide: '🆘', apropos: 'ℹ️',
    caps: '🚧', offlineq: '📡', avenir: '🔭', alerthealth: '💓', accesskeys: '🗝️', homeadmin: '🏠', pfin: '🪙'
  });

  // Barre du bas (téléphone) : pictogrammes au trait, les mêmes pour le compte client et le superadmin.
  const BOTTOM = {
    pompiste: '<path d="m3 10 9-7 9 7"/><path d="M5 9v12h14V9M9 21v-7h6v7"/>',
    dash: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>',
    quart: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    ventes: '<circle cx="9" cy="20" r="1.3"/><circle cx="18" cy="20" r="1.3"/><path d="M2.5 3.5h3l2.7 11.6h10.6l2.2-8.1H6.4"/>',
    caisse: '<rect x="3" y="6" width="18" height="14" rx="2.5"/><path d="M16 6V4.5L5 6M21 11h-5a2 2 0 0 0 0 4h5"/>',
    emp: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>',
    admin: '<path d="M12 3 5 6v5c0 4.6 3 8.4 7 10 4-1.6 7-5.4 7-10V6l-7-3Z"/><path d="m9 12 2 2 4-4"/>',
    clients: '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    pfin: '<path d="M3 3v18h18"/><path d="m7 14 4-4 4 3 5-7"/>'
  };
  window.bottomIco = k => BOTTOM[k]
    ? `<svg class="bn-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${BOTTOM[k]}</svg>`
    : (NAV_ICONS[k] || '•');
})();
