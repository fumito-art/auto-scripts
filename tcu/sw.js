const V='tcu-ee1a97d9',F=["./", "app.js", "appsscript.txt", "host.js", "icon-180.png", "icon-192.png", "icon-512.png", "manifest.webmanifest", "num.woff2", "relay.txt", "sortable.js"];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('tcu-')&&x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
/* 画面の部品だけを扱う。記録の通信には触らず、控えにも残さない */
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||!u.href.startsWith(self.registration.scope))return;
 e.respondWith(caches.open(V).then(async c=>await c.match(e.request.mode==='navigate'?'./':e.request,{ignoreSearch:true})||fetch(e.request)))});
