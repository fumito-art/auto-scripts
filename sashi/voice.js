// 聞く(Ear)と読み上げる(Vox)。画面は app.js。
// Ear.kind: wait=準備中 / dict=Claudeの聞き取り(PCのChrome・デスクトップアプリ) / sr=ブラウザの聞き取り(Safariなど) / kb=キーボードの音声入力(スマホのClaudeアプリ)
const Ear = (() => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition, ua = navigator.userAgent;
  const IOS = /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const inApp = (IOS && !/Safari\//.test(ua)) || /; wv\)/.test(ua);
  const E = { kind: 'wait', on: false, loop: true, live() { }, final() { }, state() { }, ready: null, start, stop };
  let dict = null, rec = null, want = false;
  const fall = () => { E.kind = SR && !inApp ? 'sr' : 'kb'; E.loop = !IOS };
  if (inApp) fall();
  E.ready = (async () => {
    try { dict = await window.claude?.use?.('dictation') || null } catch { }
    if (dict) {
      E.kind = 'dict'; E.loop = true;
      dict.onPartial(e => E.live(e.text)); dict.onFinal(e => E.final(e.text, e.ms));
      for (const k of ['hold', 'cut', 'drop', 'note', 'hearing']) if (dict[k]) E[k] = dict[k]; // iPhoneアプリ版の録音だけが持つ
      dict.onState(e => { E.on = e.state === 'listening' || e.state === 'starting'; E.state(e.state, e.reason) });
    } else if (E.kind === 'wait') fall();
    E.state('kind');
  })();
  // クリックの中から、何も待たずに呼ぶ
  function start() {
    if (E.kind === 'dict') return dict.start({ language: 'ja' }).catch(e => { E.on = false; if (e.code === 'unavailable') fall(); E.state('idle', e.code) });
    if (E.kind !== 'sr') return;
    want = true; rec = new SR(); rec.lang = 'ja-JP'; rec.interimResults = true; rec.continuous = !IOS;
    rec.onstart = () => { E.on = true; E.state('listening') };
    rec.onresult = e => { let l = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; r.isFinal ? E.final(r[0].transcript) : l += r[0].transcript } if (l) E.live(l) };
    rec.onerror = e => { if (/not-allowed/.test(e.error)) { want = false; E.kind = 'kb'; E.state('idle', 'not_granted') } else if (e.error === 'audio-capture') { want = false; E.state('idle', 'no_mic') } };
    rec.onend = () => { if (want && !IOS) { try { return rec.start() } catch { } } want = false; E.on = false; if (E.kind === 'sr') E.state('idle', 'stopped') };
    try { rec.start() } catch { E.state('idle', 'upstream_error') }
  }
  function stop(keep) { want = false; E.on = false; if (E.kind === 'dict') (E.hold ? dict.stop(keep) : dict.stop()).catch(() => { }); else try { rec?.stop() } catch { } }
  return E;
})();

const Vox = (() => {
  const syn = window.speechSynthesis, V = { talking: false, failed: false, quietAt: 0, speak, stop, unlock, human: null, u: null, warm: who => V.human?.ready?.(who), sleep: () => V.human?.sleep?.() }; // human: iPhoneアプリ版が入れるGeminiの声。約束は「最後まで話せば true、話し始められなければ false」
  let tts = null, run = 0, open = false, done = null;
  (async () => { try { tts = await window.claude?.use?.('tts') || null } catch { } })();
  syn?.getVoices();
  // iPhoneは、最初の1回をタップの中で鳴らしておかないと後から声が出ない
  function unlock() { V.human?.unlock(); if (open || !syn) return; open = true; const u = new SpeechSynthesisUtterance(' '); u.volume = 0; syn.speak(u) }
  let cutAt = 0; const hush = () => { try { if (syn && (syn.speaking !== false || syn.pending)) { syn.cancel(); cutAt = Date.now() } } catch { } };
  function stop() { run++; V.human?.stop(); hush(); if (tts?.active()) tts.stop().catch(() => { }); done?.() }
  const KIND = { gunji: 'buttery', kumagai: 'buttery', fujiwara: 'buttery', okochi: 'buttery', saeki: 'buttery' };
  // Claudeの声。聞き取り中は断られるので、そのときは端末の声に替える
  const claude = (t, o) => new Promise(r => {
    let began = false; const late = setTimeout(() => { if (!began) { tts.stop().catch(() => { }); r(false) } }, 6000);
    tts.onState?.(e => { if (e.state === 'speaking' && !began) { began = true; o.start() } });
    tts.speak(t, { voice: KIND[o.who] || (o.male ? 'rounded' : 'airy'), rate: Math.min(1.2, Math.max(.85, o.rate || 1)) }).then(() => r(true), () => r(began)).finally(() => clearTimeout(late));
  });
  // phase: 'load'=声を用意している / 'play'=鳴り始めた
  function speak(text, male, tone = [1, 1.08], who, mood, phase = () => { }) {
    stop(); V.failed = false; const me = ++run; let t = text.replace(/[\s　]*…+/g, '、').replace(/(^|[?!？！。])、/g, '$1');
    V.talking = true; V.human?.loud?.(true); phase('load');
    return new Promise(res => {
      let began = false, timer; done = () => { clearTimeout(timer); if (!done) return; done = null; V.talking = false; V.quietAt = Date.now() + 500; V.human?.loud?.(false); res() };
      const end = () => { if (me === run) done?.() };
      if (!/[\p{L}\p{N}]/u.test(text)) t = 'うーん。'; // 「……。」だけの沈黙も、声にする
      const human = V.human ? V.human.speak : tts ? claude : null;
      if (human) human(text, { male, who, mood, rate: tone[1], start: () => me === run && phase('play') }).then(ok => { if (me === run) ok ? end() : phone() }, () => me === run && phone()); else phone();
      // Safariは、読み上げを止めた直後の言葉を落とすことがある。少し間を空け、始まらなければ一度だけやり直す
      function phone(again) {
        if (!syn) { V.failed = true; return end() } const gap = Math.max(0, 140 - (Date.now() - cutAt)); if (gap) { timer = setTimeout(() => me === run && phone(again), gap); return }
        const vs = syn.getVoices().filter(v => /^ja/i.test(v.lang)), v = vs.find(v => (male ? /otoya|hattori|keita|ichiro|daichi/i : /kyoko|o-?ren|nanami|haruka|ayumi|sayaka/i).test(v.name));
        const u = V.u = new SpeechSynthesisUtterance(t); u.lang = 'ja-JP'; if (v || vs[0]) u.voice = v || vs[0]; u.pitch = tone[0] * (male && !v ? .65 : 1); u.rate = tone[1];
        u.onstart = () => { if (me !== run || V.u !== u) return; began = true; phase('play'); clearTimeout(timer); timer = setTimeout(end, t.length * 260 + 3500) }; u.onend = u.onerror = () => V.u === u && end();
        try { syn.resume?.() } catch { } syn.speak(u); timer = setTimeout(() => { if (began || me !== run) return; if (again) { V.failed = true; return end() } V.u = null; try { syn.cancel() } catch { } cutAt = Date.now(); phone(true) }, 1800);
      }
    });
  }
  return V;
})();
