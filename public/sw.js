// Работа без интернета и уведомления.
// Страница: сначала сеть, без сети — сохранённая копия. Файлы сборки (assets/ с хэшем в имени) и картинки: из кэша, если есть.
// Запросы к базе (другой адрес) не трогаем: данные приложение хранит само (localStorage и IndexedDB).
const SHELL = 'aurum-shell-v1', MEDIA = 'aurum-media-v1';
const scope = () => self.registration.scope;
const assetsOf = (html) => [...html.matchAll(/(?:src|href)="\.?\/?(assets\/[^"]+)"/g)].map((m) => new URL(m[1], scope()).href);

// сохраняем страницу и её файлы; старые файлы сборки удаляем
async function keep(res) {
  const html = await res.clone().text();
  const c = await caches.open(SHELL);
  const want = assetsOf(html);
  await Promise.all(want.map((u) => c.match(u, { ignoreVary: true }).then((hit) => hit || fetch(u).then((r) => r.ok && c.put(u, r)))));
  await c.put(scope(), res);
  for (const req of await c.keys()) if (req.url.includes('/assets/') && !want.includes(req.url)) await c.delete(req);
}

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil((async () => {
    try {
      const r = await fetch(scope(), { cache: 'no-store' });
      if (r.ok) await keep(r);
      const c = await caches.open(MEDIA);
      await c.addAll(['manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'favicon-32.png', 'apple-touch-icon.png'].map((f) => new URL(f, scope()).href));
    } catch { /* без сети установимся при следующем заходе */ }
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== SHELL && k !== MEDIA) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || !url.href.startsWith(scope())) return;
  if (url.pathname.endsWith('/version.json')) return; // проверка обновлений всегда идёт в сеть
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const r = await fetch(req);
        if (r.ok && url.pathname === new URL(scope()).pathname) e.waitUntil(keep(r.clone()).catch(() => {}));
        return r;
      } catch {
        return (await caches.match(scope(), { cacheName: SHELL, ignoreVary: true })) || Response.error();
      }
    })());
    return;
  }
  if (url.pathname.includes('/assets/')) {
    e.respondWith(caches.match(req, { cacheName: SHELL, ignoreVary: true }).then((hit) => hit || fetch(req).then((r) => {
      if (r.ok) { const copy = r.clone(); caches.open(SHELL).then((c) => c.put(req, copy)); }
      return r;
    })));
    return;
  }
  // картинки, логотипы, иконки: отдаём сохранённое сразу и тихо обновляем
  if (/\.(png|jpe?g|svg|webp|webmanifest)$/.test(url.pathname)) {
    e.respondWith(caches.open(MEDIA).then(async (c) => {
      const hit = await c.match(req, { ignoreVary: true });
      const net = fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit || Response.error());
      return hit || net;
    }));
  }
});

self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data?.json() ?? {}; } catch { m = { body: e.data?.text() }; }
  // iPhone требует показывать уведомление на каждое пришедшее сообщение
  e.waitUntil(self.registration.showNotification(m.title || 'Aurum', { body: m.body || '', tag: m.tag, icon: 'icon-192.png', badge: 'icon-192.png' }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const app = open.find((c) => c.url.startsWith(self.registration.scope));
    return app ? app.focus() : self.clients.openWindow(self.registration.scope);
  })());
});
