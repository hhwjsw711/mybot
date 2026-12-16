import { chromium, devices } from "playwright-core";
const base = "https://secret-bass-765.convex.site/";
const SH = "/workspace/broski-3d-site-shots/v48-live-";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const WAV = (() => { const n = 9600, b = Buffer.alloc(44 + n * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 8000 * 2 * Math.PI * 220) * 9000 * (0.4 + 0.6 * Math.abs(Math.sin(i / 1200)))), 44 + i * 2); return b; })();
const guard = (cfg) => {
  const A = (window.__A = { gestureUntil: 0, els: [], clips: [], silentMs: 450, synth: [], synthPrimed: false, lastCancel: -1e9, dropped: 0 });
  for (const t of ["click", "pointerup", "touchend", "submit", "keydown", "mouseup"]) addEventListener(t, () => { A.gestureUntil = performance.now() + 1000; }, true);
  const inGesture = () => performance.now() < A.gestureUntil;
  class FakeAudio {
    constructor() { this._src = ""; this.paused = true; this.muted = false; this.volume = 1; this._ct = 0; this.duration = NaN; this.unlocked = false; this._pend = null; this._t0 = 0; this._clip = null; this.onplaying = null; this.onended = null; this.onerror = null; A.els.push(this); }
    get src() { return this._src; }
    set src(v) { if (this._pend) this._pend.rej(new DOMException("source changed", "AbortError")); this._pend = null; this._halt(false); this._src = v; this._ct = 0; this.duration = v.startsWith("blob:") ? 1.2 : 0.1; this._clip = v.startsWith("blob:") ? { muted: false, started: false, ended: false, killed: false } : null; if (this._clip) A.clips.push(this._clip); }
    get currentTime() { return this.paused ? this._ct : Math.min(this.duration, this._ct + (performance.now() - this._t0) / 1000); }
    set currentTime(v) { this._ct = v; this._t0 = performance.now(); }
    setAttribute() {}
    load() {}
    _halt(kill) { if (!this.paused) { this._ct = this.currentTime; this.paused = true; clearTimeout(this._end); if (kill && this._clip && this._ct < this.duration - 0.05) this._clip.killed = true; } }
    play() {
      const el = this; const real = !!el._clip;
      if (!el.unlocked && !inGesture()) return Promise.reject(new DOMException("play() needs a tap first", "NotAllowedError"));
      if (inGesture()) el.unlocked = true;
      return new Promise((res, rej) => {
        el._pend = { res, rej };
        setTimeout(() => {
          if (el._pend?.res !== res) return; el._pend = null;
          el.paused = false; el._t0 = performance.now();
          if (real) { el._clip.started = true; el._clip.muted = el.muted; }
          el.onplaying && el.onplaying();
          el._end = setTimeout(() => { if (el.paused) return; el._ct = el.duration; el.paused = true; if (real) el._clip.ended = true; el.onended && el.onended(); }, el.duration * 1000);
          res();
        }, real ? 40 : A.silentMs);
      });
    }
    pause() { if (this._pend) { this._pend.rej(new DOMException("interrupted by pause()", "AbortError")); this._pend = null; } this._halt(true); }
  }
  window.Audio = FakeAudio;
  const synth = {
    speaking: false, pending: false, paused: false,
    cancel() { A.lastCancel = performance.now(); this.speaking = false; this.pending = false; },
    resume() { this.paused = false; }, pause() { this.paused = true; },
    getVoices() { return []; }, addEventListener() {}, removeEventListener() {},
    speak(u) {
      const wasTap = inGesture();
      if (!A.synthPrimed && !wasTap) { A.dropped++; A.synth.push({ text: u.text, dropped: "not primed" }); return; }
      if (wasTap) A.synthPrimed = true;
      if (performance.now() - A.lastCancel < 60) { A.dropped++; A.synth.push({ text: u.text, dropped: "after cancel" }); return; }
      const rec = { text: u.text, started: false, ended: false }; A.synth.push(rec);
      if (!u.text) return;
      synth.speaking = true;
      setTimeout(() => { rec.started = true; u.onstart && u.onstart({}); setTimeout(() => { rec.ended = true; synth.speaking = false; u.onend && u.onend({}); }, 700); }, 30);
    },
  };
  Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
  if (cfg.sr) {
    const S = (window.__S = { inst: [] });
    class FakeSR {
      constructor() { this.st = "idle"; S.inst.push(this); }
      start() { if (this.st !== "idle") throw new DOMException("already started", "InvalidStateError"); this.st = "running"; setTimeout(() => { if (this.st === "running") { this.onstart && this.onstart(); this.onaudiostart && this.onaudiostart(); } }, 30); }
      abort() { if (this.st !== "running") return; this.st = "ending"; setTimeout(() => { this.st = "idle"; this.onend && this.onend(); }, 120); }
      stop() { this.abort(); }
      _emit(text, fin) { const r = { 0: { transcript: text }, length: 1, isFinal: fin }; this.onresult && this.onresult({ resultIndex: 0, results: { 0: r, length: 1 } }); }
    }
    window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
    window.__say = (text) => new Promise((res) => {
      const inst = S.inst.find((i) => i.st === "running"); if (!inst) return res(false);
      inst.onspeechstart && inst.onspeechstart(); const w = text.split(" "); let k = 0;
      const step = () => { if (inst.st !== "running") return res(false); k++; inst._emit(w.slice(0, k).join(" "), false); if (k < w.length) return setTimeout(step, 80); setTimeout(() => { if (inst.st === "running") inst._emit(text, true); res(true); }, 200); };
      setTimeout(step, 60);
    });
  } else { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; }
};
const launch = () => chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=document-user-activation-required"] });
const vvGuard = () => { const vv = new EventTarget(); vv.offsetTop = 0; vv.offsetLeft = 0; vv.scale = 1; vv.width = innerWidth; let h = innerHeight; Object.defineProperty(vv, "height", { get: () => h }); window.__setKb = (px) => { h = innerHeight - px; vv.dispatchEvent(new Event("resize")); }; Object.defineProperty(window, "visualViewport", { value: vv, configurable: true }); };
const b = await launch(); const ctx = await b.newContext({ ...devices["iPhone 13"], defaultBrowserType: undefined });
await ctx.addInitScript(guard, { sr: false }); await ctx.addInitScript(vvGuard);
const page = await ctx.newPage(); await page.route("**/api/tts", (r) => r.fulfill({ status: 200, contentType: "audio/wav", body: WAV }));
await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(1000);
console.log("version live bundle:", await page.evaluate(() => [...document.scripts].map((s) => s.src).filter((s) => /assets/.test(s)).join()));
await page.tap("#earbtn"); await page.waitForTimeout(600);
await page.fill("#sayin", "tell me a joke"); await page.tap("#saybox .say-send");
await page.waitForFunction(() => document.getElementById("livebar").dataset.kind === "bot", null, { timeout: 12000 });
await page.waitForTimeout(350);
await page.screenshot({ path: "/workspace/broski-3d-site-shots/v48-caption-live-iphone.png" });
await page.waitForFunction(() => window.broskiLive.phase() === "listening", null, { timeout: 12000 }).catch(() => {});
await page.focus("#sayin"); await page.evaluate(() => window.__setKb(300)); await page.waitForTimeout(400);
await page.keyboard.type("hello, this is what I type", { delay: 20 }); await page.waitForTimeout(400);
await page.screenshot({ path: "/workspace/broski-3d-site-shots/v48-typing-live-iphone.png" });
console.log(await page.evaluate(() => document.getElementById("livetext").textContent));
await b.close();
