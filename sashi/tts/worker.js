// 端末の中だけで日本語を読み上げる声。通信も回数の上限もいらない。画面が止まらないよう、別の作業場(Worker)で動かす。
// 声の部品は Supertonic 3 (Supertone Inc., OpenRAIL-M)。初回だけ、版を固定した配布元から受け取り、指紋(SHA-256)を確かめて端末に保存する。
import * as ort from './ort-1.31.1/ort.wasm.min.mjs';
// 音声エンジンは、起動時に4GBの共有メモリを予約する作りになっている。iPhoneはこれを断るので、必要な分だけに小さくして頼む
const MEM = WebAssembly.Memory; let room = 0;
WebAssembly.Memory = function (d) {
  if (!d.shared || d.maximum < 16384) return new MEM(d);
  let e; for (const m of [8192, 7168, 6144, 5120]) try { const x = new MEM({ ...d, maximum: m }); room = m / 16; self.__mem = x; return x } catch (x) { e = x } throw e;
};
ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = new URL('./ort-1.31.1/', import.meta.url).href; ort.env.logLevel = 'error';
const STORE = 'sashi-tts', P = (p, a) => a.map(n => p + '/c/00' + n + '.js'), A = '@3sln/donki-lle-voice-multi@0.1.1', B = '@3sln/donki-lle-voice-multi-2@0.1.1', C = '@3sln/donki-lle-voice-multi-3@0.1.1';
const FILES = {
  dp: [3700147, 'c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db', P(A, [0])],
  te: [36416150, 'c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff', P(A, [1, 2, 3, 4])],
  ve: [78400833, '20cd86fa5c6effedfda0e7cffe5b0569ca401c440a0c3a1d72bf39286c0db3fd', [...P(A, [5, 6, 7]), ...P(B, [0, 1, 2, 3, 4, 5])]],
  vo: [25991073, 'e923d60f53f95eb1ce235f1dc33ec56d9c057823c96fa6f8acf98f32b0da6152', [...P(B, [6, 7]), ...P(C, [0])]],
  ix: [262144, '8402ca48e5189a8950138580b0fff64db6f072f24ac07cd54ba8b2fbb9883b30', P(C, [2])],
  st: [517168, '67d5209b0ee8ce6c74105ffbe12fe6a7628aea3b4ba2fcb308a4a67938a93ce8', P(C, [3])],
};
const TOTAL = Object.values(FILES).reduce((n, f) => n + f[0], 0), key = k => './tts-file/' + k + '-' + FILES[k][1].slice(0, 12);
const post = (m, t) => self.postMessage(m, t || []);
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
function b64(s) { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s); const n = s.length, out = new Uint8Array((n >> 2) * 3 - (s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0)); let o = 0; for (let i = 0; i < n; i += 1048576) { const r = atob(s.slice(i, i + 1048576)); for (let j = 0; j < r.length; j++) out[o++] = r.charCodeAt(j) } return out }
async function has() { const c = await caches.open(STORE); for (const k in FILES) if (!await c.match(key(k))) return false; return true }
async function download(base) {
  const c = await caches.open(STORE); let done = 0;
  for (const k in FILES) {
    const [size, sha, parts] = FILES[k]; if (await c.match(key(k))) { done += size; post({ t: 'get', done, all: TOTAL }); continue }
    const buf = new Uint8Array(size); let at = 0;
    for (const p of parts) {
      let bin; for (let n = 0; ; n++) { try { const r = await fetch(base + p); if (!r.ok) throw Error('HTTP ' + r.status); const s = await r.text(), i = s.indexOf('"') + 1; bin = b64(s.slice(i, s.indexOf('"', i))); break } catch (e) { if (n > 2) throw e; await new Promise(r => setTimeout(r, 1500 * (n + 1))) } }
      buf.set(bin, at); at += bin.length; done += bin.length; post({ t: 'get', done, all: TOTAL });
    }
    if (hex(await crypto.subtle.digest('SHA-256', buf)) !== sha) throw Error('届いた部品が正しくない'); await c.put(key(k), new Response(buf));
  }
}
let S = null, IX, TTL, DP, loading = null;
const read = async k => { const r = await (await caches.open(STORE)).match(key(k)); if (!r) throw Error('none'); return r.arrayBuffer() };
const load = () => loading ||= (async () => {
  IX = new Int32Array(await read('ix')); const st = new Float32Array((await read('st')).slice(48)); TTL = st.subarray(0, 128000); DP = st.subarray(128000);
  const o = { executionProviders: ['wasm'], graphOptimizationLevel: 'all', enableCpuMemArena: false, enableMemPattern: false }, s = {}; for (const k of ['ve', 'te', 'vo', 'dp']) s[k] = await ort.InferenceSession.create(new Uint8Array(await read(k)), o); S = s;
})().catch(e => { loading = null; throw e });
// 読み間違えやすい語は、かなにしてから渡す
const YOMI = [["断る","ことわる"],["だし巻き","だしまき"],["小・中・大の","しょう、ちゅう、だいの"],["断った","ことわった"],["断って","ことわって"],["日高","ひだか"],["かなり辛い","かなりからい"],["三冊目","さんさつめ"],["何分","なんぷん"],["五分だけ","ごふんだけ"],["一件目","いっけんめ"],["二件目","にけんめ"],["三十分","さんじゅっぷん"],["一名","いちめい"],["五つ","いつつ"],["何の話","なんのはなし"],["何だ","なんだ"],["注文先","ちゅうもんさき"],["何から","なにから"],["誤字","ごじ"],["郡司","ぐんじ"],["飲み代","のみだい"],["日付","ひづけ"],["力不足","ちからぶそく"],["役不足","やくぶそく"],["三行目","さんぎょうめ"],["何て呼","なんてよ"],["言い訳","いいわけ"],["一枚目","いちまいめ"],["逆さ","さかさ"],["熊谷","くまがい"],["大河内","おおこうち"],["桜庭","さくらば"],["九条","くじょう"],["一ノ瀬","いちのせ"],["田所","たどころ"],["佐伯","さえき"],["神崎","かんざき"],["藤原","ふじわら"],["水野","みずの"],["高瀬","たかせ"],["白石","しらいし"],["黒田","くろだ"],["良い方","いいほう"],["悪い方","わるいほう"],["の方が","のほうが"],["その方","そのほう"],["の方","のかた"],["ような方","ようなかた"],["した方の","したかたの"],["やり方","やりかた"],["取り方","とりかた"],["話し方","はなしかた"],["御社","おんしゃ"],["弊社","へいしゃ"],["一位","いちい"],["二位","にい"],["三位","さんい"],["四位","よんい"],["二か月後","にかげつご"],["三か月後","さんかげつご"],["か月後","かげつご"],["単刀直入","たんとうちょくにゅう"],["五分あり","ごふんあり"],["伺いま","うかがいま"],["伺って","うかがって"],["一か月","いっかげつ"],["二か月","にかげつ"],["三か月","さんかげつ"],["か月","かげつ"],["慰め","なぐさめ"],["良心的","りょうしんてき"],["九回","きゅうかい"],["一日","いちにち"],["本部","ほんぶ"],["本国","ほんごく"],["何しに","なにしに"],["何見","なにみ"],["空いて","あいて"],["空いちゃ","あいちゃ"],["入る気","はいるき"],["下手","へた"],["明日","あした"],["昨日","きのう"],["今日","きょう"],["端数","はすう"],["懐かしい","なつかしい"],["朝っぱら","あさっぱら"],["俺","おれ"],["勝て","かて"],["連中","れんちゅう"],["腫れ物","はれもの"],["議事録","ぎじろく"]];
function clean(t) { for (const [a, b] of YOMI) t = t.replaceAll(a, b); return t.replace(/[\s　]*…+/g, '、').replace(/(^|[?!？！。])、+/g, '$1').replace(/[「」『』()（）]/g, '').trim() }
// 最初の一文が早く鳴るよう、文ごとに分けて作る
function split(t) { const a = t.match(/[^。!?！？]+[。!?！？]*/g) || [t], o = []; for (const x of a) o.length && (o.at(-1).length < 9 || x.length < 6) ? o[o.length - 1] += x : o.push(x); const f = o[0] || '', c = f.indexOf('、', 5); if (f.length > 16 && c > 0 && c < 20 && f.length - c > 5) o.splice(0, 1, f.slice(0, c + 1), f.slice(c + 1)); return o.map(x => x.trim()).filter(Boolean) }
const T = (type, d, dims) => new ort.Tensor(type, d, dims);
function noise(n, seed) { let a = seed >>> 0; const r = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }, o = new Float32Array(n); for (let i = 0; i < n; i += 2) { const u = Math.sqrt(-2 * Math.log(r() + 1e-9)), v = 6.283185307 * r(); o[i] = u * Math.cos(v); if (i + 1 < n) o[i + 1] = u * Math.sin(v) } return o }
function style(mix) { let w = 0; for (const k in mix) w += mix[k]; const a = new Float32Array(12800), b = new Float32Array(128); for (const k in mix) { const f = mix[k] / w; for (let i = 0; i < 12800; i++) a[i] += TTL[k * 12800 + i] * f; for (let i = 0; i < 128; i++) b[i] += DP[k * 128 + i] * f } return [T('float32', a, [1, 50, 256]), T('float32', b, [1, 8, 16])] }
async function speak(text, [mix, pitch, speed], steps, id, live) {
  const [ttl, sdp] = style(mix);
  for (const part of split(clean(text))) {
    if (!live()) return; const ids = [...('<ja>' + (/[.!?。、,！？]$/.test(part) ? part : part + '。') + '</ja>').normalize('NFKD')].map(c => IX[c.charCodeAt(0)] ?? -1).filter(x => x >= 0), n = ids.length;
    const tid = T('int64', BigInt64Array.from(ids, BigInt), [1, n]), tm = T('float32', new Float32Array(n).fill(1), [1, 1, n]);
    const dur = (await S.dp.run({ text_ids: tid, style_dp: sdp, text_mask: tm })).duration.data[0] / (speed / pitch) + .15, len = Math.floor(dur * 44100), L = Math.ceil(len / 3072);
    const emb = (await S.te.run({ text_ids: tid, style_ttl: ttl, text_mask: tm })).text_emb, lm = T('float32', new Float32Array(L).fill(1), [1, 1, L]), tot = T('float32', new Float32Array([steps]), [1]); let x = T('float32', noise(144 * L, 7), [1, 144, L]);
    for (let i = 0; i < steps; i++) { if (!live()) return; x = (await S.ve.run({ noisy_latent: x, text_emb: emb, style_ttl: ttl, latent_mask: lm, text_mask: tm, current_step: T('float32', new Float32Array([i]), [1]), total_step: tot })).denoised_latent }
    const w = (await S.vo.run({ latent: x })).wav_tts.data, m = Math.min(len, w.length), out = new Int16Array(Math.floor((m - 1) / pitch)); let pk = 0; for (let i = 0; i < m; i++) { const v = Math.abs(w[i]); if (v > pk) pk = v } const g = 23000 / Math.max(.2, pk);
    for (let i = 0; i < out.length; i++) { const p = i * pitch, j = p | 0, f = p - j; out[i] = (w[j] * (1 - f) + w[j + 1] * f) * g } if (live()) post({ t: 'pcm', id, pcm: out.buffer }, [out.buffer]);
  }
}
let now = 0, chain = Promise.resolve(), steps = 6;
self.onmessage = async e => {
  const d = e.data; try {
    if (d.t === 'has') return post({ t: 'has', ok: await has() });
    if (d.t === 'get') { await download(d.base); return post({ t: 'got' }) }
    if (d.t === 'load') { const t0 = performance.now(); await load(); return post({ t: 'ready', ms: performance.now() - t0, mb: Math.round((self.__mem?.buffer.byteLength || 0) / 1048576), room }) }
    if (d.t === 'stop') { now = d.id; return }
    if (d.t === 'say') { now = d.id; chain = chain.catch(() => { }).then(async () => { if (now !== d.id) return; await load(); const t0 = performance.now(); await speak(d.text, d.voice, d.steps || steps, d.id, () => now === d.id); post({ t: 'end', id: d.id, ms: performance.now() - t0, mb: Math.round((self.__mem?.buffer.byteLength || 0) / 1048576), room }) }).catch(x => post({ t: 'fail', id: d.id, why: String(x.message || x) })) }
  } catch (x) { post({ t: 'err', of: d.t, why: String(x.message || x) }) }
};
