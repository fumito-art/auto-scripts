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
  const syn = window.speechSynthesis, V = { talking: false, quietAt: 0, speak, stop, unlock };
  let tts = null, run = 0, open = false, done = null;
  (async () => { try { tts = await window.claude?.use?.('tts') || null } catch { } })();
  syn?.getVoices();
  // iPhoneは、最初の1回をタップの中で鳴らしておかないと後から声が出ない
  function unlock() { if (open || !syn) return; open = true; const u = new SpeechSynthesisUtterance(' '); u.volume = 0; syn.speak(u) }
  function stop() { run++; try { syn?.cancel() } catch { } if (tts?.active()) tts.stop().catch(() => { }); done?.() }
  function speak(text, male, tone = [1, 1.08]) {
    stop(); const me = ++run, t = text.replace(/[\s　]*…+/g, '、').replace(/(^|[?!？！。])、/g, '$1');
    V.talking = true;
    return new Promise(res => {
      let began = false, timer; done = () => { clearTimeout(timer); if (!done) return; done = null; V.talking = false; V.quietAt = Date.now() + 500; res() };
      const end = () => { if (me === run) done?.() };
      const plan = () => { if (me !== run || began) return; if (!tts) return end(); syn?.cancel(); began = true; clearTimeout(timer); tts.speak(t, { language: 'ja', voice: male ? 'rounded' : 'airy' }).then(end, end) };
      if (!syn) return plan();
      const vs = syn.getVoices().filter(v => /^ja/i.test(v.lang)), v = vs.find(v => (male ? /otoya|hattori|keita|ichiro|daichi/i : /kyoko|o-?ren|nanami|haruka|ayumi|sayaka/i).test(v.name));
      const u = new SpeechSynthesisUtterance(t); u.lang = 'ja-JP'; if (v || vs[0]) u.voice = v || vs[0]; u.pitch = tone[0] * (male && !v ? .65 : 1); u.rate = tone[1];
      u.onstart = () => { if (me !== run) return; began = true; clearTimeout(timer); timer = setTimeout(end, t.length * 260 + 3500) }; u.onend = end; u.onerror = () => began ? end() : plan();
      syn.speak(u); timer = setTimeout(plan, 2500);
    });
  }
  return V;
})();
