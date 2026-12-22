const CACHE = 'oyasumi-calendar-range-paste-20261222';
const ASSETS = ['./', './index.html', './style.css?v=range-paste-20261222', './app.js?v=range-paste-20261222', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
self.addEventListener('install', event => { event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('oyasumi-calendar-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(new URL('./', self.location).pathname)) return;
  event.respondWith(event.request.mode === 'navigate' ? fetch(event.request).catch(() => caches.match('./index.html')) : caches.match(event.request).then(cached => cached || fetch(event.request)));
});
