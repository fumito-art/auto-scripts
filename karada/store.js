// 端末内保存(IndexedDB)。記録と写真はこのiPhoneの中だけに残る。
(()=>{
const open=new Promise((ok,no)=>{const r=indexedDB.open('karada-app',1);r.onupgradeneeded=()=>{r.result.createObjectStore('docs');r.result.createObjectStore('blobs')};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const run=async(s,m,f)=>{const d=await open;return new Promise((ok,no)=>{const t=d.transaction(s,m),q=f(t);t.oncomplete=()=>ok(q?.result);t.onerror=t.onabort=()=>no(Object.assign(new Error,{code:t.error?.name==='QuotaExceededError'?'quota_exceeded':'store'}))})};
const all=async s=>{const[k,v]=await Promise.all([run(s,'readonly',t=>t.objectStore(s).getAllKeys()),run(s,'readonly',t=>t.objectStore(s).getAll())]);return k.map((x,i)=>[x,v[i]])};
const urls={},docs=all('docs'),pics=all('blobs').then(a=>{for(const[k,b]of a)urls[k]=URL.createObjectURL(new Blob([b.buf],{type:b.type}))});
const db={collection:c=>({onSnapshot:(f,err)=>{Promise.all([docs,pics]).then(([a])=>f({docs:a.filter(([k])=>k.startsWith(c+'/')).map(([k,v])=>({id:k.slice(c.length+1),exists:true,data:()=>v})),metadata:{fromCache:false}})).catch(err)}}),
 doc:k=>({set:v=>run('docs','readwrite',t=>t.objectStore('docs').put(v,k)),delete:()=>run('docs','readwrite',t=>t.objectStore('docs').delete(k))})};
const assets={upload:async b=>{const id='i'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),buf=await b.arrayBuffer();await run('blobs','readwrite',t=>t.objectStore('blobs').put({buf,type:b.type},id));urls[id]=URL.createObjectURL(b);return{id}},
 delete:async id=>{await run('blobs','readwrite',t=>t.objectStore('blobs').delete(id));URL.revokeObjectURL(urls[id]);delete urls[id];return{deleted:true}}};
const save=async({filename,data,type='text/csv'})=>{const f=new File([data],filename,{type});if(navigator.canShare?.({files:[f]})){await navigator.share({files:[f]});return}const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),9000)};
const b64=b=>{const u=new Uint8Array(b);let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)},un=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer;
window.karada={url:id=>urls[id]||'',standalone:navigator.standalone===true||matchMedia('(display-mode:standalone)').matches,save,
 persist:()=>navigator.storage?.persist?.().catch(()=>{}),
 backup:async()=>JSON.stringify({app:'karada',v:1,at:Date.now(),docs:Object.fromEntries(await all('docs')),blobs:Object.fromEntries((await all('blobs')).map(([k,b])=>[k,{t:b.type,d:b64(b.buf)}]))}),
 restore:async txt=>{const o=JSON.parse(txt);if(o?.app!=='karada'||!o.docs)throw Error('format');const ok=k=>/^(train|runs|body|photos|settings)\/[\w-]+$/.test(k),D=Object.entries(o.docs).filter(([k,v])=>ok(k)&&v&&typeof v==='object'),B=Object.entries(o.blobs||{}).filter(([k,b])=>/^[\w-]+$/.test(k)&&/^image\/(jpeg|png|webp)$/.test(b?.t)).map(([k,b])=>[k,{type:b.t,buf:un(b.d)}]);
  await run(['docs','blobs'],'readwrite',t=>{for(const[k,v]of D)t.objectStore('docs').put(v,k);for(const[k,v]of B)t.objectStore('blobs').put(v,k)});return D.length}};
window.claude={use:async n=>({db,assets,downloads:{save}})[n]||null};
if('serviceWorker'in navigator&&location.protocol.startsWith('http')){const had=!!navigator.serviceWorker.controller;navigator.serviceWorker.register('sw.js').then(r=>r.update()).catch(()=>{});
 // 新しい版が届いたら、計測中でなければ読み込み直す
 let re=0;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!had||re)return;let busy=false;try{busy=!!(JSON.parse(localStorage.getItem('karada-j')||'null')||JSON.parse(localStorage.getItem('karada-b')||'null'))}catch(e){}if(!busy){re=1;location.reload()}})}
})();
