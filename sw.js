const V='shuoshuo-e205158bd6',F=["./", "index.html", "pinyin.js", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"],FONT='shuoshuo-fonts';
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('shuoshuo-')&&x!==V&&x!==FONT).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const q=e.request,u=new URL(q.url);if(q.method!=='GET')return;
 if(/^fonts\.(googleapis|gstatic)\.com$/.test(u.host))return e.respondWith(caches.open(FONT).then(async c=>await c.match(q)||fetch(q).then(r=>{if(r.ok||r.type==='opaque')c.put(q,r.clone());return r})));
 const base=new URL(self.registration.scope);if(u.origin!==base.origin||!u.pathname.startsWith(base.pathname))return;
 const rel=u.pathname.slice(base.pathname.length);if(rel.includes('/'))return;
 if(q.mode==='navigate')return e.respondWith((async()=>{const c=await caches.open(V),t=new Promise(r=>setTimeout(r,3500));try{const r=await Promise.race([fetch(q),t]);if(r&&r.ok){c.put('index.html',r.clone());return r}}catch(x){}return await c.match('index.html')||fetch(q)})());
 e.respondWith(caches.open(V).then(async c=>await c.match(q,{ignoreSearch:true})||fetch(q)))});
