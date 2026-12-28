/* Une icône dédiée par sous-onglet du menu (toutes différentes).
   Chargé après les autres modules : cette liste fait foi. Une nouvelle vue s'ajoute ici.
   Le menu du superadmin garde ses pictogrammes dessinés (voir ext-shell.js). */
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
})();
