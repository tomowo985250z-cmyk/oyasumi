const CACHE = 'oyasumi-maintenance-integrated-converter-20261228-v30';
const ASSETS = ['./', './index.html', './date-calendar.js?v=calendar-confirm-20261227', './date-calendar.css?v=calendar-below-20261227', './date-wheels.js?v=date-state-20261228', './date-wheels.css?v=date-state-20261228', './keypad-layout.css?v=shared-grid-20261226', './style.css?v=date-ui-20261227', './app.js?v=date-start-retain-20261228', './calculator.js?v=integrated-converter-20261226', './manifest.webmanifest?v=green-gold-20261223', './icon-180.png?v=green-gold-20261223', './icon-192.png?v=green-gold-20261223', './icon-512.png?v=green-gold-20261223', './Inter-SemiBold.woff2', './BIZUDGothic-Regular.woff', './BIZUDGothic-Bold.woff', './converter.html', './converter.css', '../converter/index.html', '../converter/style.css?v=fraction-slash-20261227', '../converter/app.mjs?v=fraction-waiting-20261227', '../converter/units.mjs', '../converter/manifest.webmanifest', '../converter/icon-180.png', '../converter/icon-192.png', '../converter/icon-512.png', '../converter/Inter-SemiBold.woff2'];
self.addEventListener('install', event => { self.skipWaiting(); event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS))); });
self.addEventListener('activate', event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('oyasumi-maintenance-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || ![new URL('./', self.location).pathname, new URL('../converter/', self.location).pathname].some(path => url.pathname.startsWith(path))) return;
  event.respondWith(caches.open(CACHE).then(cache => event.request.mode === 'navigate'
    ? fetch(event.request).catch(async () => await cache.match(event.request, { ignoreSearch:true }) || cache.match('./index.html'))
    : cache.match(event.request).then(cached => cached || fetch(event.request))));
});
