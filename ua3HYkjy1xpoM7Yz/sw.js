const PREFIX='gps-measure-ua3HYkjy1xpoM7Yz-',CACHE=PREFIX+'v39',TILES=PREFIX+'tiles-v1';
const ASSETS=['./','./index.html','./style.css?v=32','./app.mjs?v=34','./core.mjs?v=19','./true-north.mjs?v=2','./wmm2025-coefficients.mjs','./vendor/ol.js','./vendor/ol.css','./manifest.webmanifest?v=9','./icon.svg?v=9','./icon-180.png?v=9','./icon-192.png?v=9','./icon-512.png?v=9','./icon-maskable.png?v=9'];
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(PREFIX)&&key!==CACHE&&key!==TILES).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));});
let tileQueue=Promise.resolve();
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);if(request.method!=='GET')return;
  if(url.origin==='https://cyberjapandata.gsi.go.jp'&&/^\/xyz\/(std|seamlessphoto)\/\d+\/\d+\/\d+\.(png|jpg)$/.test(url.pathname)){
    event.respondWith((async()=>{
      const cache=await caches.open(TILES),saved=await cache.match(request);if(saved)return saved;
      const response=await fetch(request);if(response.ok){const copy=response.clone();tileQueue=tileQueue.catch(()=>{}).then(async()=>{await cache.put(request,copy);const keys=await cache.keys();await Promise.all(keys.slice(0,Math.max(0,keys.length-96)).map(key=>cache.delete(key)));});await tileQueue.catch(()=>{});}return response;
    })());return;
  }
  if(url.origin===self.location.origin&&url.pathname.startsWith(new URL(self.registration.scope).pathname))event.respondWith((async()=>{
    const saved=await caches.match(request);if(saved)return saved;
    try{return await fetch(request);}catch(error){if(request.mode==='navigate')return caches.match('./index.html');throw error;}
  })());
});
