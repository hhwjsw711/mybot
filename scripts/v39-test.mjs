// 1.22.7: Chat must keep listening turn after turn. Strict fake SpeechRecognition (Chrome rules, iPhone-style dead reuse, self-ending sessions,
// a session that never wakes) + mocked /api/tts (ok, 502, slow). Desktop + iPhone 13 emulation.   usage: node scripts/v39-test.mjs [base] [--expect-fail]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4310/";
const SH = "/workspace/broski-3d-site-shots/v39-";
let fails = 0, passes = 0; const expectFail = process.argv.includes("--expect-fail");
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
// 1.2 s WAV, 8 kHz mono, a soft tone
const WAV = (() => { const n = 9600, b = Buffer.alloc(44 + n * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(9000 * Math.sin(i * 0.35) * Math.sin(Math.PI * i / n)), 44 + i * 2); return b; })();
const guard = () => {
  const S = (window.__S = { mode: "chrome", made: 0, maxRunning: 0, silentNext: 0, inst: [] });
  const running = () => S.inst.filter((i) => i.st === "running").length;
  S.alive = () => S.inst.some((i) => i.st === "running" && !i.dead && !i.silent);
  window.__ph = []; { let last = ""; setInterval(() => { const p = window.broskiLive ? window.broskiLive.phase() : ""; if (p !== last) { last = p; window.__ph.push(p); } }, 20); }
  class FakeSR {
    constructor() { this.st = "idle"; this.dead = false; S.made++; S.inst.push(this); if (S.silentNext > 0) { S.silentNext--; this.silent = true; } }
    start() {
      if (this.st !== "idle") throw new DOMException("recognition has already started", "InvalidStateError");
      this.st = "running"; S.maxRunning = Math.max(S.maxRunning, running());
      if (this.dead || this.silent) return;
      setTimeout(() => { if (this.st === "running") { this.onstart && this.onstart(); this.onaudiostart && this.onaudiostart(); } }, 30);
    }
    abort() { if (this.st !== "running") return; if (S.mode === "ios-dead") { this.st = "idle"; this.dead = true; return; } this.st = "ending"; setTimeout(() => { this.st = "idle"; this.onend && this.onend(); }, 120); }
    stop() { this.abort(); }
    _emit(text, fin) { const r = { 0: { transcript: text }, length: 1, isFinal: fin }; this.onresult && this.onresult({ resultIndex: 0, results: { 0: r, length: 1 } }); }
  }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
  // say(): interim words, then a final (chrome), nothing (ios-*: the app's endpoint timer decides) or the session ending by itself (ios-end).
  window.__say = (text) => new Promise((res) => {
    const inst = S.inst.find((i) => i.st === "running" && !i.dead && !i.silent); if (!inst) return res(false);
    inst.onspeechstart && inst.onspeechstart();
    const w = text.split(" "); let k = 0;
    const step = () => {
      if (inst.st !== "running") return res(false);
      k++; inst._emit(w.slice(0, k).join(" "), false);
      if (k < w.length) return setTimeout(step, 90);
      if (S.mode === "chrome") setTimeout(() => { if (inst.st === "running") inst._emit(text, true); res(true); }, 250);
      else if (S.mode === "ios-end") setTimeout(() => { if (inst.st === "running") { inst.st = "idle"; inst.onend && inst.onend(); } res(true); }, 400);
      else res(true);
    };
    setTimeout(step, 60);
  });
};
const launch = () => chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });

