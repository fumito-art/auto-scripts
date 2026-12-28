// 相手役と採点。Claudeの中ではClaude、iPhone版ではChatGPT(またはGemini)。鍵は端末の中だけに置く
const AI = (() => {
  const KEY = 'sanbo-ai', OA = 'https://api.openai.com/v1/', GG = 'https://generativelanguage.googleapis.com/v1beta/';
  const A = { kind: null, cfg: null, ready: null, ask, connect, forget, call: null, canVoice: () => A.kind === 'openai' && !!A.cfg?.rt && !!window.RTCPeerConnection, voice, label: () => ({ claude: 'Claude', openai: 'ChatGPT', gemini: 'Gemini' })[A.kind] || '' };
  const fail = (code, say) => Object.assign(new Error(code), { code, say });
  const SAY = { key: '鍵が正しくない。コピーし直して、もう一度貼る。', money: 'ChatGPTの残高が足りない。OpenAIの支払い画面で残高を足す。', busy: '混み合っている。1分ほど待って、もう一度。', net: '電波が届いていない。通信を確かめて、もう一度。', slow: '返事が遅すぎる。もう一度送る。', bad: '返事を読み取れなかった。もう一度送る。', shut: 'ChatGPTに断られた。OpenAIの画面で、残高と鍵の権限を確かめる。', refuse: 'この内容には答えられないと返ってきた。言い方を変える。' };
  let sample = null;
  A.ready = (async () => {
    if (window.HOST !== 'pwa') { try { sample = await Promise.race([window.claude?.use?.('sample'), new Promise(r => setTimeout(r, 15000))]) || null } catch { } if (sample) A.kind = 'claude'; return }
    try { A.cfg = JSON.parse(localStorage.getItem(KEY)) } catch { } A.kind = A.cfg?.kind || null;
  })();
  const save = c => { A.cfg = c; A.kind = c?.kind || null; try { c ? localStorage.setItem(KEY, JSON.stringify(c)) : localStorage.removeItem(KEY) } catch { } };
  function forget() { save(null) }
  const http = async (url, o = {}, ms = 45000) => {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms); let r;
    try { r = await fetch(url, { ...o, signal: c.signal }) } catch (e) { throw fail(c.signal.aborted ? 'slow' : 'net', SAY[c.signal.aborted ? 'slow' : 'net']) } finally { clearTimeout(t) }
    if (r.ok) return r; let j = {}; try { j = await r.json() } catch { } const m = JSON.stringify(j.error || {});
    const k = r.status === 401 || /API_KEY_INVALID|API key not valid/.test(m) || r.status === 403 ? 'key' : /insufficient_quota|billing/i.test(m) ? 'money' : r.status === 429 || r.status >= 500 ? 'busy' : 'bad';
    throw fail(k, SAY[k]);
  };
  const ver = s => (s.match(/\d+(\.\d+)?/) || [0])[0] * 1, top = (a, re) => a.filter(x => re.test(x)).sort((x, y) => ver(y) - ver(x) || x.length - y.length)[0];
  async function connect(key) {
    key = key.trim().replace(/^["'\s]+|["'\s]+$/g, '');
    if (/^sk-/.test(key)) {
      const ids = (await (await http(OA + 'models', { headers: { Authorization: 'Bearer ' + key } })).json()).data.map(m => m.id);
      const fast = top(ids, /^gpt-[\d.]+-luna$/) || top(ids, /^gpt-[\d.]+-mini$/) || top(ids, /^gpt-[\d.]+$/); if (!fast) throw fail('key', 'この鍵では、会話のモデルを使えない。鍵の権限を「All」にして作り直す。');
      save({ kind: 'openai', key, fast, fine: top(ids, /^gpt-[\d.]+-terra$/) || fast, rt: top(ids, /^gpt-realtime-[\d.]+-mini$/) || top(ids, /^gpt-realtime(-[\d.]+)?$/) || null, rtx: top(ids, /^gpt-realtime(-[\d.]+)?$/) || null, tr: ids.find(x => x === 'gpt-4o-mini-transcribe') || top(ids, /^gpt-[\w.-]*transcribe$/) || (ids.includes('whisper-1') ? 'whisper-1' : null) });
    } else if (/^[\w.-]{30,}$/.test(key)) {
      const ms = (await (await http(GG + 'models?pageSize=200', { headers: { 'x-goog-api-key': key } })).json()).models.filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => m.name.replace('models/', ''));
      const fine = top(ms, /^gemini-[\d.]+-flash$/) || top(ms, /^gemini-[\d.]+-flash-lite$/); if (!fine) throw fail('key', 'この鍵では、会話のモデルを使えない。');
      save({ kind: 'gemini', key, fine, fast: top(ms, /^gemini-[\d.]+-flash-lite$/) || fine });
    } else throw fail('key', 'ChatGPTの鍵は「sk-」で始まる。コピーし直して、もう一度貼る。');
    try { await ask('短く答える。', [{ role: 'user', content: '準備はいいか。' }], { say: 's' }) } catch (e) { if (e.code !== 'bad') { const c = e.code; save(null); throw fail(c, e.say) } }
    return A.kind;
  }
  // 形の指定: s文字 i整数 b真偽 [s]文字の列 / {..}入れ子
  const schema = f => { const one = t => t === 's' ? { type: 'string' } : t === 'i' ? { type: 'integer' } : t === 'b' ? { type: 'boolean' } : Array.isArray(t) ? { type: 'array', items: one(t[0]) } : schema(t); return { type: 'object', additionalProperties: false, required: Object.keys(f), properties: Object.fromEntries(Object.entries(f).map(([k, t]) => [k, one(t)])) } };
  const shape = f => { const one = t => t === 's' ? '文字列' : t === 'i' ? '整数' : t === 'b' ? 'true/false' : Array.isArray(t) ? [one(t[0])] : Object.fromEntries(Object.entries(t).map(([k, v]) => [k, one(v)])); return JSON.stringify(one(f)) };
  const parse = (t, f) => { let j; try { j = JSON.parse(t) } catch { const a = t.indexOf('{'), b = t.lastIndexOf('}'); try { j = JSON.parse(t.slice(a, b + 1)) } catch { throw fail('bad', SAY.bad) } } if (!j || Object.keys(f).some(k => !(k in j))) throw fail('bad', SAY.bad); return j };
  async function ask(sys, msgs, form, { fine = false } = {}) {
    const rule = sys + `\n\n出力は、次の形のJSONを1つだけ。前後に何も書かない: ${shape(form)}`;
    if (A.kind === 'claude') {
      const m = msgs.map(x => ({ ...x })); if (m[0]?.role !== 'user') m.unshift({ role: 'user', content: '始めてください。' }); m[0].content = rule + '\n\n---\n' + m[0].content; if (m.at(-1).role !== 'user') m.push({ role: 'user', content: '続けてください。' });
      try { return parse((await sample(m, { modelTier: 'default', cache: false })).text, form) } catch (e) { if (e.say) throw e; throw fail(e.code || 'bad', e.code === 'rate_limited' ? SAY.busy : e.code === 'not_granted' ? 'Claudeの利用が許可されていない。画面を開き直して、許可する。' : SAY.bad) }
    }
    if (A.kind === 'openai') {
      const { key, fast } = A.cfg, model = fine ? A.cfg[A.cfg.deep ? 'fine' : 'fast'] : fast;
      const body = { model, store: false, instructions: rule, input: msgs.length ? msgs : [{ role: 'user', content: 'JSONで始めてください。' }], text: { format: { type: 'json_schema', name: 'reply', strict: true, schema: schema(form) } }, max_output_tokens: 4000 }; if (/luna|terra|sol/.test(model)) body.reasoning = { effort: fine ? 'medium' : 'low' };
      let j; try { j = await (await http(OA + 'responses', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, fine ? 90000 : 40000)).json() } catch (e) { if (e.code !== 'net') throw e; return parse(await line2(rule, body.input, fine), form) }
      const c = (j.output || []).flatMap(o => o.content || []); if (c.some(x => x.type === 'refusal')) throw fail('refuse', SAY.refuse); return parse(c.filter(x => x.type === 'output_text').map(x => x.text).join(''), form);
    }
    if (A.kind === 'gemini') {
      const m = msgs.length ? msgs : [{ role: 'user', content: '始めてください。' }];
      const body = { systemInstruction: { parts: [{ text: rule }] }, contents: m.map(x => ({ role: x.role === 'assistant' ? 'model' : 'user', parts: [{ text: x.content }] })), generationConfig: { responseMimeType: 'application/json' } };
      const go = async md => (await http(GG + 'models/' + (md) + ':generateContent', { method: 'POST', headers: { 'x-goog-api-key': A.cfg.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, fine ? 60000 : 30000)).json();
      let j; try { j = await go(fine ? A.cfg.fine : A.cfg.fast) } catch (e) { if (e.code !== 'busy' && e.code !== 'slow') throw e; j = await go(fine ? A.cfg.fast : A.cfg.fine) }
      const t = (j.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join(''); if (!t) throw fail(j.promptFeedback?.blockReason ? 'refuse' : 'bad', j.promptFeedback?.blockReason ? SAY.refuse : SAY.bad); return parse(t, form);
    }
    throw fail('none', '相手役がつながっていない。');
  }
  // 控えの回線。ブラウザは、断られた理由を読めないことがある。鍵が生きているかを確かめ、別の入り口(WebSocket)で送り直す
  async function line2(rule, msgs, fine) {
    const { key, rt, rtx } = A.cfg; await http(OA + 'models', { headers: { Authorization: 'Bearer ' + key } }, 15000); const model = (fine && rtx) || rt; if (!model) throw fail('shut', SAY.shut);
    return await new Promise((ok, no) => {
      let w, txt = '', end = false; const stop = (f, v) => { if (end) return; end = true; clearTimeout(t); try { w.close() } catch { } f(v) }, t = setTimeout(() => stop(no, fail('slow', SAY.slow)), fine ? 70000 : 35000);
      try { w = new WebSocket('wss://api.openai.com/v1/realtime?model=' + encodeURIComponent(model), ['realtime', 'openai-insecure-api-key.' + key]) } catch { return stop(no, fail('shut', SAY.shut)) }
      const send = o => w.send(JSON.stringify(o)); w.onclose = w.onerror = () => stop(no, fail('shut', SAY.shut));
      w.onopen = () => { send({ type: 'session.update', session: { type: 'realtime', instructions: rule, output_modalities: ['text'] } }); for (const m of msgs) send({ type: 'conversation.item.create', item: { type: 'message', role: m.role, content: [{ type: m.role === 'assistant' ? 'output_text' : 'input_text', text: m.content }] } }); send({ type: 'response.create' }) };
      w.onmessage = e => { let m; try { m = JSON.parse(e.data) } catch { return } if (m.type === 'response.output_text.done') txt += m.text || ''; else if (m.type === 'response.done') { const q = JSON.stringify(m.response?.status_details || ''); m.response?.status === 'failed' ? stop(no, /quota|billing/.test(q) ? fail('money', SAY.money) : fail('busy', SAY.busy)) : stop(ok, txt) } else if (m.type === 'error') stop(no, /quota|billing/.test(e.data) ? fail('money', SAY.money) : fail('shut', SAY.shut)) };
    });
  }
  // ChatGPTの声でそのまま話す(WebRTC)。on={state,me,you,youLive,error}
  async function voice(sys, who, on) {
    const V = { takatori: 'cedar', himuro: 'verse', kido: 'ash', arima: 'echo', usami: 'ballad', kamiya: 'ash', katsuragi: 'cedar' }, { key, rt, tr } = A.cfg; on.state('mic'); let ms;
    try { ms = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }) } catch { throw fail('mic', 'マイクが使えない。iPhoneの設定で、このアプリのマイクを許可する。') }
    const pc = new RTCPeerConnection(), au = new Audio(); au.autoplay = true; au.playsInline = true; let dead = false, live = '';
    const close = () => { if (dead) return; dead = true; ms.getTracks().forEach(t => t.stop()); try { pc.close() } catch { } au.srcObject = null };
    try {
      on.state('join'); pc.ontrack = e => { au.srcObject = e.streams[0]; au.play().catch(() => { }) }; ms.getTracks().forEach(t => pc.addTrack(t, ms));
      const dc = pc.createDataChannel('oai-events'); const send = o => { if (dc.readyState === 'open') dc.send(JSON.stringify(o)) };
      const session = { type: 'realtime', model: rt, instructions: sys, audio: { input: { ...(tr ? { transcription: { model: tr, language: 'ja' } } : {}), turn_detection: { type: 'semantic_vad' } }, output: { voice: V[who] || 'cedar' } } };
      dc.onopen = () => { on.state('on'); send({ type: 'response.create' }) };
      dc.onmessage = ev => { let m; try { m = JSON.parse(ev.data) } catch { return }
        if (m.type === 'conversation.item.input_audio_transcription.completed' && m.transcript?.trim()) on.me(m.transcript.trim());
        else if (/^response\.(output_)?audio_transcript\.delta$/.test(m.type)) { live += m.delta || ''; on.youLive(live) }
        else if (/^response\.(output_)?audio_transcript\.done$/.test(m.type)) { live = ''; on.you((m.transcript || '').trim()) }
        else if (m.type === 'input_audio_buffer.speech_started') on.state('hear'); else if (m.type === 'response.created') on.state('talk'); else if (m.type === 'response.done') { on.state('on'); if (m.response?.status === 'failed') on.error(/quota/.test(JSON.stringify(m.response)) ? SAY.money : SAY.bad) }
        else if (m.type === 'error') on.error(SAY.bad) };
      pc.onconnectionstatechange = () => { if (!dead && /failed|closed/.test(pc.connectionState)) { on.error('声の接続が切れた。文字で続けられる。') } };
      await pc.setLocalDescription(await pc.createOffer());
      const j = await (await http(OA + 'realtime/client_secrets', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ session }) }, 20000)).json();
      const sdp = await (await http(OA + 'realtime/calls', { method: 'POST', headers: { Authorization: 'Bearer ' + (j.value || j.client_secret?.value), 'Content-Type': 'application/sdp' }, body: pc.localDescription.sdp }, 20000)).text();
      await pc.setRemoteDescription({ type: 'answer', sdp });
      return { close, mute: v => ms.getAudioTracks().forEach(t => t.enabled = !v) };
    } catch (e) { close(); throw e.say ? e : fail('voice', '声の接続に失敗した。文字で続けられる。') }
  }
  return A;
})();
