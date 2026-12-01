const VERSION='axiom-shell-2026-12-v2';
const SCOPE=new URL('./',self.location.href).href;
const CACHE=VERSION+'-'+SCOPE;
const ASSETS=['./','./index.html','./style.css','./session.css','./activity.css','./insights.css','./settings.css','./desktop.css','./weekly.css','./urgency.css','./cloud.css','./core.js','./main.js','./session.js','./activity.js','./insights.js','./settings.js','./weekly.js','./urgency.js','./sync.js','./cloud.js','./curriculum.json','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('axiom-shell-')&&k.endsWith('-'+SCOPE)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||!u.href.startsWith(SCOPE)||u.origin!==self.location.origin)return;e.respondWith((async()=>{const cache=await caches.open(CACHE);if(e.request.mode==='navigate'){try{return await fetch(e.request)}catch{return await cache.match('./index.html')}}const saved=await cache.match(e.request);if(saved)return saved;const response=await fetch(e.request);if(response.ok)cache.put(e.request,response.clone());return response})())});