for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone"; const tag = (s) => vp + ": " + s;
  const b = await launch();
  const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(guard);
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  page.on("console", (m) => { const x = m.text(); if (m.type() !== "error") return; if (/INFO:|TensorFlow Lite|Failed to load resource/.test(x)) return; errs.push("console: " + x); });
  const q = []; const reqs = [];
  await page.route("**/api/tts", async (r) => {
    const m = q.shift() ?? "ok"; reqs.push(m);
    if (m === "slow") await new Promise((z) => setTimeout(z, 2500));
    if (m === "502") return r.fulfill({ status: 502, contentType: "application/json", body: '{"error":"upstream"}' });
    r.fulfill({ status: 200, contentType: "audio/wav", body: WAV });
  });
  const tap = (s) => (mobile ? page.tap(s) : page.click(s));
  const P = () => page.evaluate(() => ({ phase: window.broskiLive.phase(), label: document.getElementById("livephase").textContent, alive: window.__S.alive(), on: window.broskiLive.earOn(), pressed: document.getElementById("earbtn").getAttribute("aria-pressed"), stop: !document.getElementById("livestop").hidden, made: window.__S.made, maxRunning: window.__S.maxRunning, cap: document.getElementById("livetext").textContent }));
  const waitFor = async (fn, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { const s = await P(); if (fn(s)) return s; await page.waitForTimeout(40); } return null; };
  const setMode = (m) => page.evaluate((m) => { window.__S.mode = m; }, m);
  let turnNo = 0;
  // one full turn: say it, expect Thinking -> Speaking -> Listening again with a live recogniser
  async function turn(label, text, tts = "ok", shot = "") {
    turnNo++; q.push(tts);
    const ready = await waitFor((s) => s.phase === "listening" && s.alive, 14000);
    if (!ready) { ok(tag(label + ": recogniser is listening before the turn"), false, JSON.stringify(await P())); return false; }
    const n0 = await page.evaluate(() => window.__ph.length);
    const said = await page.evaluate((t) => window.__say(t), text);
    const th = await waitFor((s) => s.phase === "thinking", 6000);
    if (th && shot) await page.screenshot({ path: SH + shot + "-thinking-" + vp + ".png" });
    const sp = await waitFor((s) => s.phase === "speaking", 8000);
    if (sp && shot) await page.screenshot({ path: SH + shot + "-speaking-" + vp + ".png" });
    const back = await waitFor((s) => s.phase === "listening" && s.alive, 14000);
    if (back && shot) await page.screenshot({ path: SH + shot + "-listening-" + vp + ".png" });
    const seq = await page.evaluate((n) => window.__ph.slice(n).filter((p) => p).join(">"), n0);
    const good = said && /^(listening>)?thinking>speaking>listening$/.test(seq) && !!back && back.on && back.pressed === "true" && back.label === "Listening";
    ok(tag(label + ': "' + text + '" answered, back to Listening with a live recogniser'), good, good ? "" : JSON.stringify({ said, seq, back }));
    return good;
  }

  await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
  ok(tag("Chat button reads Chat"), (await page.textContent("#earbtn")).trim().toLowerCase().includes("chat"));
  await tap("#earbtn"); await page.waitForTimeout(500);
  let s = await P();
  ok(tag("Chat on: Listening shown, one recogniser running"), s.phase === "listening" && s.label === "Listening" && s.alive && s.pressed === "true", JSON.stringify(s));

  // ---- A. Chrome rules, ElevenLabs path: 4 turns in a row ----
  for (let i = 1; i <= 4; i++) await turn("A" + i + " chrome+voice", ["hello there", "what is your name", "tell me a joke", "I feel great today"][i - 1], "ok", i === 3 ? "turn3" : "");
  s = await P(); ok(tag("A: never more than one recogniser running at once"), s.maxRunning <= 1, "max " + s.maxRunning);
  ok(tag("A: a fresh recogniser for each listening session (more than 4 made)"), s.made >= 5, "made " + s.made);

  // ---- B. iPhone-style: a recogniser that is aborted comes back dead if it is reused; no final result, the app's own endpoint decides ----
  await setMode("ios-dead");
  for (let i = 1; i <= 3; i++) await turn("B" + i + " ios-dead", ["good morning", "how are you", "thanks buddy"][i - 1], "ok");
  // ---- C. the session ends by itself right after you stop (no final) ----
  await setMode("ios-end");
  for (let i = 1; i <= 3; i++) await turn("C" + i + " ios-end", ["can you hear me", "this is going well", "one more please"][i - 1], "ok");
  await setMode("chrome");
  // ---- D. the voice fails or is slow: device voice answers, Chat keeps going ----
  await turn("D1 voice 502", "say something", "502");
  await turn("D2 voice slow", "and another", "slow");
  await turn("D3 voice ok again", "welcome back", "ok");
  // ---- E. Stop in the middle of a reply, then talk again ----
  q.push("ok"); await waitFor((x) => x.phase === "listening" && x.alive, 10000);
  await page.evaluate(() => window.__say("tell me something long about the sea"));
  const sp2 = await waitFor((x) => x.phase === "speaking", 8000);
  if (sp2) { await tap("#livestop"); }
  const after = await waitFor((x) => x.phase === "listening" && x.alive, 6000);
  ok(tag("E: Stop mid-reply goes straight back to Listening with a live recogniser"), !!sp2 && !!after && after.on, JSON.stringify(after));
  await turn("E2 after Stop", "are you still there", "ok");
  // ---- F. a new recogniser that never wakes up is replaced within 8 s ----
  await page.evaluate(() => { window.__S.silentNext = 1; });
  const m0 = await page.evaluate(() => window.__S.made);
  q.push("ok");
  await waitFor((x) => x.phase === "listening" && x.alive, 10000);
  await page.evaluate(() => window.__say("warming up"));
  await waitFor((x) => x.phase === "thinking", 6000); await waitFor((x) => x.phase === "listening", 14000);
  // the next session is the silent one
  const t0 = Date.now(); const woke = await waitFor((x) => x.phase === "listening" && x.alive, 14000);
  const st = await page.evaluate(() => (window.broskiLive.recStats ? window.broskiLive.recStats() : null));
  ok(tag("F: a recogniser that never starts is replaced by a working one within 9 s"), !!woke && Date.now() - t0 < 9000, "took " + (Date.now() - t0) + " ms; stats " + JSON.stringify(st));
  await turn("F2 after the replacement", "can you hear me now", "ok");
  // ---- G. nothing is left behind ----
  await tap("#earbtn"); await page.waitForTimeout(500);
  s = await P(); ok(tag("G: Chat off: no recogniser running, phase cleared"), !s.on && !s.alive && s.phase === "off" && s.label === "", JSON.stringify(s));
  ok(tag("no page errors"), errs.length === 0, errs.slice(0, 3).join(" | "));
  await b.close();
}
console.log("\n" + passes + " passed, " + fails + " failed");
if (expectFail) { console.log(fails > 0 ? "expected: the old build fails" : "UNEXPECTED: the old build passed"); process.exit(fails > 0 ? 0 : 1); }
process.exit(fails ? 1 : 0);
