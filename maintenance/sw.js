const CACHE = 'oyasumi-maintenance-time-arithmetic-result-20261223';
const ASSETS = ['./', './index.html', './style.css?v=confirmed-result-20261223', './app.js?v=time-arithmetic-result-20261223', './calculator.js?v=confirmed-result-20261223', './manifest.webmanifest?v=green-gold-20261223', './icon-180.png?v=green-gold-20261223', './icon-192.png?v=green-gold-20261223', './icon-512.png?v=green-gold-20261223', './Inter-SemiBold.woff2', './BIZUDGothic-Regular.woff', './BIZUDGothic-Bold.woff'];
self.addEventListener('install', event => { self.skipWaiting(); event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS))); });
self.addEventListener('activate', event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('oyasumi-maintenance-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(new URL('./', self.location).pathname)) return;
  event.respondWith(event.request.mode === 'navigate' ? fetch(event.request).catch(() => caches.match('./index.html')) : caches.match(event.request).then(cached => cached || fetch(event.request)));
});
