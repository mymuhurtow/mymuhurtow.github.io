// Service worker (same strategy as the My-Hisab app)
// - page loads: ALWAYS network-first, so a new version is never hidden by the cache; the cache is only an offline fallback
// - version checks (?cv=...) go straight to the network
// - icons, CSS, JS, fonts and the Firebase SDK: served fast from cache and refreshed in the background
// - Firebase / API calls to other hosts are never cached
// Keep this file at the project root so it controls the whole app. Use relative paths only.
const V = 'app-v3';   // change only when the SHELL list changes; normal releases do not need it
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'favicon.svg', 'css/style.css', 'css/pwa.css', 'js/seed.js', 'js/main.js', 'js/cloud.js', 'js/firebase-config.js', 'js/pwa.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(V)
      .then((c) => Promise.all(SHELL.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== V).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  const same = u.origin === location.origin;
  const cdn = ['www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com'].includes(u.hostname);
  if (!same && !cdn) return;                          // Firestore, Auth, APIs: network only
  if (same && u.searchParams.has('cv')) return;      // update check: network only

  if (same && r.mode === 'navigate') {                // pages: network-first
    e.respondWith(
      fetch(new Request(r.url, { cache: 'no-store' }))
        .then((res) => {
          if (res && res.ok) { const copy = res.clone(); caches.open(V).then((c) => c.put(r, copy)); }
          return res;
        })
        .catch(() => caches.open(V).then((c) =>
          c.match(r, { ignoreSearch: true }).then((hit) => hit || c.match('index.html')).then((hit) => hit || Response.error())
        ))
    );
    return;
  }

  e.respondWith(                                       // assets: cache first, refresh in background
    caches.open(V).then(async (c) => {
      const hit = await c.match(r, { ignoreSearch: true });
      const net = fetch(r).then((res) => { if (res && (res.ok || res.type === 'opaque')) c.put(r, res.clone()); return res; }).catch(() => null);
      if (hit) { net.catch(() => {}); return hit; }
      return (await net) || Response.error();
    })
  );
});
