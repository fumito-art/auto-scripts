/* 端末どうしの同期。
   記録の本体は各端末の中に残し、項目ごとに「いつ・何になったか」を持ち寄って合流させる。
   置き場所は自分のGitHubの非公開Gist。中身は端末内で暗号化してから送る(AES-GCM)。
   暗号の合言葉は、GitHubのカギから作った別のカギで包んで同じ場所に置く。だから2台目は同じカギを貼るだけで開ける。
   端末ごとに自分のファイルだけを書くので、同時に送っても相手の記録を消さない。写真は送らない。 */
(()=>{
const A='https://api.github.com',RX=/^karada-([0-9a-f]{8})-([a-z0-9]{3,6})\.txt$/,KX=/^(train|runs|body|settings)\/[\w-]+$/,LOC=new Set(['voice','snd','mix','mute']);
const idb=new Promise((ok,no)=>{const r=indexedDB.open('karada-sync',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const kv=async(m,f)=>{const d=await idb;return new Promise((ok,no)=>{const t=d.transaction('kv',m),q=f(t.objectStore('kv'));t.oncomplete=()=>ok(q?.result);t.onerror=t.onabort=()=>no(t.error)})};
const get=k=>kv('readonly',s=>s.get(k)),set=(k,v)=>kv('readwrite',s=>s.put(v,k));
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v),canon=v=>Array.isArray(v)?'['+v.map(canon).join()+']':obj(v)?'{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canon(v[k])).join()+'}':JSON.stringify(v)??'null';
const hash=s=>{let a=0xdeadbeef,b=0x41c6ce57;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}a=Math.imul(a^(a>>>16),2246822507)^Math.imul(b^(b>>>13),3266489909);b=Math.imul(b^(b>>>16),2246822507)^Math.imul(a^(a>>>13),3266489909);return(4294967296*(2097151&b)+(a>>>0)).toString(36)};
/* ---- 記録⇔項目 ---- 記録1件を項目ごとに分ける(腕立てとスクワットを別の端末で記録しても両方残る)。冒険の進み具合は丸ごと1項目 */
const flat=(k,d)=>{if(!d)return{};if(k==='settings/game')return{'*':d};const o={},m=k==='settings/main';for(const[f,v]of Object.entries(d)){if(v==null||m&&LOC.has(f))continue;if(obj(v)){for(const[g,w]of Object.entries(v))if(w!=null)o[f+'/'+g]=w}else o[f]=v}return o};
const alive=(e,p)=>{const r=e.r[p];return r&&r.length>1&&r[1]!==undefined&&r[0]>(e.x||0)},live=e=>{const o={};for(const p in e.r)if(alive(e,p))o[p]=e.r[p][1];return o};
const build=(k,e,cur)=>{const L=live(e),P=Object.keys(L);if(!P.length)return null;if(k==='settings/game')return L['*'];const o={};for(const p of P){const i=p.indexOf('/');i<0?o[p]=L[p]:(o[p.slice(0,i)]??={})[p.slice(i+1)]=L[p]}if(k==='settings/main'&&cur)for(const f of LOC)if(cur[f]!==undefined)o[f]=cur[f];return o};
let S=null,C=null,H=null,run=0,again=0,tm=0,st={s:'off',t:''},err=0,fresh=0;
const now=()=>S.c=Math.max(Date.now(),(S.c||0)+1);
const blank=()=>({v:1,c:0,n:0,d:{},f:{},seen:{},peers:{},etag:''});
// 手元の記録を見て、前回から変わった項目に時刻を付ける
// 手元に無いだけの記録は「消した」とみなさず、同期側から戻す。消したと扱うのは、画面で消したとき(gone)だけ
const dels=new Set,gone=k=>{if(!KX.test(k))return;if(!S){dels.add(k);return}const e=S.d[k]??={r:{}};e.x=now();e.o=1;e.r={}};
const stamp=()=>{const D=H.docs(),K=Object.keys(D).filter(k=>KX.test(k));
 const first=!S.n;S.n=1;let ch=0;const t=()=>{ch=1;return first?1:now()};
 for(const k of K){const F=flat(k,D[k]),e=S.d[k]??={r:{}};for(const p in F)if(!alive(e,p)||canon(e.r[p][1])!==canon(F[p])&&!(k==='settings/game'&&H.score(e.r[p][1])>H.score(F[p])+1e-9))e.r[p]=[Math.max(t(),(e.x||0)+1),JSON.parse(JSON.stringify(F[p])),1];for(const p in e.r)if(alive(e,p)&&!(p in F))e.r[p]=[t(),undefined,1]}
 return ch};
// 2つの項目のどちらを残すか。冒険は「より進んでいる方」、ほかは「新しい方」。負けた端末の運動は記録として残り、次の攻撃で敵に入る
const win=(k,a,b)=>{if(k==='settings/game'&&a[1]&&b[1]){const x=H.score(a[1]),y=H.score(b[1]);if(Math.abs(x-y)>1e-9)return y>x}if(a[0]!==b[0])return b[0]>a[0];const u=a[1],v=b[1];if(v===undefined)return false;if(u===undefined)return true;if(Array.isArray(u)&&Array.isArray(v)&&u.length!==v.length)return v.length>u.length;return canon(v)>canon(u)};
const merge=R=>{for(const[k,b]of Object.entries(R.d||{})){if(!KX.test(k)||!obj(b)||!obj(b.r))continue;const e=S.d[k]??={r:{}};if((b.x||0)>(e.x||0)){e.x=b.x;delete e.o}for(const[p,r]of Object.entries(b.r)){if(!Array.isArray(r)||typeof r[0]!=='number')continue;const m=[r[0],r.length>1&&r[1]!==null?r[1]:undefined];if(!e.r[p]||win(k,e.r[p],m))e.r[p]=m}for(const p in e.r)if(e.r[p][0]<=(e.x||0))delete e.r[p]}if(R.c>S.c&&R.c<Date.now()+864e5)S.c=R.c};
/* ---- 暗号 ---- */
const b64=u=>{let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)},un=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const pipe=async(u,T)=>new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(T)).arrayBuffer());
let ck=null,ckS='';const key=async()=>{if(ckS!==C.key){ck=await crypto.subtle.importKey('raw',un(C.key.replace(/-/g,'+').replace(/_/g,'/')+'='),'AES-GCM',false,['encrypt','decrypt']);ckS=C.key}return ck};
const enc=async o=>{let u=new TextEncoder().encode(JSON.stringify(o)),z='0';if(window.CompressionStream){u=await pipe(u,new CompressionStream('gzip'));z='1'}const iv=crypto.getRandomValues(new Uint8Array(12)),c=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(),u)),a=new Uint8Array(12+c.length);a.set(iv);a.set(c,12);return'KD'+z+'.'+b64(a)};
const dec=async t=>{const m=/^KD([01])\.([A-Za-z0-9+/=]+)\s*$/.exec(t);if(!m)throw E('key');const a=un(m[2]);let u;try{u=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:a.subarray(0,12)},await key(),a.subarray(12)))}catch(e){throw E('key')}if(m[1]==='1')u=await pipe(u,new DecompressionStream('gzip'));return JSON.parse(new TextDecoder().decode(u))};
/* ---- GitHub ---- */
const E=c=>Object.assign(new Error(c),{c});
const te=s=>new TextEncoder().encode(s),wk=async tok=>crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:te('karada-sync'),info:te('wrap')},await crypto.subtle.importKey('raw',te(tok),'HKDF',false,['deriveKey']),{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
const wn=async tok=>'karada-key-'+[...new Uint8Array(await crypto.subtle.digest('SHA-256',te('karada:'+tok)))].slice(0,5).map(x=>x.toString(16).padStart(2,'0')).join('')+'.txt';
const wrap=async(tok,k)=>{const iv=crypto.getRandomValues(new Uint8Array(12)),c=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await wk(tok),te(k))),a=new Uint8Array(12+c.length);a.set(iv);a.set(c,12);return'KK1.'+b64(a)};
const unwrap=async(tok,t)=>{try{const a=un(/^KK1\.([A-Za-z0-9+/=]+)\s*$/.exec(t)[1]);return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:a.subarray(0,12)},await wk(tok),a.subarray(12)))}catch(e){throw E('wrap')}};
const api=async(m,p,body,h={})=>{let r;try{r=await fetch(A+p,{method:m,cache:'no-store',headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+C.tok,'X-GitHub-Api-Version':'2022-11-28',...h},body:body&&JSON.stringify(body)})}catch(e){throw E('net')}
 if(r.status===304||r.ok)return r;throw E(r.status===401?'auth':r.status===404?'gone':r.status===429||r.headers.get('x-ratelimit-remaining')==='0'?'rate':r.status===403?'perm':r.status===409?'busy':r.status===422?'diff':'srv')};
