// Family Phone Time service worker (scope /family/). Bump VERSION whenever a file here changes.
// The page shell works offline; live data always comes from Firebase over the network.
const VERSION = 'family-v15';
const SHELL = ['./', './index.html', './admin.css', './admin.js', './firebase-config.js', './manifest.webmanifest',
  './icons/favicon.svg', './icons/icon-192.png', './icons/apple-touch-icon.png'];
const FIREBASE_SDK = 'https://www.gstatic.com/firebasejs/';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('family-') && k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  const sameOrigin = url.origin === location.origin && url.pathname.startsWith('/family/');
  const sdk = req.url.startsWith(FIREBASE_SDK);
  if (!sameOrigin && !sdk) return; // Firestore, sign-in and fonts go straight to the network.
  // Network first so parents always get the latest page; cache is the offline fallback.
  e.respondWith(fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('./') : undefined))));
});
