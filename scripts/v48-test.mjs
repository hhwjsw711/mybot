// 1.25.2 (Wayne, pt58u: "in chat the text should be lower like captions after it responds or show what I type"): Chat text is docked low like video
// captions: live "You" words (spoken or typed), Broski's reply revealed word by word then faded, status chip and input docked at the bottom, clear of the
// joystick, emotes, rail and Edit person, above the keyboard (visualViewport), in Person style and in Clean view. Stubs speech like v47.
// Desktop + iPhone 13 emulation.   usage: node scripts/v48-test.mjs [base]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://127.0.0.1:4482/";
const SH = "/workspace/broski-3d-site-shots/v48-";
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

// ---------- 1.25.2 additions ----------
const vvGuard = () => {
  const vv = new EventTarget(); vv.offsetTop = 0; vv.offsetLeft = 0; vv.scale = 1; vv.width = innerWidth; vv.pageTop = 0; vv.pageLeft = 0;
  let h = innerHeight; Object.defineProperty(vv, "height", { get: () => h });
  window.__setKb = (px) => { h = innerHeight - px; vv.dispatchEvent(new Event("resize")); };
  Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
};
const R = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const cs = getComputedStyle(e); if (cs.display === "none" || cs.visibility === "hidden") return null; const r = e.getBoundingClientRect(); if (!r.width || !r.height) return null; return { l: r.left, t: r.top, r: r.right, b: r.bottom, op: +cs.opacity }; }, sel);
const hit = (a, b) => a && b && a.l < b.r - 1 && a.r > b.l + 1 && a.t < b.b - 1 && a.b > b.t + 1;
for (const vp of ["iphone", "desktop"]) {
  const mobile = vp === "iphone";
  for (const kind of ["typed", "voice"]) {
    const tag = (s) => vp + " " + kind + ": " + s;
    const b = await launch();
    const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript(guard, { sr: kind === "voice" }); await ctx.addInitScript(vvGuard);
    const page = await ctx.newPage(); const errs = [];
    page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
    page.on("console", (m) => { const x = m.text(); if (m.type() !== "error") return; if (/INFO:|TensorFlow Lite|Failed to load resource/.test(x)) return; errs.push("console: " + x); });
    await page.route("**/api/tts", (r) => r.fulfill({ status: 200, contentType: "audio/wav", body: WAV }));
    const tap = (s) => (mobile ? page.tap(s) : page.click(s));
    await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
    const H = await page.evaluate(() => innerHeight);
    await tap("#earbtn"); await page.waitForTimeout(600);
    const textR = () => R(page, "#livetext");
    const bubbleCheck = async (label) => {
      const t = await textR(); const bar = await R(page, "#livebar");
      ok(tag(label + ": caption sits in the lower third"), !!t && (t.t + t.b) / 2 >= H * 0.6, t ? "center " + Math.round((t.t + t.b) / 2) + " of " + H : "no caption");
      const boxes = { chip: await R(page, "#liverow"), say: await R(page, "#saybox"), you: await R(page, "#liveyou"), text: t };
      const others = { joystick: await R(page, "#joy"), emotes: await R(page, "#actions"), rail: await R(page, "#railwrap"), edit: await R(page, "#personedit"), top: await R(page, "#topbar"), wheel: await R(page, "#wheel"), tray: await R(page, "#tray") };
      const hits = [];
      for (const [bn, bx] of Object.entries(boxes)) for (const [on, ox] of Object.entries(others)) if (hit(bx, ox)) hits.push(bn + "x" + on);
      ok(tag(label + ": nothing overlaps joystick, emotes, rail, top bar, Edit person"), hits.length === 0, hits.join(",") + " " + JSON.stringify(bar));
      const inView = [boxes.text, boxes.chip, boxes.say].filter(Boolean).every((x) => x.l >= -0.5 && x.r <= (mobile ? 390.5 : 1280.5) && x.b <= H + 0.5);
      ok(tag(label + ": all of it is inside the screen"), inView);
    };
    const capText = () => page.evaluate(() => { const e = document.getElementById("livetext"); return { text: e.textContent, kind: document.getElementById("livebar").dataset.kind, faded: document.getElementById("livebar").dataset.faded, lit: e.querySelectorAll(".w.s").length, words: e.querySelectorAll(".w").length, op: +getComputedStyle(e).opacity }; });

    // 1. live "You" caption while speaking or typing
    if (kind === "typed") {
      await page.focus("#sayin"); await page.keyboard.type("hello the", { delay: 40 });
      const c = await capText();
      ok(tag("typed words appear live as a caption (before Send)"), /hello the/.test(c.text) && c.kind === "you", JSON.stringify(c));
      await bubbleCheck("typing");
      const iph = await R(page, "#livebar");
      ok(tag("the top of the screen is clear of any panel while typing"), (await R(page, "#livebar")).t > H * 0.45, "bar top " + Math.round(iph.t));
      await page.fill("#sayin", "");
    } else {
      await page.waitForFunction(() => window.broskiLive.phase() === "listening" && window.__S.inst.some((i) => i.st === "running"), null, { timeout: 15000 });
      const sp = page.evaluate(() => window.__say("tell me a joke please"));
      await page.waitForTimeout(260);
      const c = await capText();
      ok(tag("spoken words appear live as a caption"), c.kind === "you" && /tell me/.test(c.text) && c.text.length > 4, JSON.stringify(c));
      await bubbleCheck("speaking to Broski");
      await sp; await page.waitForFunction(() => window.broskiLive.phase() === "listening", null, { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(300);
    }
    await page.screenshot({ path: SH + "typing-" + vp + "-" + kind + ".png" });

    // 2. three chats in a row: the reply is revealed word by word, stays, then fades
    async function chat(label, text, deep = false) {
      if (kind === "typed") { await page.fill("#sayin", text); await tap("#saybox .say-send"); }
      else {
        await page.waitForFunction(() => window.broskiLive.phase() === "listening" && window.__S.inst.some((i) => i.st === "running"), null, { timeout: 15000 });
        await page.evaluate((t) => window.__say(t), text);
      }
      const r = await page.evaluate(async () => {
        const t0 = performance.now(); let sawBot = false, partial = false, snap = null, youLine = ""; const e = document.getElementById("livetext");
        while (performance.now() - t0 < 14000) {
          const p = window.broskiLive.phase();
          if (document.getElementById("livebar").dataset.kind === "bot") { sawBot = true; const w = e.querySelectorAll(".w").length, s = e.querySelectorAll(".w.s").length; if (s > 0 && s < w) partial = true; if (!snap) snap = { text: e.textContent, you: document.getElementById("liveyou").textContent }; }
          if (sawBot && p === "listening") break;
          await new Promise((r) => setTimeout(r, 25));
        }
        return { sawBot, partial, snap, reply: window.broskiLive.lastReply() };
      });
      ok(tag(label + ": reply shows as a caption in sync with speech"), r.sawBot && r.snap && r.snap.text.replace(/^\s+/, "").includes(r.reply.slice(0, 12)), JSON.stringify(r).slice(0, 200));
      ok(tag(label + ": your line stays small above the reply"), !!r.snap && r.snap.you.trim() === text, JSON.stringify(r.snap).slice(0, 160));
      if (deep) ok(tag(label + ": words light up while he speaks (partial reveal seen)"), r.partial);
      await page.waitForTimeout(250);
      await page.waitForFunction(() => +getComputedStyle(document.getElementById('livetext')).opacity > 0.9 || document.getElementById('livebar').dataset.faded === '1', null, { timeout: 4000 }).catch(() => {});   // software GL can starve the 180 ms slide-in
      const after = await capText();
      ok(tag(label + ": after speech the full reply is lit and still readable"), after.kind === "bot" && after.lit === after.words && after.words > 0 && after.faded === "0" && after.op > 0.9, JSON.stringify(after).slice(0, 200));
      return r;
    }
    await chat("chat 1", "hello there", true);
    await bubbleCheck("reply");
    await page.screenshot({ path: SH + "reply-" + vp + "-" + kind + ".png" });
    await page.waitForTimeout(5600);
    const faded = await capText();
    ok(tag("the reply caption fades after a few seconds"), faded.faded === "1" && faded.op < 0.1, JSON.stringify(faded).slice(0, 160));
    ok(tag("status chip stays (Listening) after the caption fades"), (await R(page, "#liverow")) !== null && /Listening/i.test(await page.textContent("#livephase")));
    await chat("chat 2", "what is your name");
    await chat("chat 3", "I feel great today");

    // 3. long reply rolls: at most 3 lines
    const long = "This is a long caption to check that older lines roll up and that only three lines are ever visible at once, even when Broski has a lot to say about everything.";
    const lines = await page.evaluate((t) => { const e = document.getElementById("livetext"); document.getElementById("livebar").dataset.kind = "bot"; e.textContent = t; const lh = parseFloat(getComputedStyle(e).lineHeight) || 23; return { h: e.getBoundingClientRect().height, lh, sh: e.scrollHeight, max: lh * 3 + 18 }; }, long);
    ok(tag("a long reply is clamped to 3 lines (rolls up)"), lines.h <= lines.max + 1.5 && lines.sh > lines.h, JSON.stringify(lines));

    // 4. the keyboard: the dock and the caption ride above it
    if (kind === "voice") { await page.evaluate(() => window.broskiLive.phase()); await tap("#livekb"); await page.waitForTimeout(300); ok(tag("Keyboard button opens the typing box"), !!(await R(page, "#saybox"))); }
    await page.focus("#sayin"); await page.evaluate(() => window.__setKb(290)); await page.waitForTimeout(300);
    await page.fill("#sayin", "typing with the keyboard up");
    const kbBar = await R(page, "#livebar"), kbSay = await R(page, "#saybox"), kbText = await R(page, "#livetext");
    ok(tag("keyboard up: input and caption stay above the keyboard"), !!kbSay && !!kbText && kbSay.b <= H - 290 + 1 && kbText.b <= H - 290 + 1 && kbSay.t >= 0, JSON.stringify({ kbSay, kbText }));
    ok(tag("keyboard up: the typed text shows in the caption"), /typing with the keyboard up/.test((await capText()).text));
    ok(tag("keyboard up: the style rail steps aside (nothing under the input)"), !(await R(page, "#railwrap")) && !hit(kbSay, await R(page, "#railwrap")));
    ok(tag("keyboard up: joystick and emotes step aside"), !(await R(page, "#joy")) && !(await R(page, "#actions")));
    await page.screenshot({ path: SH + "keyboard-" + vp + "-" + kind + ".png" });
    await page.evaluate(() => window.__setKb(0)); await page.waitForTimeout(250);
    await page.fill("#sayin", ""); 

    // 5. Person style and Clean view
    await page.evaluate(() => { const b = document.querySelector('#styles button[data-style="person"]'); if (b) b.click(); else window.broski.setStyle("person"); });
    await page.waitForTimeout(900);
    ok(tag("Person style is on"), (await page.evaluate(() => window.broski.styleId)) === "person");
    if (kind === "voice") { await page.evaluate(async () => { const t = document.getElementById("saybox"); }); await page.evaluate(() => document.getElementById("sayclose").click()); await page.waitForTimeout(400); }
    await chat("person chat", kind === "typed" ? "hi again" : "hi again");
    await bubbleCheck("Person style");
    ok(tag("Edit person button steps aside while Chat is on"), (await R(page, "#personedit")) === null);
    await page.screenshot({ path: SH + "person-" + vp + "-" + kind + ".png" });
    await page.evaluate(() => window.broskiClean.set(true)); await page.waitForTimeout(400);
    if (kind === "typed") { await page.evaluate(() => window.broskiClean.set(false)); await page.waitForTimeout(300); await page.fill("#sayin", "clean view hello"); await tap("#saybox .say-send"); await page.evaluate(() => window.broskiClean.set(true)); await page.waitForTimeout(400); }
    else { await page.evaluate((t) => window.__say(t), "hello in clean view").catch(() => {}); }
    await page.waitForFunction(() => document.getElementById("livebar").dataset.kind === "bot", null, { timeout: 12000 }).catch(() => {});
    const cl = await page.evaluate(() => ({ clean: document.body.classList.contains("clean"), kind: document.getElementById("livebar").dataset.kind }));
    await page.waitForFunction(() => +getComputedStyle(document.getElementById('livetext')).opacity > 0.5, null, { timeout: 4000 }).catch(() => {});
    const ct = await textR(); const cchip = await R(page, "#liverow"), csay = await R(page, "#saybox"), pill = await R(page, "#cleanpill"), edit = await R(page, "#personedit");
    ok(tag("Clean view: the caption still shows (reply)"), cl.clean && !!ct && ct.op > 0.5 && (ct.t + ct.b) / 2 >= H * 0.6, JSON.stringify({ cl, ct }));
    ok(tag("Clean view: no input, chip or edit button, and no overlap with the Clean pill"), !cchip && !csay && !edit && !hit(ct, pill), JSON.stringify({ ct, pill }));
    await page.screenshot({ path: SH + "clean-" + vp + "-" + kind + ".png" });
    await page.evaluate(() => window.broskiClean.set(false));
    ok(tag("a11y: the caption is the polite live region"), await page.evaluate(() => { const e = document.getElementById("livetext"); return e.getAttribute("aria-live") === "polite" && !document.getElementById("livebar").getAttribute("aria-live"); }));
    ok(tag("no page errors"), errs.length === 0, errs.slice(0, 3).join(" | "));
    await b.close();
  }
}
// reduced motion: no slide-in, no fades
{
  const b = await launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  await ctx.addInitScript(guard, { sr: false }); await ctx.addInitScript(vvGuard);
  const page = await ctx.newPage(); await page.route("**/api/tts", (r) => r.fulfill({ status: 200, contentType: "audio/wav", body: WAV }));
  await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(600);
  await page.click("#earbtn"); await page.waitForTimeout(400); await page.fill("#sayin", "hi"); await page.waitForTimeout(100);
  const rm = await page.evaluate(() => { const e = document.getElementById("livetext"), cs = getComputedStyle(e); return { anim: cs.animationName, trans: cs.transitionDuration, scroll: cs.scrollBehavior }; });
  ok("reduced motion: no slide-in animation, no fade transition, no smooth scroll", rm.anim === "none" && /^0s(, 0s)*$/.test(rm.trans) && rm.scroll === "auto", JSON.stringify(rm));
  await b.close();
}
console.log("\n" + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
