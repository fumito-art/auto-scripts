// 記録の同期。端末ごとに増えた分(n)と、項目ごとの最新の値(r)を持つ。
// どの端末のものを、どの順に、何度混ぜても同じ答えになるので、2台で別々に進めても消えず、二重にも数えない。
const Merge = (() => {
  const GR = { S: 3, A: 2, B: 1 }, J = JSON.stringify, CAP = { log: 40, pen: 60, ex: 150, hist: 400 }, KEEP = ['arm', 'hist', 'log', 'pen', 'ex', 'oid', 'rank', 'arena', 'best', 'intro', 'exam', 'bak', 'made', 'day', 'cs']; // 消えたことにはしない項目
  const fresh = (e = 0) => ({ v: 1, e, n: {}, r: {} });
  // 進んだ方を残す項目。ここにないものは、後から変えた方を残す
  const weight = (p, v) => { if (v == null) return null; switch (p.split('.')[0]) { case 'rank': case 'arena': case 'best': case 'intro': case 'exam': case 'bak': return [v]; case 'day': return v; case 'cs': return [GR[v.grade] || 0, v.n || 0]; case 'today': return [v.d, v.done ? 1 : 0, v.i || 0, v.sub || 0, v.more ? 1 : 0] } return null };
  const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  function better(p, a, b) {
    if (!a || !b) return a || b; if (p === 'made' && a[2] !== b[2]) return a[2] < b[2] ? a : b;
    const x = a[2] == null ? null : weight(p, a[2]), y = b[2] == null ? null : weight(p, b[2]);
    if (x && y) { for (let i = 0; i < x.length; i++) { const c = cmp(x[i] ?? 0, y[i] ?? 0); if (c) return c > 0 ? a : b } } else if (x || y) return x ? a : b;
    return (cmp(a[0], b[0]) || cmp(a[1], b[1]) || cmp(J(a[2]), J(b[2]))) >= 0 ? a : b;
  }
  function prune(M) { for (const h in CAP) { const k = Object.keys(M.r).filter(p => p.startsWith(h + '.')); if (k.length > CAP[h]) k.sort((a, b) => cmp(M.r[b][0], M.r[a][0]) || cmp(b, a)).slice(CAP[h]).forEach(p => delete M.r[p]) } return M }
  function merge(A, B) {
    if (!A || !B) return A || B; if (A.e !== B.e) return A.e > B.e ? A : B; // 控えから戻すと世代が上がり、その内容が勝つ
    const M = { v: 1, e: A.e, n: { ...A.n }, r: { ...A.r } }; for (const d in B.n) if (!M.n[d] || B.n[d].q > M.n[d].q) M.n[d] = B.n[d]; for (const p in B.r) M.r[p] = better(p, M.r[p], B.r[p]); return prune(M);
  }
  const str = M => J([M.e, Object.keys(M.n).sort().map(d => [d, Object.keys(M.n[d]).sort().map(k => [k, M.n[d][k]])]), Object.keys(M.r).sort().map(p => [p, M.r[p]])]);
  const hash = s => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = a * 33 ^ c; b = b * 31 ^ c } return (a >>> 0).toString(36) + (b >>> 0).toString(36) };

  // 記録(S)を、足し算できる数(c)と、項目(r)にほどく。順番は [道, 値, 並び]
  function flat(S) {
    const c = { xp: S.xp, perfect: S.perfect, fieldN: S.fieldN }, r = {}, ord = {}, put = (p, v, o) => { if (v !== undefined && v !== null) { r[p] = v; if (o) ord[p] = o } };
    for (const k in S.sk) c['sk.' + k] = Math.round(S.sk[k] * 10); for (const d in S.days) { const x = S.days[d]; if (x.xp) c['d.' + d] = x.xp; if (x.done) put('day.' + d, [1, x.p || 0]) }
    for (const [h, m] of [['rev', S.rev], ['seen', S.seen], ['cs', S.cs], ['tro', S.tro], ['used', S.used]]) for (const k in m) put(h + '.' + k, m[k]);
    for (const k of ['rank', 'arena', 'best', 'intro']) if (S[k]) put(k, S[k]); for (const k of ['exam', 'bak', 'made']) if (S[k]) put(k, S[k]); for (const k of ['field', 'today', 'draft', 'nm']) put(k, S[k]);
    S.arms.forEach((a, i) => put('arm.' + a, 1, i)); const seen = {}; S.hist.forEach((h, i) => { const n = seen[h[0]] = (seen[h[0]] ?? -1) + 1; put(`hist.${h[0]}#${n}`, h, i) });
    S.logs.forEach((l, i) => put('log.' + hash(J([l.d, l.n, l.s, l.g])), l, -i)); S.pens.forEach((l, i) => put('pen.' + hash(J([l.d, l.q, l.a])), l, -i)); S.extra.forEach((q, i) => put('ex.' + q.id, q, i));
    return { c, r, ord };
  }
  const plus = (d, n) => { const [y, m, x] = d.split('-').map(Number), t = new Date(Date.UTC(y, m - 1, x + n)); return t.toISOString().slice(0, 10) }, gap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  // 混ぜたものから、記録を組み直す。連続出動と守り札は、出動した日から数え直す
  function view(M, blank, today) {
    const S = blank(), sum = {}, L = { arm: [], hist: [], log: [], pen: [], ex: [], oid: [] }, copy = v => v && typeof v === 'object' ? JSON.parse(J(v)) : v;
    for (const d in M.n) for (const k in M.n[d]) if (k !== 'q') sum[k] = (sum[k] || 0) + M.n[d][k];
    S.xp = sum.xp || 0; S.perfect = sum.perfect || 0; S.fieldN = sum.fieldN || 0; for (const k in S.sk) S.sk[k] = Math.max(50, Math.min(990, 350 + (sum['sk.' + k] || 0))) / 10; for (const k in sum) if (k.startsWith('d.')) S.days[k.slice(2)] = { xp: sum[k] };
    for (const p in M.r) { const [t, , v] = M.r[p], i = p.indexOf('.'), h = i < 0 ? p : p.slice(0, i), k = p.slice(i + 1); if (v == null) continue; if (h === 'day') Object.assign(S.days[k] ||= { xp: 0 }, { done: 1, p: v[1] }); else if (L[h]) L[h].push([t, k, copy(v)]); else if (i < 0) S[p] = copy(v); else S[h][k] = copy(v) }
    const up = (a, b) => cmp(a[0], b[0]) || cmp(a[1], b[1]); S.arms = L.arm.sort(up).map(x => x[1]); S.hist = L.hist.sort((a, b) => cmp(a[2][0], b[2][0]) || up(a, b)).map(x => x[2]); S.logs = L.log.sort(up).reverse().map(x => x[2]); S.pens = L.pen.sort(up).reverse().map(x => x[2]); S.extra = L.ex.sort(up).map(x => x[2]); if (L.oid.length) S.oid = L.oid.map(x => x[1]).sort()[0];
    let last = '', st = 0, w = 0; const miss = d => { const g = last ? gap(last, d) - 1 : 0; if (g > 0 && st) { if (g <= w) w -= g; else st = 0 } return g > 0 };
    for (const d of Object.keys(S.days).filter(d => S.days[d].done).sort()) { miss(d); st++; last = d; S.best = Math.max(S.best, st); if (st % 7 === 0) w = Math.min(2, w + 1) }
    if (last && today && miss(today) && st) last = plus(today, -1); S.last = last; S.streak = st; S.ward = w; return S;
  }
  // 記録の変化を、この端末の分として書き足す
  function absorb(M, S, dev, blank, now = Date.now()) {
    const F = flat(S), G = flat(view(M, blank)), mine = { ...(M.n[dev] || { q: 0 }) }; let ch = 0, t = now; for (const p in M.r) if (M.r[p][0] >= t) t = Math.floor(M.r[p][0]) + 1;
    for (const k of new Set([...Object.keys(F.c), ...Object.keys(G.c)])) { const d = (F.c[k] || 0) - (G.c[k] || 0); if (d) { mine[k] = (mine[k] || 0) + d; ch = 1 } } const n = ch ? { ...M.n, [dev]: { ...mine, q: mine.q + 1 } } : M.n, r = { ...M.r };
    for (const p of new Set([...Object.keys(F.r), ...Object.keys(G.r)])) { const a = F.r[p] ?? null, b = G.r[p] ?? null; if (J(a) === J(b) || a === null && KEEP.includes(p.split('.')[0])) continue; const x = a !== null && weight(p, a) && b !== null && better(p, [0, '', a], [0, '', b]); if (x && x[2] === b) continue; r[p] = better(p, r[p], [t + (F.ord[p] || 0) / 1000, dev, a === null ? null : JSON.parse(J(a))]); ch = 1 }
    if (S.oid && !r['oid.' + S.oid]) { r['oid.' + S.oid] = [t, dev, 1]; ch = 1 } return ch ? prune({ v: 1, e: M.e, n, r }) : M;
  }
  // 初めてつなぐ時。R=置き場の記録、M/S=この端末の記録
  function join(R, M, S, dev, blank) {
    if (!R) return M; if (R.n[dev]) return merge(M, R); // 前につないだことがある
    const V = view(R, blank); if (!S.intro && !S.xp) return R; // この端末は、まだ始めていない
    if (R.r['oid.' + S.oid]) return S.xp > V.xp ? absorb(R, S, dev, blank) : R; // 控えから写した同じ記録。進んでいる方を使う
    const mine = { ...M.n[dev] }; if (V.intro) for (const k in S.sk) mine['sk.' + k] = S.xp > V.xp ? Math.round((S.sk[k] - V.sk[k]) * 10) : 0; mine.q = (mine.q || 0) + 1; // 別々に始めた2つは足す。力の値だけは、多く解いた方に合わせる
    return merge({ ...M, e: R.e, n: { ...M.n, [dev]: mine } }, R);
  }
  const ok = M => M && M.v === 1 && typeof M.e === 'number' && M.n && M.r && typeof M.n === 'object' && typeof M.r === 'object';
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s) };
  const enc = async M => b64(new Uint8Array(await new Response(new Blob([J(M)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()));
  const dec = async z => { try { const M = JSON.parse(await new Response(new Blob([Uint8Array.from(atob(z), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).text()); return ok(M) ? M : null } catch { return null } };
  return { fresh, merge, view, absorb, join, str, ok, enc, dec };
})();

// 置き場その1: 自分のGitHub(Gist)。鍵は、この端末の中だけに置く
const Hub = (() => {
  const K = 'sanbo-sync', F = 'sanbo-sync.json', API = 'https://api.github.com', DESC = '参謀 一日一案件の記録(アプリが自動で書き換える。消すと同期が止まる)'; let C = null, et = '';
  try { C = JSON.parse(localStorage.getItem(K)) } catch { }
  const fail = (code, say) => Object.assign(new Error(code), { code, say }), keep = c => { C = c; try { c ? localStorage.setItem(K, JSON.stringify(c)) : localStorage.removeItem(K) } catch { } };
  async function api(p, o = {}, t = C?.t) {
    const c = new AbortController(), w = setTimeout(() => c.abort(), 20000); let r;
    try { r = await fetch(API + p, { cache: 'no-store', ...o, signal: c.signal, headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + t, ...o.headers } }) } catch { throw fail('net', 'GitHubに届かない。電波を確かめる。') } finally { clearTimeout(w) }
    if (r.ok || r.status === 304) return r; if (r.status === 401) throw fail('key', '鍵が正しくないか、期限が切れている。作り直して、もう一度貼る。');
    if (r.status === 429 || r.status === 403 && (r.headers.get('retry-after') || r.headers.get('x-ratelimit-remaining') === '0') || r.status >= 500) throw fail('busy', 'GitHubが混み合っている。少し待つ。');
    if (r.status === 403) throw fail('scope', 'この鍵では、記録を置けない。「gist」に印を付けて、作り直す。'); if (r.status === 404) throw fail('gone', '置き場が見つからない。'); throw fail('http', 'GitHubが受け取らなかった。少し待って、もう一度。');
  }
  async function find(t) { const hit = []; for (let p = 1; p < 6; p++) { const a = await (await api(`/gists?per_page=100&page=${p}`, {}, t)).json(); hit.push(...a.filter(g => g.files?.[F])); if (a.length < 100) break } return hit.sort((a, b) => a.created_at < b.created_at ? -1 : 1)[0]?.id || '' }
  const H = {
    name: 'GitHub', get on() { return !!C?.t }, get who() { return C?.who || '' }, get key() { return C?.t || '' },
    async check(t) { // 鍵を確かめる
      t = t.trim(); if (t.startsWith('sashi1.')) try { t = String(JSON.parse(atob(t.slice(7)))[1] || '') } catch { t = '' } // 「サシ」のつなぐコードには、同じ鍵が入っている
      if (!/^(gh[a-z]_|github_pat_)\w{16,}$/.test(t)) throw fail('form', '鍵は「ghp_」で始まる長い文字だ。コピーし直して、もう一度貼る。'); const r = await api('/user', {}, t), u = await r.json(), s = r.headers.get('x-oauth-scopes'); if (t.startsWith('ghp_') && s != null && !/\bgist\b/.test(s)) throw fail('scope', 'この鍵では、記録を置けない。「gist」に印を付けて、作り直す。'); et = ''; return { t, who: String(u.login || ''), id: await find(t) };
    },
    get kin() { try { return localStorage.getItem('sashi-github-key') || '' } catch { return '' } }, // 同じブラウザの「サシ」で、もう作ってある鍵
    use: keep, forget() { et = ''; keep(null) },
    async pull() { // undefined=前と同じ、null=まだ何もない
      let r; for (let k = 0; k < 2 && !r; k++) { // 置き場が消えていたら、もう1台が作り直したものを探す
        if (!C.id) { const id = await find(); if (!id) return null; keep({ ...C, id }); et = '' } try { r = await api('/gists/' + C.id, et ? { headers: { 'If-None-Match': et } } : {}) } catch (e) { if (e.code !== 'gone') throw e; et = ''; keep({ ...C, id: '' }) } } if (!r) return null;
      if (r.status === 304) return; const g = await r.json(), f = g.files?.[F]; et = r.headers.get('etag') || ''; if (!f || f.truncated) return null; let z = ''; try { z = JSON.parse(f.content).z } catch { } return Merge.dec(z || '');
    },
    async push(z, last) { // last=閉じる直前。返事を待たずに送る
      const b = JSON.stringify({ ...(C.id ? {} : { public: false }), description: DESC, files: { [F]: { content: JSON.stringify({ app: 'sanbo', at: new Date().toISOString(), z }) } } }), o = { headers: { 'Content-Type': 'application/json' }, body: b, keepalive: !!last && b.length < 60000 }; et = '';
      if (C.id) try { await api('/gists/' + C.id, { ...o, method: 'PATCH' }); return } catch (e) { if (e.code !== 'gone') throw e; keep({ ...C, id: '' }); return H.push(z, last) }
      try { const g = await (await api('/gists', { ...o, method: 'POST' })).json(); keep({ ...C, id: g.id }) } catch (e) { throw e.code === 'gone' ? fail('scope', 'この鍵では、記録を置けない。「gist」に印を付けて、作り直す。') : e }
    } };
  return H;
})();

// 置き場その2: Claudeの中で開いた時は、Claudeのアカウントの記録
const Desk = { on: false, name: 'Claude', live: true, ref: null, got: 0, next: undefined, wake: null,
  async open() {
    const lim = (p, ms) => Promise.race([p, new Promise((_, n) => setTimeout(() => n(Error('timeout')), ms))]); let db, user; try { [db, user] = await lim(Promise.all([window.claude?.use?.('db'), window.claude?.use?.('user')]), 20000) } catch { } if (!db || !user) return false;
    const id = await lim(user.id(), 10000); if (!id) return false; Desk.ref = db.doc('data/users/' + id + '/main'); Desk.on = true;
    Desk.ref.onSnapshot(async s => { if (s.metadata?.fromCache) return; const d = s.exists ? s.data() : null; Desk.next = d ? { doc: d.z ? await Merge.dec(d.z) : null, old: d.s ? JSON.parse(JSON.stringify(d.s)) : null } : { doc: null }; Desk.got = 1; Desk.wake?.() }, () => { Desk.on = false; Desk.wake?.() }); return true;
  },
  async pull() { if (!Desk.got) throw Object.assign(new Error('wait'), { code: 'net', say: '記録の置き場に、まだ届かない。' }); const n = Desk.next; Desk.next = undefined; if (!n) return; if (n.old) Desk.legacy = n.old; return n.doc },
  async push(z) { await Desk.ref.set({ z, at: Date.now() }) } };
if (typeof module !== 'undefined') module.exports = { Merge };
