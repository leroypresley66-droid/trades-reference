const C='trades-v2102';
const F=['./index.html','./code-search.js','./manifest.json','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('trades-')&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||!u.href.startsWith(self.registration.scope))return;e.respondWith((async()=>{const c=await caches.open(C);try{const r=await fetch(e.request,{cache:"no-store"});if(r.ok&&(e.request.mode==='navigate'||F.some(f=>new URL(f,self.registration.scope).href===u.href)))await c.put(e.request,r.clone());return r}catch{ return await c.match(e.request)||(e.request.mode==='navigate'?await c.match('./index.html'):undefined)||Response.error()}})())});
