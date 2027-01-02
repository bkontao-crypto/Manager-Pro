/* ext-parties.js — Pages « Fournisseurs » et « Clients » : en-tête + boutons, cartes de synthèse,
   recherche, tableau (nom + code, contact, adresse, montants), profil au clic.
   Remplace VM.four et VM.cli ; à charger après ext-detail-pages.js. */
(function () {
  'use strict';
  if (typeof VM === 'undefined' || typeof G === 'undefined') return;

  const num = v => Number(v) || 0;
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const code = (pre, id) => pre + String(id).padStart(4, '0');
  const short = (s, n) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const ini = n => (typeof initials === 'function' ? initials(n) : String(n || '?').slice(0, 2).toUpperCase());
  const money = v => (v == null ? '—' : f(v));
  const safe = fn => (typeof fn === 'function' ? fn : () => '');

  function avatar(ent, r) {
    return r.photo_path
      ? `<img class="pc-thumb" data-ent="${ent}" data-id="${Number(r.id)}" data-name="${esc(r.name)}" alt="">`
      : `<span class="pc-thumb">${esc(ini(r.name))}</span>`;
  }
  function kpi(icon, label, value, note, hot) {
    return `<div class="pt-kpi${hot ? ' pt-hot' : ''}"><div class="pt-kl"><span>${icon}</span>${esc(label)}</div><div class="pt-kv">${value}</div>${note ? `<div class="pt-kn">${esc(note)}</div>` : ''}</div>`;
  }
  function amount(v, kind) {          // kind : 'owed' (rouge si > 0) ; v < 0 = crédit (vert)
    if (v == null) return '<span class="pt-zero">—</span>';
    v = num(v);
    if (v > 0) return `<span class="pt-red">${f(v)}</span>`;
    if (v < 0) return `<span class="pt-green">Crédit ${f(-v)}</span>`;
    return '<span class="pt-zero">0</span>';
  }

  window.ptFilter = function (val) {
    const q = norm(val).trim(); let n = 0, tot = 0;
    document.querySelectorAll('#pt-wrap [data-s]').forEach(el => {
      const ok = !q || el.dataset.s.includes(q); el.style.display = ok ? '' : 'none';
      if (el.tagName === 'TR') { tot++; if (ok) n++; }
    });
    const c = document.getElementById('pt-count'), lab = c && c.dataset.label;
    if (c) c.textContent = n === tot ? `${tot} ${lab}` : `${n} sur ${tot} ${lab}`;
  };

  /* ---------- Affichage Liste / Mosaïque (clients, fournisseurs, employés) ---------- */
  /* Les listes s'ouvrent toujours en mosaïque ; « Liste » ne vaut que tant qu'on reste sur la page. */
  window.ptView = (k, v) => {
    const w = document.getElementById('pt-wrap'); if (w) w.className = 'pt-' + v;
    document.querySelectorAll('.pc-vt button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  };
  const toggle = k => { const b = (m, l) => `<button type="button" data-v="${m}" class="${m === 'grid' ? 'on' : ''}" onclick="ptView('${k}','${m}')">${l}</button>`;
    return `<div class="pc-vt" role="group" aria-label="Affichage">${b('list', '☰ Liste')}${b('grid', '▦ Mosaïque')}</div>`; };
  // c : { s: texte de recherche, open: action au clic, title, ent, r: {id,name,photo_path}, badge, sub, lines: [[libellé, html]], actions }
  function card(c) {
    const pic = c.r.photo_path
      ? `<img class="pc-pic" data-ent="${c.ent}" data-id="${Number(c.r.id)}" data-name="${esc(c.r.name)}" alt="">`
      : `<span class="pc-pic">${esc(ini(c.r.name))}</span>`;
    return `<div class="pc-card" role="button" tabindex="0" data-s="${esc(c.s)}" onclick="${c.open}" onkeydown="if(event.key==='Enter'&&event.target===this){${c.open}}" title="${esc(c.title)}">
      <div class="pc-media pc-t${Number(c.r.id) % 6}">${pic}${c.badge || ''}</div>
      <div class="pc-info"><div class="pc-name">${esc(c.r.name)}</div><div class="pc-sub">${c.sub}</div>
        ${c.lines.map(l => `<div class="pc-line"><span class="pc-lab">${l[0]}</span><span class="pc-val">${l[1]}</span></div>`).join('')}</div>
      ${c.actions ? `<div class="pc-cact" onclick="event.stopPropagation()">${c.actions}</div>` : ''}</div>`;
  }

  function buttons(c) {
    const b = [];
    if (c.canAdd && !c.inactive) b.push(`<button onclick="${c.addFn}()">${c.addIcon} ${c.addLabel}</button>`);
    if (c.extraBtn) b.push(c.extraBtn);
    if (c.canImport && !c.inactive)
      b.push(`<button class="b2" onclick="typeof impStart==='function'?impStart('${c.kind}'):go('imports')">⬆ Importer</button><button class="b2" onclick="typeof impDownload==='function'&&impDownload('${c.kind}')" title="Télécharger le modèle Excel à remplir">Modèle</button>`);
    if (c.canExport)
      b.push(`<button class="b2" onclick="exportList('${c.kind}','pdf')">📄 Exporter PDF</button><button class="b2" onclick="exportList('${c.kind}','xlsx')">📊 Exporter Excel</button>`);
    b.push(safe(typeof archToggleBtn === 'function' && archToggleBtn)(c.kind));
    return b.join('');
  }

  // En-tête des listes Clients et Fournisseurs : bandeau aux couleurs du système, actions secondaires repliées dans « Options »
  function partyHead(c) {
    const st = c.stats, arch = safe(typeof archToggleBtn === 'function' && archToggleBtn)(c.kind);
    let more = '';
    if (c.canImport && !c.inactive)
      more += `<button class="b2" onclick="typeof impStart==='function'?impStart('${c.kind}'):go('imports')">⬆ Importer</button><button class="b2" onclick="typeof impDownload==='function'&&impDownload('${c.kind}')" title="Télécharger le modèle Excel à remplir">Modèle</button>`;
    if (c.canExport) more += `<button class="b2" onclick="exportList('${c.kind}','pdf')">📄 Exporter PDF</button><button class="b2" onclick="exportList('${c.kind}','xlsx')">📊 Exporter Excel</button>`;
    if (!c.inactive) more += arch;
    return `<header class="cl-head"><div class="cl-top"><div><h2>${esc(c.title)}</h2><div id="pt-count" data-label="${esc(c.countLabel)}">${c.rows.length} ${esc(c.countLabel)}</div></div>
        <div class="cl-btns">${c.canAdd && !c.inactive ? `<button type="button" class="cl-add" onclick="${c.addFn}()">${c.addIcon} ${c.addLabel}</button>` : ''}${c.extraBtn || ''}${c.inactive ? arch : ''}</div></div>
      ${st.showBal ? `<div class="cl-due"><small>${esc(st.label)}</small><b>${f(st.owed)}</b></div>` : ''}
      <div class="cl-stats">${st.chips.map(x => `<span><b>${x[0]}</b> ${esc(x[1])}</span>`).join('')}</div>
      ${more ? `<details class="cl-more"><summary>⚙ Options</summary><div>${more}</div></details>` : ''}</header>`;
  }

  function page(c) {
    const wide = c.rows.length === 0 ? `<p class="pc-empty">${esc(c.emptyText)}</p>` :
      `<div id="pt-wrap" class="pt-grid"><div class="pc-grid">${c.cards.join('')}</div><div class="pc-tw"><table class="pc-tbl"><thead><tr>${c.heads.map(h => `<th class="${h.cls || ''}">${h.t}</th>`).join('')}</tr></thead><tbody id="pt-body">${c.rows.join('')}</tbody></table></div></div>`;
    const head = c.stats ? partyHead(c) : `<div class="pc-head pl-head"><div><h2 class="pc-title">${esc(c.title)}</h2><div class="pc-subtitle" id="pt-count" data-label="${esc(c.countLabel)}">${c.rows.length} ${esc(c.countLabel)}</div></div><div class="pc-actions">${buttons(c)}</div></div>`;
    return `${head}
      ${typeof archBanner === 'function' ? archBanner(c.kind, c.rows.length) : ''}
      ${c.note || ''}${c.kpis.length ? `<div class="pt-kpis">${c.kpis.join('')}</div>` : ''}
      <div class="pc-filters"><input class="pc-q q" id="${{ customers: 'cli-q', suppliers: 'four-q', employees: 'emp-q' }[c.kind]}" type="search" placeholder="${esc(c.placeholder)}" oninput="ptFilter(this.value)">${toggle(c.kind)}</div>
      ${wide}${c.after || ''}`;
  }

  /* ===================== FOURNISSEURS ===================== */
  VM.four = async function () {
    const hasArch = typeof archQuery === 'function';
    const inactive = !!(hasArch && typeof ARCH !== 'undefined' && ARCH.suppliers);
    const [sp, pu] = await Promise.all([G('/suppliers' + (hasArch ? archQuery('suppliers') : '')), G('/purchases').catch(() => [])]);
    const showDebt = can('debt.view');
    const now = new Date(), ym = now.getFullYear() * 12 + now.getMonth();
    const valid = pu.filter(p => p.status !== 'annule');
    const buys = {}; valid.forEach(p => { buys[p.supplier_id] = (buys[p.supplier_id] || 0) + num(p.total); });
    const monthBuys = valid.filter(p => { const d = new Date(p.ordered_at); return d.getFullYear() * 12 + d.getMonth() === ym; }).reduce((a, p) => a + num(p.total), 0);
    const open = pu.filter(p => p.status === 'commande' || p.status === 'partiel').length;
    const debt = sp.reduce((a, s) => a + Math.max(0, num(s.balance_due)), 0);

    const rows = sp.map(s => `<tr class="pc-row" data-s="${esc(norm([s.name, s.company, s.contact, s.phone, s.email, s.address, code('FOU-', s.id)].join(' ')))}" onclick="showSup(${Number(s.id)})" title="Ouvrir la fiche du fournisseur">
      <td><div class="pc-prod">${avatar('suppliers', s)}<div><b>${esc(s.name)}</b><small>${code('FOU-', s.id)}${s.contact ? ' · ' + esc(s.contact) : ''}</small></div></div></td>
      <td><div>${esc(s.phone || '—')}</div><small class="pt-sub">${esc(s.email || '')}</small></td>
      <td class="pc-hide-sm">${esc(short(s.address, 30) || '—')}</td>
      <td class="pc-num pc-hide-sm">${f(buys[s.id] || 0)}</td>
      ${showDebt ? `<td class="pc-num">${amount(s.balance_due)}</td>` : ''}
      <td class="pc-act" onclick="event.stopPropagation()">${safe(typeof archRowBtn === 'function' && archRowBtn)('suppliers', s.id, inactive, s.name)}</td></tr>`);

    const cards = sp.map(s => card({
      s: norm([s.name, s.company, s.contact, s.phone, s.email, s.address, code('FOU-', s.id)].join(' ')), open: `showSup(${Number(s.id)})`, title: 'Ouvrir la fiche du fournisseur', ent: 'suppliers', r: s,
      sub: esc(code('FOU-', s.id) + (s.contact ? ' · ' + s.contact : '')),
      lines: [['Téléphone', esc(s.phone || '—')], ['Achats', f(buys[s.id] || 0)]].concat(showDebt ? [['Dette', amount(s.balance_due)]] : []),
      actions: safe(typeof archRowBtn === 'function' && archRowBtn)('suppliers', s.id, inactive, s.name)
    }));

    const orders = pu.length ? '<h3 style="margin-top:22px">Commandes d’achat</h3>' + T(['Commande', 'Fournisseur', 'Statut', 'Total commandé', 'Facture', 'Payé'], pu.map(p => [
      esc(p.order_no), esc(p.supplier), `<span class="tag">${esc(p.status)}</span>`, f(p.total), esc(p.invoice_no || ''), f(p.paid)
    ]), i => `showPO(${pu[i].id})`) : '';

    return page({
      kind: 'suppliers', title: 'Fournisseurs', countLabel: 'fournisseur(s)', inactive, rows, cards,
      placeholder: 'Nom, code, contact…', emptyText: inactive ? 'Aucun fournisseur inactif.' : 'Aucun fournisseur.',
      canAdd: can('supplier.edit'), addFn: 'addSup', addIcon: '＋', addLabel: 'Nouveau fournisseur',
      extraBtn: can('purchase.manage') && !inactive ? '<button class="b2" onclick="addPO()">🛒 Nouvelle commande</button>' : '',
      canImport: can('supplier.edit'), canExport: can('export.suppliers'),
      heads: [{ t: 'Fournisseur' }, { t: 'Contact' }, { t: 'Adresse', cls: 'pc-hide-sm' }, { t: 'Achats', cls: 'pc-num pc-hide-sm' }].concat(showDebt ? [{ t: 'Dette', cls: 'pc-num' }] : [], [{ t: '' }]),
      kpis: [],
      stats: { showBal: showDebt, owed: debt, label: 'Dettes fournisseurs à régler', chips: [[open, 'commande(s) en cours'], [f(monthBuys), 'd’achats ce mois']] },
      after: orders
    });
  };

  /* ===================== CLIENTS ===================== */
  VM.cli = async function () {
    const hasArch = typeof archQuery === 'function';
    const inactive = !!(hasArch && typeof ARCH !== 'undefined' && ARCH.customers);
    const ls = await G('/customers' + (hasArch ? archQuery('customers') : '')).catch(() => []);
    const showBal = can('receivable.view');
    const owed = ls.reduce((a, c) => a + Math.max(0, num(c.balance)), 0);
    const debtors = ls.filter(c => num(c.balance) > 0).length;
    const blocked = ls.filter(c => c.credit_blocked).length;

    const rows = ls.map(c => `<tr class="pc-row" data-s="${esc(norm([c.name, c.company, c.kind, c.phone, c.email, c.address, c.code].join(' ')))}" onclick="showCli(${Number(c.id)})" title="Ouvrir la fiche du client">
      <td><div class="pc-prod">${avatar('customers', c)}<div><b>${esc(c.name)}</b><small>${esc(c.code || '')} · ${esc(c.company || c.kind || '')}${c.credit_blocked ? ' · <span class="pt-red">crédit bloqué</span>' : ''}</small></div></div></td>
      <td><div>${esc(c.phone || '—')}</div><small class="pt-sub">${esc(c.email || '')}</small></td>
      <td class="pc-hide-sm">${esc(short(c.address, 30) || '—')}</td>
      <td class="pc-num pc-hide-sm">${f(c.credit_limit || 0)}</td>
      ${showBal ? `<td class="pc-num">${amount(c.balance)}</td>` : ''}
      <td class="pc-act" onclick="event.stopPropagation()">${(showBal && num(c.balance) > 0 && can('cash.manage|sale.create') ? `<button class="b2" onclick="payCli(${Number(c.id)},${num(c.balance)})">Encaisser</button> ` : '')}${safe(typeof archRowBtn === 'function' && archRowBtn)('customers', c.id, inactive, c.name)}</td></tr>`);

    const cards = ls.map(c => card({
      s: norm([c.name, c.company, c.kind, c.phone, c.email, c.address, c.code].join(' ')), open: `showCli(${Number(c.id)})`, title: 'Ouvrir la fiche du client', ent: 'customers', r: c,
      badge: c.credit_blocked ? '<span class="pc-flag pc-out">Crédit bloqué</span>' : '',
      sub: esc([c.code, c.company || c.kind].filter(Boolean).join(' · ')),
      lines: [['Téléphone', esc(c.phone || '—')], ['Limite', f(c.credit_limit || 0)]].concat(showBal ? [['Solde', amount(c.balance)]] : []),
      actions: (showBal && num(c.balance) > 0 && can('cash.manage|sale.create') ? `<button class="b2" onclick="payCli(${Number(c.id)},${num(c.balance)})">Encaisser</button> ` : '') + safe(typeof archRowBtn === 'function' && archRowBtn)('customers', c.id, inactive, c.name)
    }));

    return page({
      kind: 'customers', title: 'Clients', countLabel: 'client(s)', inactive, rows, cards,
      placeholder: 'Nom, code, téléphone…', emptyText: inactive ? 'Aucun client inactif.' : 'Aucun client.',
      canAdd: can('customer.edit'), addFn: 'addCli', addIcon: '＋', addLabel: 'Nouveau client',
      canImport: can('customer.edit'), canExport: can('export.customers'),
      heads: [{ t: 'Client' }, { t: 'Contact' }, { t: 'Adresse', cls: 'pc-hide-sm' }, { t: 'Limite', cls: 'pc-num pc-hide-sm' }].concat(showBal ? [{ t: 'Solde', cls: 'pc-num' }] : [], [{ t: '' }]),
      kpis: [],
      stats: { showBal, owed, label: 'Créances clients à encaisser', chips: (showBal ? [[debtors, 'client(s) débiteur(s)']] : []).concat([[blocked, 'crédit(s) bloqué(s)']]) }
    });
  };

  /* ===================== EMPLOYÉS ===================== */
  VM.emp = async function () {
    const hasArch = typeof archQuery === 'function';
    const inactive = !!(hasArch && typeof ARCH !== 'undefined' && ARCH.employees);
    const ls = await G('/employees' + (hasArch ? archQuery('employees') : ''));
    const hr = can('hr.manage') || can('hr.payroll');
    const full = e => `${e.first_name || ''} ${e.last_name || ''}`.trim();
    const access = e => !e.user_id ? '<span class="tag x">Sans compte</span>' : e.user_active === false ? '<span class="tag x">Accès suspendu</span>' : '<span class="tag ok">Compte actif</span>';
    const status = e => `<span class="tag ${e.status === 'actif' ? '' : 'x'}">${esc(e.status)}</span>`;
    const open = e => `ETAB='id';EGROUP='identite';go('empf',${Number(e.id)})`;
    const key = e => norm([e.matricule, full(e), e.position, e.status, e.user_login].join(' '));
    const arch = e => safe(typeof archRowBtn === 'function' && archRowBtn)('employees', e.id, inactive, full(e));

    const rows = ls.map(e => `<tr class="pc-row" data-s="${esc(key(e))}" onclick="${open(e)}" title="Ouvrir la fiche de l’employé">
      <td><div class="pc-prod">${av('employees', e.id, e.photo_path, full(e))}<div><b>${esc(full(e))}</b><small>${esc(e.matricule || '')}</small></div></div></td>
      <td>${esc(e.position || '—')}</td>
      <td class="pc-hide-sm">${status(e)}</td>
      <td>${access(e)}${e.user_login ? `<small class="pt-sub">${esc(e.user_login)}</small>` : ''}</td>
      ${hr ? `<td class="pc-num pc-hide-sm">${f(e.base_salary)}</td>` : ''}
      <td class="pc-act" onclick="event.stopPropagation()">${arch(e)}</td></tr>`);
    const cards = ls.map(e => card({
      s: key(e), open: open(e), title: 'Ouvrir la fiche de l’employé', ent: 'employees', r: { id: e.id, name: full(e), photo_path: e.photo_path },
      sub: esc([e.matricule, e.position].filter(Boolean).join(' · ')),
      lines: [['Statut', status(e)], ['Accès', access(e)]].concat(hr ? [['Salaire', f(e.base_salary)]] : []),
      actions: arch(e)
    }));

    const extra = (can('user.manage') && !inactive ? '<button class="b2" onclick="typeof addU===\'function\'&&addU()">Octroyer un accès compte</button>' : '')
      + (can('settings.edit') || can('hr.view') || can('hr.manage') ? '<button class="b2" onclick="empPdf()">📄 Exporter PDF</button>' : '');
    return page({
      kind: 'employees', title: 'Employés', countLabel: 'employé(s)', inactive, rows, cards,
      placeholder: 'Nom, identifiant, fonction…', emptyText: inactive ? 'Aucun employé inactif.' : 'Aucun employé.',
      canAdd: can('settings.edit'), addFn: 'addEmp', addIcon: '＋', addLabel: 'Ajouter un employé', extraBtn: extra,
      note: '<p class="pt-note">1) Créez l’employé · 2) Octroyez un accès compte si besoin. Seul le statut <b>inactif</b> suspend tout.</p>',
      heads: [{ t: 'Employé' }, { t: 'Fonction' }, { t: 'Statut RH', cls: 'pc-hide-sm' }, { t: 'Accès compte' }].concat(hr ? [{ t: 'Salaire de base', cls: 'pc-num pc-hide-sm' }] : [], [{ t: '' }]),
      kpis: []
    });
  };
})();
