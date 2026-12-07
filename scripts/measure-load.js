'use strict';
// Mesure du chargement réel de l'interface dans Chromium (phase 1).
// Réseau 4G simulé (4 Mbit/s, 150 ms de latence) et CPU ralenti ×4, comme
// docs/MESURE_PERFORMANCE_2026-11-21.md, pour que les chiffres soient comparables.
//
// Usage : node scripts/measure-load.js [--ref main] [--runs 3]
//   --ref <git-ref> : mesure la version de index.html à cette révision (fichiers lus dans git)
//   sans --ref      : mesure l'arbre de travail courant
const fs = require('fs');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const { execSync, spawn } = require('child_process');
const WebSocket = require('ws');

const root = path.join(__dirname, '..');
const pub = path.join(root, 'public');
const CHROME = '/root/.cache/ms-playwright/chromium_headless_shell-1181/chrome-linux/headless_shell';

const arg = (name, def) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : def; };
const ref = arg('--ref', null);
const runs = parseInt(arg('--runs', '3'), 10);

// ---- fichiers servis : arbre de travail, ou contenu figé d'une révision git ----
function readFile(urlPath) {
  const rel = urlPath.split('?')[0].replace(/^\//, '') || 'index.html';
  if (ref) {
    try { return execSync('git show ' + ref + ':public/' + rel, { cwd: root, maxBuffer: 1 << 26 }); } catch (_) { return null; }
  }
  const f = path.join(pub, rel);
  return fs.existsSync(f) ? fs.readFileSync(f) : null;
}

const MIME = { '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };

const server = http.createServer((req, res) => {
  const p = req.url.split('?')[0];
  const body = readFile(p === '/' ? '/index.html' : p);
  if (!body) { res.statusCode = 404; return res.end('not found'); }
  const ext = path.extname(p === '/' ? 'index.html' : p).toLowerCase();
  const gz = /\.(js|css|html|json|svg)$/.test(ext) && /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''));
  res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
  if (gz) { res.setHeader('Content-Encoding', 'gzip'); res.end(zlib.gzipSync(body, { level: 9 })); }
  else res.end(body);
});

// ---- pilotage minimal de Chromium par CDP ----
function browserWs(port) {
  return new Promise((ok, ko) => {
    http.get({ host: '127.0.0.1', port, path: '/json/version' }, res => {
      let b = ''; res.on('data', d => b += d);
      res.on('end', () => { try { ok(JSON.parse(b).webSocketDebuggerUrl); } catch (e) { ko(e); } });
    }).on('error', ko);
  });
}

function cdp(port) {
  return new Promise(async (ok, ko) => {
    const url = await browserWs(port);
    const ws = new WebSocket(url);
    let id = 0; const pending = new Map(); const listeners = [];
    ws.on('open', () => ok({
      send(method, params, sessionId) {
        return new Promise((res, rej) => {
          const i = ++id; pending.set(i, { res, rej });
          ws.send(JSON.stringify({ id: i, method, params: params || {}, sessionId }));
        });
      },
      on(fn) { listeners.push(fn); },
      close() { ws.close(); }
    }));
    ws.on('error', ko);
    ws.on('message', raw => {
      const m = JSON.parse(raw);
      if (m.id && pending.has(m.id)) {
        const { res, rej } = pending.get(m.id); pending.delete(m.id);
        m.error ? rej(new Error(m.error.message)) : res(m.result);
      } else if (m.method) listeners.forEach(f => f(m));
    });
  });
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const chrome = spawn(CHROME, ['--headless', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9333', '--user-data-dir=/tmp/cdp-' + Date.now(), 'about:blank'], { stdio: 'ignore' });
  await sleep(1200);
  const c = await cdp(9333);
  const { targetId } = await c.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await c.send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => c.send(m, p, sessionId);

  await S('Page.enable'); await S('Network.enable'); await S('Runtime.enable');
  await S('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await S('Emulation.setCPUThrottlingRate', { rate: 4 });
  await S('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 4 * 1024 * 1024 / 8, uploadThroughput: 1024 * 1024 / 8 });

  const results = [];
  for (let i = 0; i < runs; i++) {
    let requests = 0, bytes = 0;
    const off = m => {
      if (m.method === 'Network.requestWillBeSent') requests++;
      if (m.method === 'Network.loadingFinished') bytes += m.params.encodedDataLength || 0;
    };
    c.on(off);
    await S('Page.navigate', { url: 'http://127.0.0.1:' + port + '/index.html' });
    // attente du chargement complet (loadEventFired) puis stabilisation
    await new Promise(res => {
      const t = setTimeout(res, 20000);
      const h = m => { if (m.method === 'Page.loadEventFired') { clearTimeout(t); res(); } };
      c.on(h);
    });
    const t = await S('Runtime.evaluate', { expression: 'JSON.stringify({t: performance.timing.loadEventEnd - performance.timing.navigationStart, cls: (window.__cls||0)})', returnByValue: true });
    results.push({ requests, kb: Math.round(bytes / 1024), load_ms: JSON.parse(t.result.value).t });
    await sleep(300);
  }
  console.log(JSON.stringify({
    ref: ref || 'worktree',
    runs: results.length,
    requests: Math.round(results.reduce((a, r) => a + r.requests, 0) / results.length),
    kb: Math.round(results.reduce((a, r) => a + r.kb, 0) / results.length),
    load_ms: Math.round(results.reduce((a, r) => a + r.load_ms, 0) / results.length)
  }));
  chrome.kill(); server.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