const T={auth:'GitHubがこのカギを受け付けません。期限切れか、消されたか、途中までしかコピーできていません。GitHubでカギを作り直してください。',gem:'これはGeminiのカギです。ここには、GitHubで作った「ghp_」で始まるカギを貼ってください。',form:'GitHubのカギではない文字です。「ghp_」か「github_pat_」で始まる文字を、全部コピーして貼ってください。',pair:'この「サシ」のコードには、GitHubのカギが入っていません。下の「カギがまだない場合」から作ってください。',gone:'同期の置き場所が見つかりません。カギの権限か、同期コードを確認してください。',perm:'このカギでは書き込めません。「gist」に印を付けて作り直してください。',rate:'GitHubの利用回数の上限です。しばらくすると自動で再開します。',diff:'GitHubに一時的な不具合があります。自動でやり直します。',busy:'混み合っています。自動でやり直します。',srv:'GitHubに一時的な不具合があります。自動でやり直します。',net:'通信できません。つながると自動で同期します。',disk:'この端末に保存できませんでした。空き容量を確認してください。',wrap:'前に別のカギで始めた同期があります。下から進み方を選んでください。',key:'同期コードの合言葉が一致しません。コードを読み取り直してください。'};
const nm=()=>{const u=navigator.userAgent,d=/iPhone/.test(u)?'iPhone':/iPad/.test(u)?'iPad':/Android/.test(u)?'Android':/Mac/.test(u)?navigator.maxTouchPoints>1?'iPad':'Mac':/Windows/.test(u)?'Windows':'パソコン';return d+(window.karada?.standalone?'のアプリ':'のブラウザ')};
const tell=(s,t='')=>{st={s,t};document.dispatchEvent(new CustomEvent('kdsync'))};
const bucket=(k,e)=>{const d=/^(?:train|body)\/(\d{4})-(\d\d)/.exec(k)||k.startsWith('runs/')&&/^(\d{4})-(\d\d)/.exec(alive(e,'date')?e.r.date[1]:'');return d?d[1]+d[2]:k.startsWith('settings/')?'set':'misc'};
const mine=()=>{const B={};for(const[k,e]of Object.entries(S.d)){const o={r:{}};let n=0;if(e.o&&e.x){o.x=e.x;n=1}for(const[p,r]of Object.entries(e.r))if(r[2]){o.r[p]=r[1]===undefined?[r[0]]:[r[0],r[1]];n=1}if(n)(B[bucket(k,e)]??={})[k]=o}return B};
const files=async all=>{const B=mine(),F={},h={};for(const b in B){h[b]=hash(canon(B[b]));if(all||h[b]!==S.f[b])F[`karada-${C.dev}-${b}.txt`]={content:await enc({v:1,c:S.c,n:nm(),at:Date.now(),d:B[b]})}}for(const b in S.f)if(!(b in B))F[`karada-${C.dev}-${b}.txt`]=null;return{F,h}};
const save=async()=>{if(!await H.settled())throw E('disk');await set('S',S)};
// 手元の最新を取り込む→合流→画面に反映。途中で割り込まれないよう、ひと息で行う
const fix=(R=[])=>{if(!R.length&&H.busy())return 1;stamp();for(const o of R)merge(o);const D=H.docs(),X=[];for(const k in S.d){const L=live(S.d[k]);if(canon(L)!==canon(flat(k,D[k])))X.push([k,build(k,S.d[k],D[k])])}if(X.length)H.apply(X,fresh);return 1};
const pull=async()=>{const r=await api('GET','/gists/'+C.gist,null,S.etag?{'If-None-Match':S.etag}:{});if(r.status===304)return fix();const j=await r.json(),tag=r.headers.get('etag')||'',R=[],seen={},peers={};
 for(const[n,f]of Object.entries(j.files||{})){const m=RX.exec(n);if(!m||m[1]===C.dev)continue;let t=f.content;if(f.truncated)t=await fetch(f.raw_url,{cache:'no-store'}).then(x=>x.ok?x.text():Promise.reject(E('srv')),()=>Promise.reject(E('net')));const g=t.slice(-30);seen[n]=g;if(S.seen[n]===g){if(S.peers[m[1]])peers[m[1]]=S.peers[m[1]];continue}const o=await dec(t);R.push(o);const q=peers[m[1]]||S.peers[m[1]];peers[m[1]]=q&&q.at>o.at?q:{n:String(o.n||'').slice(0,30),at:+o.at||0}}
 for(const d in peers){const q=S.peers[d];if(q&&q.at>peers[d].at)peers[d]=q}
 if(R.length&&H.busy())return 0;if(!fix(R))return 0;
 S.seen=seen;S.peers=peers;S.etag=tag;fresh=0;await save();return 1};
