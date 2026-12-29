/* 独立版TCUの土台。Claudeの代わりに、自分のGoogleアカウントの中継係とだけ話す。
   このファイルと公開ページには、記録もカギも入っていない。カギは「つなぐ」を押した端末の中だけに残る。 */
(() => {
const L = { get(k) { try { return JSON.parse(localStorage.getItem('tcu.' + k)) } catch { return null } }, set(k, v) { try { v == null ? localStorage.removeItem('tcu.' + k) : localStorage.setItem('tcu.' + k, JSON.stringify(v)) } catch { } } };
const URLRX = /^https:\/\/script\.google\.com\/(?:a\/macros\/[\w.-]+|macros)\/s\/[\w-]{20,}\/exec$/;
const E = (code, message) => Object.assign(new Error(message || code), { code, retryable: code === 'unavailable' || code === 'upstream_error' });
const b64 = u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Tokyo';
let C = L.get('c'); if (!C || !URLRX.test(C.u) || typeof C.k !== 'string') C = null;

/* ---- 通信 ---- */
async function call(o, c = C) {
  if (!c) throw E('unavailable'); if (navigator.onLine === false) throw E('unavailable');
  let r; const a = new AbortController(), t = setTimeout(() => a.abort(), 45000);
  try { const x = await fetch(c.u, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...o, k: c.k, tz: TZ }), signal: a.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' }); r = await x.json() }
  catch { throw E('unavailable') } finally { clearTimeout(t) }
  if (!r || typeof r !== 'object') throw E('unavailable'); if (r.e) throw E(r.e, r.m); return r;
}

/* ---- 記録。手元の写しを画面に出し、裏で中継係と合わせる ---- */
const idb = new Promise((ok, no) => { const r = indexedDB.open('tcu', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) });
const kv = async (m, f) => { const d = await idb; return new Promise((ok, no) => { const t = d.transaction('kv', m), q = f(t.objectStore('kv')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error) }) };
let rev = 0, ep = '', M = new Map(), live = false, last = 0, out = [], going = null, lt = 0; const subs = new Set();
const keep = () => { clearTimeout(lt); lt = setTimeout(() => kv('readwrite', s => s.put({ rev, ep, m: [...M] }, 'mirror')).catch(() => { }), 300) };
const tell = cs => { for (const s of [...subs]) if (!cs || cs.has(s.c)) s.f() };
const coll = p => p.slice(0, p.indexOf('/'));
async function round() {
  const w = out; out = []; let r;
  try { r = await call({ op: 'sync', since: rev, ep, ch: w.map(x => [x.p, x.v]) }) } catch (e) { HOST.why = HOST.lost(e.code); if (e.code === 'upstream_error') e.code = 'unavailable'; for (const x of w) x.no(e); throw e }
  HOST.why = '';
  const cs = new Set, first = !live;
  ep = r.ep;
  if (r.reset) { /* 置き場所が空に戻っていた。手元の写しを送り直す */
    rev = r.rev; for (const [p, v] of M) if (!(p in r.d)) out.push({ p, v, ok() { }, no() { } });
  } else { if (r.full) { for (const p of M.keys()) if (!(p in r.d)) { cs.add(coll(p)); M.delete(p) } } rev = r.rev }
  for (const [p, v] of Object.entries(r.d || {})) { if (JSON.stringify(M.get(p) ?? null) === JSON.stringify(v)) continue; cs.add(coll(p)); v === null ? M.delete(p) : M.set(p, v) }
  live = true; last = Date.now(); for (const x of w) x.ok(); if (cs.size || first) keep(); tell(first ? null : cs);
}
function sync() { if (!going) going = (async () => { await new Promise(r => setTimeout(r, 60)); do await round(); while (out.length) })().finally(() => { going = null; if (out.length) sync().catch(() => { }) }); return going }
const set = (p, v) => new Promise((ok, no) => { out.push({ p, v, ok, no }); sync().catch(() => { }) });
const cp = o => JSON.parse(JSON.stringify(o));
const snap = (id, v) => ({ id, exists: v !== undefined, data: () => v === undefined ? undefined : cp(v), metadata: { fromCache: !live } });
const TEST = { '==': (a, b) => a === b, '>=': (a, b) => a !== undefined && a >= b, '<': (a, b) => a !== undefined && a < b };
function query(c, f) {
  const run = () => { const docs = []; for (const [p, v] of M) if (coll(p) === c && f.every(([a, o, b]) => TEST[o](v[a], b))) docs.push(snap(p.slice(c.length + 1), v)); return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache: !live } } };
  return { where: (a, o, b) => query(c, [...f, [a, o, b]]), async get() { if (Date.now() - last > 5000) try { await sync() } catch { return { ...run(), metadata: { fromCache: true } } } return run() }, onSnapshot(n) { const s = { c, f: () => n(run()) }; subs.add(s); if (M.size || live) setTimeout(s.f); return () => subs.delete(s) } }
}
const db = { collection(path) { const c = path.split('/').pop(); return { ...query(c, []), doc: id => ({ set: v => set(c + '/' + id, cp(v)), delete: () => set(c + '/' + id, null), async get() { return snap(id, M.get(c + '/' + id)) }, onSnapshot(n) { const s = { c, f: () => n(snap(id, M.get(c + '/' + id))) }; subs.add(s); if (M.size || live) setTimeout(s.f); return () => subs.delete(s) } }) } } };
const boot = C ? kv('readonly', s => s.get('mirror')).then(x => { if (x) { rev = x.rev; ep = x.ep; M = new Map(x.m) } }).catch(() => { }) : null;
if (C) {
  setInterval(() => { if (!document.hidden) sync().catch(() => { }) }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync().catch(() => { }) });
}

