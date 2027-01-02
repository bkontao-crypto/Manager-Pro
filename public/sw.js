/* Manager PRO — Service Worker léger
 * - Précache assets statiques versionnés uniquement
 * - /api/** → network-only (jamais de cache : auth JWT, données métier)
 * - Navigation HTML → network-first, fallback cache index si offline total
 */
const CACHE = 'smp-static-b916a99081b';

/* PRECACHE:BEGIN (généré par scripts/build-sw.js — ne pas modifier à la main) */
const PRECACHE = [
  '/',
  '/boot-1.js?v=c61952ca10',
  '/boot-2.js?v=277386e0ee',
  '/boot-3.js?v=d89d6a1ed9',
  '/bundle-app.js?v=d333a5f46b',
  '/bundle-core.js?v=3e3d77e7c9',
  '/bundle-ui.css?v=ae4f4699d6',
  '/ext-time24.js?v=8f973e65fd',
  '/i18n-auto.js?v=6bc1d0cfc4',
  '/i18n.js?v=7ade4e1621',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/index.html',
  '/manifest.json',
  '/native-bridge.js?v=ad5ed13396',
  '/pwa.js',
  '/responsive-v3.js?v=4d7dc4397d',
  '/table-fit.js?v=a917fe8d68'
];
/* PRECACHE:END */

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

function isApi(url) {
  return url.pathname.startsWith('/api/');
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (_) { return; }
  if (url.origin !== self.location.origin) return;

  // Critique : aucune mise en cache des API (JWT, sessions, données stations)
  if (isApi(url)) {
    event.respondWith(fetch(req));
    return;
  }

  // Navigation : réseau d'abord
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('/index.html', copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match('/index.html').then((r) => r || caches.match('/')))
    );
    return;
  }

  // Assets statiques : cache-first, puis réseau
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res.ok && (url.pathname.endsWith('.js') || url.pathname.endsWith('.css') ||
            url.pathname.endsWith('.png') || url.pathname.endsWith('.svg') ||
            url.pathname.endsWith('.woff2') || url.pathname.includes('/icons/'))) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});

/* Notifications push locales (message depuis la page) */
self.addEventListener('message', function (event) {
  var data = event.data || {};
  if (data.type === 'smp-notify' && self.registration && self.registration.showNotification) {
    self.registration.showNotification(data.title || 'Station Manager', {
      body: data.body || '',
      tag: data.tag || 'smp-alert',
      icon: '/icons/icon-192.png',
      data: { url: '/' }
    });
  }
});

/* Push serveur (application fermée) : notification générique, puis ouverture de l'application. */
self.addEventListener('push', function (event) {
  var d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = {}; }
  event.waitUntil(self.registration.showNotification(d.title || 'Manager PRO', {
    body: d.body || 'Vous avez une nouvelle notification.',
    tag: 'smp-push',
    renotify: true,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: { url: d.url || '/' }
  }));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        if ('focus' in list[i]) { if (url !== '/') list[i].postMessage({ type: 'smp-open', url: url }); return list[i].focus(); }
      }
      if (clients.openWindow) return clients.openWindow(url);
    })
  );
});