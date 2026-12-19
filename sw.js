// Offline support for the business site only. Bump CACHE whenever a site file changes.
// Only the home page and its files are handled; every other page (Home Games, MUYA, Spot Kick, redirect stubs) goes straight to the network.
const CACHE = 'birrprotech-v29';
const SHELL = ['/', '/index.html', '/styles.css', '/app.js', '/private.js', '/favicon.svg', '/manifest.webmanifest',
  '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('birrprotech-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // Anything in a sub-folder other than the site's own images/icons belongs to another app (Home Games, MUYA, games).
  if (/^\/[^/]+\//.test(url.pathname) && !/^\/(img|icons)\//.test(url.pathname)) return;
  if (req.mode === 'navigate') {
    if (url.pathname !== '/' && url.pathname !== '/index.html') return;
    // Pages: always try the network first so visitors see the latest site.
    e.respondWith(fetch(req).then((res) => {
      const copy = res.clone(); caches.open(CACHE).then((c) => c.put('/', copy)); return res;
    }).catch(() => caches.match('/')));
    return;
  }
  // Files: answer from the cache, refresh it in the background.
  e.respondWith(caches.match(req).then((hit) => {
    const net = fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => hit);
    return hit || net;
  }));
});
