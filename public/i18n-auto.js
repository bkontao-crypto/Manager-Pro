/* i18n-auto.js — traduit à l'affichage les textes écrits en français dans les écrans.
 *
 * i18n.js ne couvre que les libellés passés par t()/tf(). Ce module complète : quand la
 * langue est l'anglais, il charge i18n-en.json (français -> anglais) et traduit le DOM,
 * les infobulles, les champs d'aide et les boîtes alert/confirm/prompt.
 *
 * Il ne change QUE l'affichage : ni les valeurs des champs, ni les données envoyées.
 * Pour exclure une zone (nom saisi par un utilisateur, etc.) : attribut data-no-tr.
 */
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt', 'data-label'];
const SKIP = 'script,style,textarea,code,[contenteditable]:not([contenteditable="false"]),[data-no-tr]';

const norm = s => s.replace(/\u2019/g, "'").replace(/\s+/g, ' ').trim();

export function createTranslator(dict) {
  const exact = new Map();
  const patterns = [];
  const cache = new Map();
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const [fr, en] of Object.entries(dict)) {
    if (!/\{\d+\}/.test(fr)) { exact.set(fr, en); continue; }
    const parts = fr.split(/\{\d+\}/);
    // Un motif presque vide (« {0} à {1} ») risquerait de traduire des données saisies.
    if (parts.join('').replace(/[^A-Za-zÀ-ÿ]/g, '').length < 4) continue;
    const order = [...fr.matchAll(/\{(\d+)\}/g)].map(m => m[1]);
    patterns.push({
      re: new RegExp('^' + parts.map(esc).join('(.*?)') + '$'),
      anchor: parts.reduce((a, b) => (b.length > a.length ? b : a)),
      weight: parts.join('').length, order, en
    });
  }
  patterns.sort((a, b) => b.weight - a.weight);

  function core(s, depth) {
    if (exact.has(s)) return exact.get(s);
    for (const p of patterns) {
      if (!s.includes(p.anchor)) continue;
      const m = p.re.exec(s);
      if (!m) continue;
      const values = {};
      p.order.forEach((id, i) => { values[id] = depth < 2 ? (piece(m[i + 1], depth + 1)) : m[i + 1]; });
      return p.en.replace(/\{(\d+)\}/g, (all, id) => (id in values ? values[id] : all));
    }
    // Icône devant ou ponctuation derrière : on traduit le milieu.
    const w = /^([^A-Za-zÀ-ÿ0-9(«"]*)(.*?)(\s*[:*…!?.]*)$/.exec(s);
    if (w && w[2] && (w[1] || w[3]) && exact.has(w[2])) return w[1] + exact.get(w[2]) + w[3].replace(/^\s+:/, ':');
    // Libellés assemblés : « A · B », « A — B ».
    const bits = s.split(/( · | — )/);
    if (depth < 2 && bits.length > 1) return bits.map((b, i) => (i % 2 ? b : piece(b, depth + 1))).join('');
    return s;
  }
  function piece(raw, depth) {
    const s = norm(raw);
    if (!s || !/[A-Za-zÀ-ÿ]/.test(s)) return raw;
    let out = cache.get(s);
    if (out === undefined) {
      out = core(s, depth);
      if (cache.size > 5000) cache.clear();
      cache.set(s, out);
    }
    if (out === s) return raw;
    return /^\s*/.exec(raw)[0] + out + /\s*$/.exec(raw)[0];
  }
  return text => (text.includes('\n') && !exact.has(norm(text))
    ? text.split('\n').map(line => piece(line, 0)).join('\n')
    : piece(text, 0));
}

/** Traduit un document et suit ses changements. restore() remet le français. */
export function translateDocument(doc, translate) {
  const done = new Map(); // nœud -> { clé : [original, traduit] }
  const skipped = el => !el || !!el.closest(SKIP);

  function apply(node, key, read, write) {
    const current = read();
    if (!current) return;
    let entry = done.get(node);
    if (entry && entry[key] && entry[key][1] === current) return; // déjà traduit
    const next = translate(current);
    if (next === current) return;
    if (!entry) done.set(node, entry = {});
    entry[key] = [current, next, write];
    write(next);
  }
  function text(node) {
    const el = node.parentElement;
    if (skipped(el)) return;
    // Sans attribut value, le texte d'une option EST la valeur enregistrée : on la fige.
    if (el.tagName === 'OPTION' && !el.hasAttribute('value')) el.setAttribute('value', el.value);
    apply(node, 'text', () => node.nodeValue, v => { node.nodeValue = v; });
  }
  function attributes(el) {
    if (el.closest('[data-no-tr]')) return;
    const names = el.tagName === 'INPUT' && /^(button|submit|reset)$/i.test(el.type) ? [...ATTRS, 'value'] : ATTRS;
    for (const a of names) {
      if (el.hasAttribute(a)) apply(el, a, () => el.getAttribute(a), v => el.setAttribute(a, v));
    }
  }
  function walk(root) {
    if (root.nodeType === 3) return text(root);
    if (root.nodeType !== 1) return;
    attributes(root);
    const it = doc.createTreeWalker(root, 5 /* éléments et textes */);
    for (let n = it.nextNode(); n; n = it.nextNode()) (n.nodeType === 3 ? text(n) : attributes(n));
  }

  const view = doc.defaultView;
  const observer = new view.MutationObserver(list => {
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach(walk);
      else if (m.type === 'characterData') text(m.target);
      else attributes(m.target);
    }
  });
  walk(doc.documentElement);
  observer.observe(doc.documentElement, {
    subtree: true, childList: true, characterData: true,
    attributes: true, attributeFilter: [...ATTRS, 'value']
  });
  // Les écrans redessinés laissent des nœuds détachés : on les oublie régulièrement.
  const sweep = view.setInterval(() => { done.forEach((_, n) => { if (!n.isConnected) done.delete(n); }); }, 30000);

  return {
    restore() {
      observer.disconnect();
      view.clearInterval(sweep);
      done.forEach((entry, node) => {
        for (const [key, [original, translated, write]] of Object.entries(entry)) {
          const now = key === 'text' ? node.nodeValue : node.getAttribute(key);
          if (now === translated) write(original);
        }
      });
      done.clear();
    }
  };
}

/* ---------- Branchement dans le navigateur ---------- */
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  let translate = null, active = null, loading = null;

  const wanted = () => {
    try {
      const saved = localStorage.getItem('smp-lang');
      if (saved) return saved === 'en';
    } catch (_) {}
    return (navigator.language || '').toLowerCase().startsWith('en');
  };
  const load = () => loading || (loading = fetch('/i18n-en.json')
    .then(r => { if (!r.ok) throw new Error('i18n-en.json ' + r.status); return r.json(); })
    .then(d => { translate = createTranslator(d); })
    .catch(() => { loading = null; })); // hors ligne : l'écran reste en français

  async function refresh() {
    if (wanted()) {
      await load();
      if (translate && !active && wanted()) active = translateDocument(document, translate);
    } else if (active) {
      active.restore();
      active = null;
    }
  }

  for (const name of ['alert', 'confirm', 'prompt']) {
    const native = window[name];
    if (typeof native !== 'function') continue;
    window[name] = (message, ...rest) => native.call(window,
      active && typeof message === 'string' ? translate(message) : message, ...rest);
  }
  // Fenêtres d'impression remplies avec document.write().
  const open = window.open;
  window.open = function (url, ...rest) {
    const w = open.call(window, url, ...rest);
    if (w && active && (!url || url === 'about:blank')) {
      const close = w.document.close;
      w.document.close = function () {
        close.call(w.document);
        translateDocument(w.document, translate); // traduit la page écrite
      };
    }
    return w;
  };

  window.addEventListener('langchange', refresh);
  refresh();
}
