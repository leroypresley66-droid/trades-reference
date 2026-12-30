const C='trades-v2213';
const F=['./index.html','./process-examples.js','./published-travel.js','./planner-pickers.js','./duty-time.js','./arc-energy.js','./wire-charts.js','./consumable-index.js','./weld-handoff.js','./miter-layout.js','./offset-45.js','./fitting-comparison.js','./rolling-spool.js','./spool-material-pull.js','./spool-cut-list.js','./job-folders.js','./job-code-guide.js','./active-job.js','./rotary-pass-log.js','./procedure-quick.js','./procedure-library.js','./knowledge/procedures.json','./documents/procedure-library/asme-qw-482-a.pdf','./documents/procedure-library/asme-qw-482-b.pdf','./documents/procedure-library/aws-d14-2011-wps-blank.pdf','./documents/procedure-library/aws-d171-pqr-form-p25.webp','./documents/procedure-library/aws-d171-qualification-form-p9.webp','./documents/procedure-library/aws-d171-wps-form-p23.webp','./documents/procedure-library/sample-gmaw-fcaw-a.pdf','./documents/procedure-library/sample-gmaw-fcaw-b.pdf','./credentials.js','./spool-worksheet.js','./pipe-capacity.js','./cut-ends.js','./scale-speed.js','./resume-task.js','./test-procedure-rows.js','./ua-packets.js','./table-draft.js','./knowledge/settings.json','./branch-master.js','./code-search.js','./code-editions.js','./pdf-reader.js','./vendor/pdfjs/pdf.min.mjs','./vendor/pdfjs/pdf.worker.min.mjs','./manifest.json','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('trades-')&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||!u.href.startsWith(self.registration.scope))return;e.respondWith((async()=>{const c=await caches.open(C);try{const r=await fetch(e.request,{cache:"no-store"});if(r.ok&&(e.request.mode==='navigate'||u.pathname.startsWith(new URL('./documents/cfr-2025/',self.registration.scope).pathname)||F.some(f=>new URL(f,self.registration.scope).href===u.href)))await c.put(e.request,r.clone());return r}catch{ return await c.match(e.request)||(e.request.mode==='navigate'?await c.match('./index.html'):undefined)||Response.error()}})())});

self.addEventListener('message', event => {
  if (event.data?.type !== 'offline-cache-status' || !event.ports[0]) return;
  const port = event.ports[0];
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(C);
      const files = await Promise.all(F.map(file => cache.match(file)));
      port.postMessage({ version: C, complete: files.every(response => response?.ok) });
    } catch {
      port.postMessage({ version: C, complete: false });
    }
  })());
});