const push=async()=>{for(let i=0;;i++){const{F,h}=await files();if(!Object.keys(F).length)return;try{await api('PATCH','/gists/'+C.gist,{files:F});S.f=h;await save();return}catch(e){if(e.c==='diff'&&i<2){ // 前回の送信結果を受け取り損ねたとき: 実際の置き場所の中身に合わせて送り直す
 const j=await(await api('GET','/gists/'+C.gist)).json();S.f={};for(const n in j.files||{}){const m=RX.exec(n);if(m&&m[1]===C.dev)S.f[m[2]]=''}continue}if(e.c!=='busy'||i>4)throw e;await new Promise(r=>setTimeout(r,400*(i+1)+Math.random()*600))}}};
const later=t=>{clearTimeout(tm);tm=setTimeout(sync,t)};
const sync=async()=>{if(!C||!H)return;if(run){again=1;return}run=1;clearTimeout(tm);let nx=0;try{if(!H.ready()){nx=1500;return}if(st.s!=='on')tell('sync',st.t);if(stamp())await save();const ok=await pull();stamp();await push();err=0;S.at=Date.now();if(!ok)nx=3000;tell(ok?'on':'sync')}catch(e){err++;const c=e.c||'srv';if(!e.c)console.error(e);tell(c==='net'?'wait':'err',T[c]);nx=Math.min(6e5,['auth','perm','gone','key'].includes(c)?6e5:5e3*2**Math.min(err,6))}finally{run=0;if(again){again=0;nx=nx?Math.min(nx,3000):300}later(nx||(document.hidden?3e5:4e4))}};
const CODE=/KD1\.([A-Za-z0-9_]{20,})\.([0-9a-f]{20,40})\.([A-Za-z0-9_-]{43})/,TOK=/^(github_pat_|gh[pous]_)[A-Za-z0-9_]{20,}$/;
// 貼られた文字からGitHubのカギを取り出す。空白や前後の文、「サシ」のつなぐコードにも対応。違う物なら、何が違うかを返す
const pick=s=>{s=String(s).replace(/[\s\u200b-\u200f\u2060\ufeff]/g,'');const c=/sashi1\.([A-Za-z0-9+/=]+)/.exec(s);if(c){let k='';try{k=JSON.parse(atob(c[1]))[1]||''}catch(e){}if(TOK.test(k))return k;throw E('pair')}const m=/(github_pat_|gh[pous]_)[A-Za-z0-9_]{20,}/.exec(s);if(m)return m[0];throw E(/AIza|^AQ\./.test(s)?'gem':'form')};
const code=()=>C?['KD1',C.tok,C.gist,C.key].join('.'):'';
const stop=async()=>{clearTimeout(tm);C=null;S=null;await kv('readwrite',s=>s.clear());tell('off')};
const go=async(c,mk,anew)=>{const old=[C,S];C={dev:[...crypto.getRandomValues(new Uint8Array(4))].map(x=>x.toString(16).padStart(2,'0')).join(''),at:Date.now(),...c};S=blank();try{if(mk&&!anew){ // 同じカギで始めた同期がすでにあれば、そこへ合流する。置き場所が複数あるときは、このカギで開ける方を選ぶ
  const me=await wn(C.tok),G=[];for(let p=1;p<11;p++){const l=await(await api('GET','/gists?per_page=100&page='+p)).json();G.push(...l.filter(x=>Object.keys(x.files||{}).some(n=>/^karada-key-/.test(n)||RX.test(n))));if(l.length<100)break}
  G.sort((a,b)=>a.created_at<b.created_at?-1:1);const g=G.find(x=>x.files[me])||G[0];
  if(g){const f=(await(await api('GET','/gists/'+g.id)).json()).files?.[me];if(!f)throw E('wrap');C.gist=g.id;C.key=await unwrap(C.tok,f.content);mk=0}}
 if(mk){stamp();const{F,h}=await files(1);F[await wn(C.tok)]={content:await wrap(C.tok,C.key)};const j=await(await api('POST','/gists',{description:'からだ修行伝 同期データ(暗号化ずみ)',public:false,files:F})).json();C.gist=j.id;S.f=h}else{const j=await(await api('GET','/gists/'+C.gist)).json(),N=Object.entries(j.files||{}),f=N.find(([n])=>RX.test(n));if(!f&&!N.some(([n])=>/^karada-key-/.test(n)))throw E('gone');if(f&&!f[1].truncated)await dec(f[1].content);fresh=1}await set('cfg',C);await save()}catch(e){[C,S]=old;throw e}err=0;await sync()};
