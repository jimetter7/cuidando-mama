/* Service worker: funciona sin conexión y muestra las notificaciones push. */
const VERSION = 'v11';
const CACHE = `mama-${VERSION}`;
const SHELL = [
  './', './index.html', './config.js', './manifest.webmanifest', './css/app.css',
  './js/app.js', './js/ui.js', './js/icons.js', './js/dates.js', './js/store.js',
  './js/backend-local.js', './js/backend-firebase.js', './js/demo.js', './js/forms.js',
  './js/domain.js', './js/attachments.js', './js/push.js', './js/charts.js', './js/theme.js',
  './js/views/home.js', './js/views/meds.js', './js/views/citas.js', './js/views/therapies.js',
  './js/views/more.js', './js/views/log.js', './js/views/pros.js', './js/views/emergency.js',
  './js/views/users.js', './js/views/settings.js', './js/views/reminders.js', './js/views/calendar.js', './js/views/history.js',
  './js/views/phones.js', './js/views/payments.js', './js/periods.js',
  './icons/icon.svg', './icons/icon-192.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Red primero para archivos propios (siempre la versión más nueva), caché si no hay internet.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
      return res;
    } catch {
      const hit = await caches.match(req, { ignoreSearch: true });
      return hit || caches.match('./index.html');
    }
  })());
});

// ---- Notificaciones push (enviadas por el robot de GitHub vía Firebase Cloud Messaging) ----
self.addEventListener('push', (e) => {
  let p = {};
  try { p = e.data ? e.data.json() : {}; } catch { p = { data: { body: e.data && e.data.text() } }; }
  const d = Object.assign({}, p.notification || {}, p.data || {});
  const title = d.title || 'Recordatorio';
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || '',
    tag: d.tag || undefined,
    renotify: !!d.tag,
    icon: './icons/icon-192.png',
    badge: './icons/badge-96.png',
    data: { url: d.url || './' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = new URL(e.notification.data?.url || './', self.registration.scope).href;
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if (c.url.startsWith(self.registration.scope)) { await c.focus(); c.navigate?.(target); return; }
    }
    await self.clients.openWindow(target);
  })());
});
