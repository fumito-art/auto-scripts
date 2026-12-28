// 声(収録した台詞と読み上げ)、効果音、部屋の音。すべて機械の合成音
const Snd = (() => {
  let ac, amb, on = false, run = 0, tts = null, ready = false; const el = new Audio(); el.preload = 'auto';
  const X = { get on() { return on }, talking: false, onTalk() { }, set, unlock, line, speak, stop, fx, room };
  (async () => { try { tts = await window.claude?.use?.('tts') || null } catch { } })();
  const talk = v => { X.talking = v; X.onTalk(v) };
  function set(v) { on = !!v; if (!on) { stop(); room(0) } }
  // iPhoneは、最初のタップの中で一度鳴らしておく必要がある
  // 声の再生口も、最初のタップの中で無音を一度鳴らしておく。Claude版は、声を1本にまとめた束から切り出す
  const hush = () => { const n = 800, b = new DataView(new ArrayBuffer(44 + n)), w = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); b.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); w(36, 'data'); b.setUint32(40, n, true); for (let i = 44; i < 44 + n; i++) b.setUint8(i, 128); return URL.createObjectURL(new Blob([b], { type: 'audio/wav' })) };
  let bundle = null; const urls = {}, src = async id => { if (!window.SAYPACK) return 'say/' + id + '.mp3'; if (urls[id]) return urls[id]; bundle ||= fetch('say.mp3').then(r => { if (!r.ok) throw 0; return r.arrayBuffer() }).catch(e => { bundle = null; throw e }); const b = await bundle, [o, n] = window.SAYPACK[id]; return urls[id] = URL.createObjectURL(new Blob([b.slice(o, o + n)], { type: 'audio/mpeg' })) };
  function unlock() {
    if (ready || !on) return; ready = true;
    try { el.src = hush(); el.play().catch(() => { }) } catch { } if (window.SAYPACK) src('m-welcome').catch(() => { });
    try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); const b = ac.createBufferSource(); b.buffer = ac.createBuffer(1, 1, 22050); b.connect(ac.destination); b.start() } catch { }
    try { if (window.speechSynthesis) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u) } } catch { }
  }
  function stop() { run++; try { el.pause() } catch { } try { window.speechSynthesis?.cancel() } catch { } if (tts && X.talking) tts.stop?.().catch?.(() => { }); if (X.talking) talk(false) }
  // 収録した台詞を鳴らす。鳴らせなければ、黙って終わる
  function line(id) {
    stop(); if (!on) return Promise.resolve(false); const me = run;
    return new Promise(res => { const end = v => { if (me !== run) return res(false); talk(false); res(v) }; el.onended = () => end(true); el.onerror = () => end(false); const go = u => { if (me !== run) return res(false); el.src = u; talk(true); el.play()?.catch?.(() => end(false)) }; if (window.SAYPACK) src(id).then(go, () => end(false)); else go('say/' + id + '.mp3') });
  }
  const TONE = { takatori: [.72, .92], himuro: [.95, 1.1], kido: [.7, 1.05], arima: [.9, 1], usami: [1.05, 1.15], kamiya: [.7, .98], katsuragi: [.75, .92] }, KIND = { takatori: 'buttery', himuro: 'rounded', kido: 'buttery', arima: 'rounded', usami: 'rounded', kamiya: 'buttery', katsuragi: 'buttery' };
  // 台本のない言葉。Claudeの中ではClaudeの声、それ以外は端末の声
  async function speak(text, who) {
    stop(); if (!on || !text) return; const me = run; talk(true);
    if (tts) { try { await tts.speak(text.slice(0, 1900), { voice: KIND[who] || 'buttery', language: 'ja' }); if (me === run) talk(false); return } catch { if (me !== run) return } }
    const y = window.speechSynthesis; if (!y) { talk(false); return }
    await new Promise(res => { const vs = y.getVoices().filter(v => /^ja/i.test(v.lang)), u = new SpeechSynthesisUtterance(text), t = TONE[who] || [.85, 1], v = vs.find(v => /otoya|hattori|keita|ichiro|daichi/i.test(v.name)); u.lang = 'ja-JP'; if (v || vs[0]) u.voice = v || vs[0]; u.pitch = t[0]; u.rate = t[1]; u.onend = u.onerror = res; y.speak(u); setTimeout(res, text.length * 260 + 4000) });
    if (me === run) talk(false);
  }
  const env = (g, t, a, v, d) => { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d) };
  const osc = (f, t, v, d, type = 'sine', to) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); env(g, t, .006, v, d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + .1) };
  let nb; const noise = () => { if (nb) return nb; nb = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate); const d = nb.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * .97 + (Math.random() * 2 - 1) * .03; d[i] = l * 9 } for (let i = 0; i < 4000; i++) d[i] = d[i] * i / 4000 + d[d.length - 4000 + i] * (1 - i / 4000); return nb };
  const puff = (t, v, d, f) => { const s = ac.createBufferSource(), g = ac.createGain(), q = ac.createBiquadFilter(); s.buffer = noise(); q.type = 'lowpass'; q.frequency.value = f; env(g, t, .004, v, d); s.connect(q).connect(g).connect(ac.destination); s.start(t); s.stop(t + d + .1) };
  function fx(k) {
    if (!on || !ac) return; const t = ac.currentTime + .01;
    if (k === 'tap') osc(520, t, .05, .06, 'triangle');
    if (k === 'good') { osc(392, t, .12, .5, 'triangle'); osc(587, t + .09, .12, .8, 'triangle'); osc(1174, t + .09, .03, .9) }
    if (k === 'mid') osc(392, t, .1, .45, 'triangle');
    if (k === 'bad') { osc(150, t, .16, .32, 'triangle', 92); puff(t, .1, .12, 500) }
    if (k === 'stamp') { puff(t, .9, .16, 900); osc(96, t, .5, .24, 'sine', 48); puff(t + .05, .2, .3, 2400) }
    if (k === 'rise') [196, 294, 392, 587, 784].forEach((f, i) => { osc(f, t + i * .16, .1, 2.2, 'triangle'); osc(f * 2, t + i * .16, .025, 2.4) });
    if (k === 'page') puff(t, .22, .18, 3200);
  }
  // 部屋の音。階級ごとに、雨・朝・夜の街などが変わる(ごく小さく)
  function room(k) {
    if (amb) { const a = amb; amb = null; try { a.g.gain.linearRampToValueAtTime(0, ac.currentTime + 1); setTimeout(() => { a.s.stop(); clearInterval(a.i) }, 1200) } catch { } }
    if (!k || !on || !ac) return; const P = { 1: [2600, .055], 2: [700, .03], 3: [420, .035], 4: [300, .05], 5: [260, .035], 6: [380, .025], 7: [220, .05], 8: [900, .035] }[k] || [400, .03];
    const s = ac.createBufferSource(), g = ac.createGain(), q = ac.createBiquadFilter(); s.buffer = noise(); s.loop = true; q.type = k === 1 ? 'highpass' : 'lowpass'; q.frequency.value = k === 1 ? 900 : P[0]; g.gain.value = 0; g.gain.linearRampToValueAtTime(P[1] * (k === 1 ? 2.2 : 1), ac.currentTime + 2); s.connect(q).connect(g).connect(ac.destination); s.start();
    amb = { s, g, i: setInterval(() => { if (on && ac.state === 'running' && !document.hidden && k === 1 && Math.random() < .7) osc(1400 + Math.random() * 1800, ac.currentTime, .006, .05) }, 420) };
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { ac?.suspend?.(); } else if (on) ac?.resume?.() });
  return X;
})();