window.kdSync={get on(){return!!C},get st(){return st},get info(){return C?{at:S?.at,since:C.at,peers:S?.peers||{},me:nm(),gist:C.gist}:null},code,stop,now:()=>{err=0;return sync()},touch:(k,del)=>{if(del){if(C||!H)gone(k);if(C)set('S',S)}if(C)later(2500)},
 // 期限切れのカギを新しいものに替える。同じ置き場所の同期コードでもよい
 renew:async s=>{const m=CODE.exec(s.replace(/\s/g,''));if(m&&m[2]!==C.gist)return go({tok:m[1],gist:m[2],key:m[3]});const tok=m?m[1]:pick(s);const o=C.tok;C.tok=tok;try{await api('GET','/gists/'+C.gist)}catch(e){C.tok=o;throw e}await api('PATCH','/gists/'+C.gist,{files:{[await wn(tok)]:{content:await wrap(tok,C.key)}}});C.at=Date.now();await set('cfg',C);err=0;S.etag='';return sync()},msg:e=>T[e?.c]||'つなげませんでした。もう一度試してください。',
 // 同じブラウザで動く自作アプリ(サシ・参謀)のカギ。本人がボタンを押したときだけ使う
 kin:()=>{for(const f of[()=>localStorage.getItem('sashi-github-key'),()=>JSON.parse(localStorage.getItem('sanbo-sync')||'{}')?.t])try{const v=f();if(v&&TOK.test(v))return v}catch(e){}return''},
 start:(tok,anew)=>{if(CODE.test(tok.replace(/\s/g,'')))return window.kdSync.join(tok);try{tok=pick(tok)}catch(e){return Promise.reject(e)}return go({tok,key:b64(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'')},1,anew)},
 join:c=>{const m=CODE.exec(c.replace(/\s/g,''));if(!m)return Promise.reject(E('key'));return go({tok:m[1],gist:m[2],key:m[3]})},
 host:async h=>{H=h;try{C=await get('cfg')||null;S=await get('S')||null}catch(e){C=null}if(C&&!S){S=blank();fresh=1}if(C)for(const k of dels)gone(k);dels.clear();tell(C?'sync':'off');if(C)sync()}};
document.addEventListener('visibilitychange',()=>{if(C)sync()});addEventListener('online',()=>{if(C){err=0;sync()}});addEventListener('focus',()=>{if(C&&Date.now()-(S?.at||0)>8000)sync()});
})();