/* ---- カレンダーとTodoist ---- */
const mcp = { async callTool(server, tool, inp) {
  const cal = server === 'Google Calendar'; if (cal && tool === 'list_events') inp = { ...inp, startTime: new Date(inp.startTime).toISOString(), endTime: new Date(inp.endTime).toISOString() };
  return { payload: (await call({ op: cal ? 'cal' : 'td', tool, inp })).p } } };

/* ---- ファイル保存 ---- */
const downloads = { async save({ filename, data }) {
  const f = new File([data], filename, { type: 'application/octet-stream' });
  if (/iPhone|iPad/.test(navigator.userAgent) && navigator.canShare?.({ files: [f] })) return navigator.share({ files: [f] });
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) } };

window.claude = { use: async n => { if (n === 'downloads') return downloads; if (!C) return null; await boot; if (n === 'db') { sync().catch(() => { }); return db } return { user: { id: async () => 'me' }, mcp }[n] || null } };

/* ---- 接続の画面 ---- */
const $ = s => document.querySelector(s), html = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let msg = '', td = L.get('td') === true;
const say = t => { msg = t; const e = $('#h-msg'); if (e) e.textContent = t };
const codeOf = c => 'TCU1.' + b64(new TextEncoder().encode(JSON.stringify(c)));
const read = s => { const m = /TCU1\.([\w-]+)/.exec(s); if (!m) return null; try { const c = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0)))); return URLRX.test(c.u) && typeof c.k === 'string' && c.k.length >= 40 ? { u: c.u, k: c.k } : null } catch { return null } };
const btn = (a, t, p) => `<button type="button" class="btn${p ? ' p' : ''}" data-h="${a}">${t}</button>`;
const HOST = {
  why: '',
  lost: c => c === 'denied' ? 'カギが合わない。設定の「接続」でつなぎ直す' : c === 'needs_reauth' ? 'Google側の許可が切れている。中継係を開いて許可し直す' : '',
  panel: () => C ? `<p>この端末は接続済み。記録・カレンダーは自分のGoogleアカウント経由で同期する。</p>
  <div class="fd"><label for="h-td">Todoist ${td ? '接続済み' : '未接続'}</label><div class="inl"><input id="h-td" type="password" autocomplete="off" placeholder="APIトークンを貼る"><button type="button" class="btn" data-h="td">${td ? '入れ替える' : 'つなぐ'}</button></div><p class="hint">Todoistの設定 → 連携機能 → 開発者 にあるAPIトークン。端末には残さず、中継係だけが持つ。</p></div>
  <details><summary>別の端末をつなぐ</summary><p class="hint">接続コードは、記録を全て開けるカギ。自分の端末以外に送らない。</p><ol><li>${btn('code', '接続コードをコピー')}</li><li>もう1台でTCUを開き、設定の「接続」に貼る</li><li>iPhoneは、先にホーム画面へ追加し、そのアイコンから開いて貼る</li></ol></details>
  <details><summary>記録の引き継ぎと控え</summary><div class="chips">${btn('out', '記録を書き出す')}<label class="btn">引き継ぎファイルを読み込む<input type="file" id="h-in" accept=".json,application/json" hidden></label></div><p class="hint">書き出したファイルには記録が全て入る。人に送らない。</p></details>
  <details><summary>この端末の接続を切る</summary><p class="hint">この端末から、カギと記録の写しを消す。Google側の記録は残る。</p>${btn('off', '接続を切って写しを消す')}</details><p class="hint" id="h-msg" role="status">${html(msg)}</p>`
  : `<p><b>まだ接続していない。</b>記録はこの端末だけに残る。</p>
  <div class="fd"><label for="h-code">接続コード</label><div class="inl"><input id="h-code" type="password" autocomplete="off" placeholder="TCU1. で始まるコードを貼る">${btn('join', 'つなぐ', 1)}</div></div>
  <details><summary>最初の1台を準備する(PCで約10分・1回だけ)</summary><ol>
  <li><a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener">Google Apps Scriptを開く</a>。いつも使うGoogleアカウントで入る</li>
  <li>左の歯車「プロジェクトの設定」で「appsscript.jsonマニフェスト ファイルをエディタで表示する」を入れる</li>
  <li>エディタに戻り、appsscript.jsonの中身を全て消して貼る ${btn('mani', '設定をコピー')}</li>
  <li>コード.gsの中身を全て消して貼り、保存する ${btn('relay', '中継係をコピー')}</li>
  <li>右上の「デプロイ」→「新しいデプロイ」→ 歯車から「ウェブアプリ」。実行は「自分」、アクセスは「全員」。カギのない相手には何も返さない</li>
  <li>「デプロイ」を押し、自分のアカウントで許可する。「確認されていない」と出たら、自分で貼ったプログラムなので「詳細」から進む</li>
  <li>出てきたウェブアプリのURLを貼る<div class="inl"><input id="h-url" inputmode="url" autocomplete="off" placeholder="https://script.google.com/…/exec">${btn('first', 'つなぐ', 1)}</div></li></ol></details><p class="hint" id="h-msg" role="status">${html(msg)}</p>`,
};
async function sha(s) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('') }
async function join(c) {
  say('接続を確認中'); try { const r = await call({ op: 'hello' }, c); L.set('c', c); L.set('td', r.td); L.set('pk', null); location.reload() }
  catch (e) { say(e.code === 'denied' ? 'カギが合わない。中継係を貼り直した場合は、デプロイもやり直す。' : e.code === 'unavailable' ? '中継係に届かない。URLと、アクセスが「全員」になっているかを確認する。' : 'Googleの許可が足りない。appsscript.jsonを貼ってからデプロイし直す。') }
}
const H = {
  mani: async () => { await navigator.clipboard.writeText(await (await fetch('appsscript.txt')).text()); say('設定をコピーした。') },
  relay: async () => { let k = L.get('pk'); if (!k) { k = b64(crypto.getRandomValues(new Uint8Array(32))); L.set('pk', k) } await navigator.clipboard.writeText((await (await fetch('relay.txt')).text()).replace('%%HASH%%', await sha(k))); say('中継係をコピーした。URLを貼るまで、この画面のブラウザを変えない。') },
  first: () => { const u = $('#h-url').value.trim(), k = L.get('pk'); if (!URLRX.test(u)) return say('URLが違う。https://script.google.com/ で始まり /exec で終わるものを貼る。'); if (!k) return say('先に「中継係をコピー」を押して、貼り付ける。'); return join({ u, k }) },
  join: () => { const c = read($('#h-code').value); return c ? join(c) : say('接続コードの形が違う。もう一度コピーして貼る。') },
  code: async () => { await navigator.clipboard.writeText(codeOf(C)); say('接続コードをコピーした。自分の端末以外には貼らない。') },
  td: async () => { const v = $('#h-td').value.trim(); if (!v) return; say('Todoistを確認中'); try { const r = await call({ op: 'token', v }); L.set('td', r.td); location.reload() } catch (e) { say(e.code === 'needs_reauth' ? 'トークンが違う。コピーし直す。' : 'Todoistに届かなかった。もう一度押す。') } },
  out: async () => { try { await sync() } catch { } const o = {}; for (const [p, v] of M) o[p] = v; await downloads.save({ filename: 'TCU記録.json', data: JSON.stringify({ tcu: 1, d: o }) }) },
  off: async () => { if (out.length || Object.keys(JSON.parse(localStorage.getItem('dd.q') || '{}')).length) return say('まだ送っていない記録がある。電波のある所で同期してから切る。'); for (const k of Object.keys(localStorage)) if (/^(tcu|dd)\./.test(k)) localStorage.removeItem(k); await kv('readwrite', s => s.delete('mirror')); location.reload() },
};
document.addEventListener('click', e => { const b = e.target.closest?.('[data-h]'); if (b) Promise.resolve(H[b.dataset.h]()).catch(x => { if (x?.name !== 'AbortError') say('できなかった。もう一度押す。') }) });
document.addEventListener('change', async e => {
  if (e.target.id !== 'h-in') return; const f = e.target.files[0]; if (!f) return;
  try { const j = JSON.parse(await f.text()); e.target.value = ''; if (j.tcu !== 1 || !j.d) throw 0; const a = Object.entries(j.d).filter(([p, v]) => /^(tasks|routines|days|notes|meta)\/[\w.-]{1,80}$/.test(p) && v && typeof v === 'object'); await sync();
    /* 既に新しい記録があるものは上書きしない。二度読み込んでも増えない */
    const w = a.filter(([p]) => !M.has(p) || p === 'meta/settings'); say(`${w.length}件を読み込み中`); for (let i = 0; i < w.length; i += 300) await Promise.all(w.slice(i, i + 300).map(([p, v]) => set(p, v))); say(`${w.length}件を読み込んだ。${a.length - w.length ? `既にある${a.length - w.length}件はそのまま。` : ''}`) }
  catch { say('読み込めなかった。引き継ぎファイルか確認する。') } });
window.HOST = HOST;

/* ---- オフラインで開き、新しい版は次に画面へ戻った時に入れ替える ---- */
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const had = !!navigator.serviceWorker.controller; let due = false; navigator.serviceWorker.register('sw.js').catch(() => { });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) due = true }); document.addEventListener('visibilitychange', () => { if (due && document.hidden) location.reload() });
}
})();
