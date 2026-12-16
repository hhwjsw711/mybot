// 1.25.1 (Wayne, pt55u: "the chat voice still didn't respond after the first chat on mobile"): every Chat reply must be spoken and lip-synced,
// chat after chat, typed and by voice, on an iPhone-like browser. Chrome's own audio is too forgiving, so the page gets strict iPhone-style stand-ins:
//  * Audio: sound is only allowed on an element that was played inside a tap; the silent unlock clip takes ~450 ms to start (as on iPhone) and
//    pausing or re-pointing an element while a play() is pending rejects it with AbortError; a real clip that is paused mid-way is counted as killed.
//  * speechSynthesis: ignored until it was used inside a tap; an utterance spoken within 60 ms after cancel() is dropped.
// Desktop + iPhone 13 emulation.   usage: node scripts/v47-test.mjs [base] [--expect-fail]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4321/";
const SH = "/workspace/broski-3d-site-shots/v47-";
let fails = 0, passes = 0; const expectFail = process.argv.includes("--expect-fail");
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

for (const vp of ["iphone", "desktop"]) {
  const mobile = vp === "iphone";
  for (const kind of ["typed", "voice"]) {
    const tag = (s) => vp + " " + kind + ": " + s;
    const b = await launch();
    const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript(guard, { sr: kind === "voice" });
    const page = await ctx.newPage(); const errs = [];
    page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
    page.on("console", (m) => { const x = m.text(); if (m.type() !== "error") return; if (/INFO:|TensorFlow Lite|Failed to load resource/.test(x)) return; errs.push("console: " + x); });
    const mode = { tts: "ok" }; let ttsCalls = 0;
    await page.route("**/api/tts", async (r) => {
      ttsCalls++;
      if (mode.tts === "502") return r.fulfill({ status: 502, contentType: "application/json", body: '{"error":"upstream"}' });
      r.fulfill({ status: 200, contentType: "audio/wav", body: WAV });   // answers at once, like a warm server
    });
    const tap = (s) => (mobile ? page.tap(s) : page.click(s));
    await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
    await tap("#earbtn"); await page.waitForTimeout(600);

    // One chat: send, then watch every frame until Broski is back to listening. Records whether he reached Speaking with the speaking
    // state on the avatar, whether the mouth opened, and what the audio or speech stand-in saw.
    async function chat(label, text, shot = "") {
      const a0 = await page.evaluate(() => ({ clips: window.__A.clips.length, synth: window.__A.synth.length }));
      if (kind === "typed") { await page.fill("#sayin", text); await tap("#saybox .say-send"); }
      else {
        const ready = await page.waitForFunction(() => window.broskiLive.phase() === "listening" && window.__S.inst.some((i) => i.st === "running"), null, { timeout: 15000 }).then(() => true, () => false);
        if (!ready) { ok(tag(label + ": ready to listen"), false); return; }
        await page.evaluate((t) => window.__say(t), text);
      }
      let shotDone = false;
      const res = await page.evaluate(async (shotWanted) => {
        const t0 = performance.now(); let spoke = false, assist = false, mouth = 0, level = 0, back = false, phases = [];
        while (performance.now() - t0 < 14000) {
          const p = window.broskiLive.phase(); if (p && phases[phases.length - 1] !== p) phases.push(p);
          if (p === "speaking") { spoke = true; if (window.broski.assist === "speaking") assist = true; mouth = Math.max(mouth, window.broski.mouthState().open); level = Math.max(level, window.broskiLive.voice.level); if (shotWanted && !window.__shot) { window.__shot = true; window.__wantShot = true; } }
          if (spoke && p === "listening") { back = true; break; }
          await new Promise((r) => setTimeout(r, 30));
        }
        return { spoke, assist, mouth: +mouth.toFixed(2), level: +level.toFixed(2), back, phases: phases.join(">") };
      }, !!shot);
      if (shot) { await page.screenshot({ path: SH + shot + "-" + vp + "-" + kind + ".png" }); }
      const a1 = await page.evaluate(() => ({ clips: window.__A.clips.map((c) => ({ ...c })), synth: window.__A.synth.map((s) => ({ ...s })), dropped: window.__A.dropped }));
      const newClips = a1.clips.slice(a0.clips), newSynth = a1.synth.slice(a0.synth);
      const viaEleven = mode.tts === "ok";
      const sound = viaEleven ? newClips.some((c) => c.started && c.ended && !c.killed && !c.muted) : newSynth.some((s) => s.started && s.text);
      ok(tag(label + " reached Speaking with the speaking state on the avatar"), res.spoke && res.assist, JSON.stringify(res));
      ok(tag(label + " the mouth opened (lip-sync)"), res.mouth > 0.05, "mouth " + res.mouth + " level " + res.level);
      ok(tag(label + " sound really played all the way through (" + (viaEleven ? "ElevenLabs clip" : "device voice") + ")"), sound, JSON.stringify({ newClips, newSynth }));
      ok(tag(label + " back to listening afterwards"), res.back, res.phases);
      return res;
    }

    // A. ElevenLabs path (the clip answers at once, so the voice is ready before the silent unlock clip has even started)
    const lines = ["hello there", "what is your name", "tell me a joke", "I feel great today"];
    for (let i = 0; i < lines.length; i++) await chat("A" + (i + 1) + " " + lines[i], lines[i], i === 2 ? "chat3-speaking" : "");
    const tA = ttsCalls;
    ok(tag("A: one /api/tts request per chat"), tA === lines.length, "requests " + tA);
    const st = await page.evaluate(() => window.broskiLive.voice.state());
    ok(tag("A: no cooldown was triggered by a failed play"), st.cooldownMs === 0 && !st.why, JSON.stringify({ cooldownMs: st.cooldownMs, why: st.why }));

    // B. the voice service fails: the device voice must answer every chat (iPhone only allows it after a tap, and not right after cancel())
    mode.tts = "502";
    for (let i = 0; i < 3; i++) await chat("B" + (i + 1) + " device voice", ["good morning", "how are you", "thanks buddy"][i]);
    const dropped = await page.evaluate(() => window.__A.dropped);
    ok(tag("B: the device voice was never dropped by the strict stand-in"), dropped === 0, "dropped " + dropped);
    ok(tag("no page errors"), errs.length === 0, errs.slice(0, 3).join(" | "));
    await b.close();
  }
}
console.log("\n" + passes + " passed, " + fails + " failed");
if (expectFail) { console.log(fails > 0 ? "expected: the old build fails" : "UNEXPECTED: the old build passed"); process.exit(fails > 0 ? 0 : 1); }
process.exit(fails ? 1 : 0);
