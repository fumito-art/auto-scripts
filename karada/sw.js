const V='karada-417964d7',F=['./','index.html','store.js','leaflet.js','leaflet.css','manifest.webmanifest','icon-s180.png','icon-s192.png','icon-s512.png','media/f-bell.woff2','media/f-ink.woff2','media/g-b1.jpg','media/g-b2.jpg','media/g-b3.jpg','media/g-b4.jpg','media/g-gon.jpg','media/g-hero.jpg','media/g-k1.jpg','media/g-k2.jpg','media/g-k3.jpg','media/g-k4.jpg','media/g-koro.jpg','media/g-sui.jpg','media/x-bulg-0.jpg','media/x-bulg-1.jpg','media/x-climb-0.jpg','media/x-crunch-0.jpg','media/x-legr-0.jpg','media/x-legr-1.jpg','media/x-narrow-0.jpg','media/x-narrow-1.jpg','media/x-plank-0.jpg','media/x-press-0.jpg','media/x-press-1.jpg','media/x-push-0.jpg','media/x-rdl-0.jpg','media/x-rdl-1.jpg','media/x-roller-0.jpg','media/x-roller-1.jpg','media/x-row-0.jpg','media/x-row-1.jpg','media/x-squat-0.jpg','media/x-squat-1.jpg'];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('karada-')&&x!==V&&x!=='karada-fonts').map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET')return;
 if(/^fonts\.(googleapis|gstatic)\.com$/.test(u.host))return e.respondWith(caches.open('karada-fonts').then(async c=>await c.match(e.request)||fetch(e.request).then(r=>{if(r.ok||r.type==='opaque')c.put(e.request,r.clone());return r})));
 if(u.origin!==location.origin||!u.href.startsWith(self.registration.scope))return;
 e.respondWith(caches.open(V).then(async c=>{const nav=e.request.mode==='navigate';let hit=await c.match(nav?'index.html':u.href,{ignoreSearch:true});
  if(!hit&&u.pathname.includes('/media/')){try{const r=await fetch(u.href);if(r.ok){await c.put(u.href,r.clone());hit=r}}catch(x){}}
  if(!hit)return fetch(e.request);
  const rg=e.request.headers.get('range'),m=rg&&/bytes=(\d+)-(\d*)/.exec(rg);
  if(m){const b=await hit.clone().blob(),st=+m[1],en=m[2]?Math.min(+m[2],b.size-1):b.size-1;return new Response(b.slice(st,en+1),{status:206,headers:{'Content-Type':hit.headers.get('Content-Type')||'video/mp4','Content-Range':'bytes '+st+'-'+en+'/'+b.size,'Content-Length':String(en-st+1),'Accept-Ranges':'bytes'}})}
  return hit}))});
