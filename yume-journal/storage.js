// 夢実現ジャーナリングラボ — 単独版の保存・AI指示文・ファイル書き出し
// 記録と写真は、この端末の中（IndexedDB）だけに保存し、外部へは送らない。
(() => {
  const banner = (text) => {
    const el = document.getElementById("storage-banner");
    if (!el) return;
    el.textContent = text || "";
    el.hidden = !text;
  };

  let dbPromise = null;
  function openDb() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open("yume-journal", 1);
        req.onupgradeneeded = () => req.result.createObjectStore("kv");
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }).catch((err) => {
        dbPromise = null;
        banner("📡 保存領域を開けませんでした。プライベートブラウズを解除して、開き直してください。");
        throw err;
      });
    }
    return dbPromise;
  }
  function run(mode, op) {
    return openDb().then(
      (db) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction("kv", mode);
          const req = op(tx.objectStore("kv"));
          tx.oncomplete = () => resolve(req.result);
          tx.onerror = tx.onabort = () => reject(tx.error || new Error("保存に失敗しました"));
        })
    );
  }

  window.storage = {
    async get(key) {
      const value = await run("readonly", (s) => s.get(key));
      return value == null ? null : { key, value };
    },
    async set(key, value) {
      await run("readwrite", (s) => s.put(value, key));
      return { key, value };
    },
  };
  window.__toDataUrl = async (src) => src;

  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // ---------- 重ねて出す案内 ----------
  function sheet(title, build) {
    const wrap = document.createElement("div");
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-label", title);
    wrap.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(10,20,35,.6);display:flex;align-items:flex-end;justify-content:center";
    const box = document.createElement("div");
    box.style.cssText = "background:#fff;color:#1C2430;width:100%;max-width:520px;max-height:85vh;overflow:auto;border-radius:16px 16px 0 0;padding:18px 16px calc(18px + env(safe-area-inset-bottom));box-sizing:border-box;display:grid;gap:10px";
    const h = document.createElement("b");
    h.textContent = title;
    box.appendChild(h);
    const close = () => wrap.remove();
    const button = (label, primary, onClick) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.style.cssText = "font:inherit;font-weight:700;min-height:48px;border-radius:10px;border:1.5px solid #1F3A5F;cursor:pointer;" + (primary ? "background:#1F3A5F;color:#fff" : "background:#fff;color:#1F3A5F");
      b.addEventListener("click", () => onClick(b));
      box.appendChild(b);
      return b;
    };
    build(box, button, close);
    button("閉じる", false, close);
    wrap.appendChild(box);
    document.body.appendChild(wrap);
  }

  // ---------- AI（指示文をコピーして使う） ----------
  window.__askClaude = async (prompt) => {
    sheet("AIに相談する指示文", (box, button) => {
      const p = document.createElement("div");
      p.textContent = "コピーして、ClaudeやGeminiなどに貼り付けてください。テーマの文章がそのAIに送られます。";
      p.style.fontSize = "13px";
      const ta = document.createElement("textarea");
      ta.readOnly = true;
      ta.value = prompt;
      ta.style.cssText = "width:100%;height:180px;box-sizing:border-box;font-size:16px";
      box.append(p, ta);
      button("指示文をコピー", true, async (b) => {
        try {
          await navigator.clipboard.writeText(prompt);
          b.textContent = "✅ コピーしました";
        } catch {
          ta.focus();
          ta.select();
          b.textContent = "文章を長押しでコピーしてください";
        }
      });
    });
    return "指示文を用意しました。コピーしてお使いのAIに貼り付けると、回答が得られます。";
  };

  // ---------- ファイル保存（バックアップ） ----------
  window.__saveFile = async (filename, data) => {
    const file = new File([data], filename, { type: "application/json" });
    const iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (!iOS || !navigator.canShare || !navigator.canShare({ files: [file] })) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(file);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      return { ok: true };
    }
    return new Promise((resolve) => {
      let done = false;
      sheet("バックアップを保存", (box, button, close) => {
        button("「ファイル」に保存する", true, async () => {
          try {
            await navigator.share({ files: [file] });
            done = true;
            close();
            resolve({ ok: true });
          } catch {}
        });
        const watch = setInterval(() => {
          if (box.isConnected) return;
          clearInterval(watch);
          if (!done) resolve({ ok: false, message: "保存をキャンセルしました。" });
        }, 300);
      });
    });
  };

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
