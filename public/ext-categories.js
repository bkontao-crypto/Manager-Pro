/* Catégories de produits : ajout direct, recherche, renommage sur place, nombre de produits. */
(function () {
  'use strict';
  const CSS = `
.cat p.cat-note{margin:0 0 12px;font-size:12.5px;color:var(--m,#64748b)}
.cat-add,.cat-row,.cat-edit{display:flex;align-items:center;gap:10px}
.cat-add{flex-wrap:wrap;padding:12px;border:1px solid rgba(37,99,235,.18);border-radius:14px;background:rgba(37,99,235,.05);margin-bottom:10px}
.cat input[type=text],.cat input[type=search]{flex:1;min-width:0;width:auto;margin:0}
.cat-add input[type=text]{flex:1 1 180px}
.cat-add label{display:flex;flex-direction:row!important;align-items:center;gap:6px;margin:0;font-size:13px;white-space:nowrap}
.cat-add label input{width:auto;margin:0}
.cat-search{display:flex;margin-bottom:6px}
.cat-list{max-height:34vh;overflow:auto}
.cat-row{padding:10px 2px;border-bottom:1px solid rgba(100,116,139,.18)}
.cat-ico{flex:none;width:36px;height:36px;border-radius:11px;display:flex;align-items:center;justify-content:center;font-weight:800;background:rgba(37,99,235,.12);color:#2563EB}
.cat-txt{flex:1;min-width:0}
.cat-txt b{display:block;overflow-wrap:anywhere}
.cat-txt small{color:var(--m,#64748b)}
.cat-tag{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:99px;font-size:11px;background:rgba(100,116,139,.14)}
.cat-edit{flex:1;min-width:0;flex-wrap:wrap}
.cat button.cat-btn{flex:none;width:38px;height:38px;min-width:38px;padding:0;display:inline-flex;align-items:center;justify-content:center}
.cat button.cat-btn[aria-disabled=true]{opacity:.35}
.cat-space{flex:none;width:38px}
.cat-empty{padding:18px;text-align:center;color:var(--m,#64748b)}
.cat-msg{min-height:18px;margin:6px 0 0;font-size:13px;color:#dc2626}`;
  const plural = n => n ? n + ' produit' + (n > 1 ? 's' : '') : 'Aucun produit';
  const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

  window.manageProductCategories = async function () {
    let rows, editing = null, removing = null;
    try { rows = await loadProductCategories(); } catch (e) { return toast(errMsg(e), 'error'); }
    if (!document.getElementById('cat-style')) {
      const st = document.createElement('style'); st.id = 'cat-style'; st.textContent = CSS; document.head.appendChild(st);
    }
    modal(`<h3>Catégories de produits</h3><div class="cat">
      <p class="cat-note">Partagées par les stations de cette base. Les nombres concernent la station affichée.</p>
      <form class="cat-add"><input type="text" id="cat-new" maxlength="60" placeholder="Nouvelle catégorie…" aria-label="Nom de la nouvelle catégorie">
        <label><input type="checkbox" id="cat-meter"> Avec compteurs</label><button type="submit">＋ Ajouter</button></form>
      <div class="cat-search"><input type="search" id="cat-q" placeholder="Rechercher…" aria-label="Rechercher une catégorie"></div>
      <div class="cat-list" id="cat-list"></div><div class="cat-msg" id="cat-msg" role="status"></div></div>
      <div class="r"><button class="b2" type="button" onclick="closeM()">Fermer</button></div>`);
    const root = document.querySelector('#m .cat'), $c = s => root.querySelector(s);
    const list = $c('#cat-list'), msg = t => { $c('#cat-msg').textContent = t || ''; };
    const taken = (label, id) => rows.some(c => c.id !== id && norm(c.label) === norm(label));

    function rowHtml(c) {
      const system = c.code === 'CARBURANT', n = c.product_count || 0;
      if (editing === c.id) return `<form class="cat-row" data-id="${c.id}"><div class="cat-edit"><input type="text" maxlength="60" value="${esc(c.label)}" aria-label="Nom de la catégorie"></div>
        <button type="submit" class="cat-btn" title="Enregistrer" aria-label="Enregistrer">✓</button><button type="button" class="b2 cat-btn" data-act="cancel" title="Annuler" aria-label="Annuler">✕</button></form>`;
      if (removing === c.id) return `<div class="cat-row" data-id="${c.id}"><div class="cat-txt"><b>Supprimer « ${esc(c.label)} » ?</b></div>
        <button type="button" class="bd" data-act="confirm">Supprimer</button><button type="button" class="b2" data-act="cancel">Non</button></div>`;
      return `<div class="cat-row" data-id="${c.id}"><span class="cat-ico" aria-hidden="true">${esc(c.label.charAt(0).toUpperCase())}</span>
        <div class="cat-txt"><b>${esc(c.label)}</b><small>${plural(n)}</small>${c.has_meter ? '<span class="cat-tag">Compteurs</span>' : ''}${system ? '<span class="cat-tag">Système</span>' : ''}</div>
        <button type="button" class="b2 cat-btn" data-act="edit" title="Renommer" aria-label="Renommer ${esc(c.label)}">✏️</button>
        ${system ? '<span class="cat-space"></span>' : `<button type="button" class="b2 cat-btn" data-act="remove" aria-disabled="${n > 0}" title="${n ? 'Utilisée par ' + plural(n) : 'Supprimer'}" aria-label="Supprimer ${esc(c.label)}">🗑️</button>`}</div>`;
    }
    function paint() {
      const q = norm($c('#cat-q').value), shown = rows.filter(c => norm(c.label).includes(q));
      list.innerHTML = shown.map(rowHtml).join('') || '<div class="cat-empty">Aucune catégorie trouvée.</div>';
      const input = list.querySelector('.cat-edit input'); if (input) { input.focus(); input.select(); }
    }
    // Une seule requête à la fois (évite les doublons sur double clic).
    let busy = false;
    async function run(fn, done) {
      if (busy) return; busy = true; msg('');
      try { await fn(); rows = await loadProductCategories(); editing = removing = null; paint(); if (done) toast(done, 'success'); }
      catch (e) { msg(errMsg(e)); }
      finally { busy = false; }
    }

    $c('#cat-q').addEventListener('input', paint);
    $c('.cat-add').addEventListener('submit', ev => {
      ev.preventDefault();
      const label = $c('#cat-new').value.trim();
      if (!label) return msg('Saisissez un nom.');
      if (taken(label)) return msg('Cette catégorie existe déjà.');
      run(async () => {
        await api('POST', '/categories', { label, has_meter: $c('#cat-meter').checked });
        $c('#cat-new').value = ''; $c('#cat-meter').checked = false; $c('#cat-q').value = '';
      }, 'Catégorie ajoutée');
    });
    list.addEventListener('submit', ev => {
      ev.preventDefault();
      const id = +ev.target.dataset.id, label = ev.target.querySelector('input').value.trim();
      if (!label) return msg('Saisissez un nom.');
      if (taken(label, id)) return msg('Cette catégorie existe déjà.');
      run(() => api('PATCH', '/categories/' + id, { label }), 'Catégorie renommée');
    });
    list.addEventListener('click', ev => {
      const b = ev.target.closest('[data-act]'); if (!b) return;
      const id = +b.closest('[data-id]').dataset.id, act = b.dataset.act;
      msg('');
      if (act === 'confirm') return run(() => api('DELETE', '/categories/' + id), 'Catégorie supprimée');
      if (act === 'remove' && b.getAttribute('aria-disabled') === 'true') return msg('Impossible : des produits utilisent cette catégorie. Changez d’abord leur catégorie.');
      editing = act === 'edit' ? id : null; removing = act === 'remove' ? id : null;
      paint();
    });
    paint();
  };
})();
