'use strict';
const PREFIX='fastener-guide-0e2ac8cc5565f46b-',CACHE=PREFIX+'v60';const FILES=['./','./index.html','./style.css','./data.js','./identify.js','./engine-data.js','./engine-guide.js','./app.js','./engine-register.js','./engine-local.js','./manifest.webmanifest','./icon.svg','./icon-180.png','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(p=>new Request(p,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));});
