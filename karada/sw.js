const V='karada-88806b0e',F=['./','index.html','store.js','leaflet.js','leaflet.css','fig3d.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','media/t-f1.jpg','media/t-f2.jpg','media/t-f3.jpg','media/t-m1.jpg','media/t-m2.jpg','media/t-m3.jpg','media/x-narrow-0.jpg','media/x-narrow-1.jpg','media/x-press-0.jpg','media/x-push-0.jpg','media/x-push-1.jpg'];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('karada-')&&x!==V&&x!=='karada-fonts').map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET')return;
 if(/^fonts\.(googleapis|gstatic)\.com$/.test(u.host))return e.respondWith(caches.open('karada-fonts').then(async c=>await c.match(e.request)||fetch(e.request).then(r=>{if(r.ok||r.type==='opaque')c.put(e.request,r.clone());return r})));
 if(u.origin!==location.origin||!u.href.startsWith(self.registration.scope))return;
 e.respondWith(caches.open(V).then(async c=>{const nav=e.request.mode==='navigate',hit=await c.match(nav?'index.html':e.request,{ignoreSearch:true});return hit||fetch(e.request)}))});
