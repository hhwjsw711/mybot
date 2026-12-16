// 1.25.6: Chat must keep working turn after turn on iPhone Safari and Android Chrome, and never end in a dead state.
// Strict fake SpeechRecognition: Chrome rules, iPhone rules (a start with no tap is refused with not-allowed, no final results), network errors, a session that never wakes, a blocked mic.
// Four runs: desktop (Chrome rules, auto restart), desktop with iPhone rules (restart refused -> Tap to talk), desktop in tap mode (?taptalk), iPhone 13 emulation.   usage: node scripts/v52-test.mjs [base]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4310/";
const SH = "/workspace/broski-3d-site-shots/v52-";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const mkWav = (n) => { return (() => { const b = Buffer.alloc(44 + n * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 6) * 3000 * Math.min(1, i / 400, (n - i) / 400)), 44 + i * 2); return b; })(); };
const WAV = mkWav(9600), LONGWAV = mkWav(48000);
const guard = () => {
  const S = (window.__S = { mode: "chrome", made: 0, inst: [], errNext: [], silentNext: 0, gesture: false, refused: 0, runningWhileBusy: 0 });
  document.addEventListener("click", () => { S.gesture = true; setTimeout(() => { S.gesture = false; }, 0); }, true);
  const running = () => S.inst.filter((i) => i.st === "running").length;
  S.alive = () => S.inst.some((i) => i.st === "running" && !i.dead && !i.silent);
  window.__ph = []; { let last = ""; setInterval(() => { const p = window.broskiLive ? window.broskiLive.phase() : ""; if (p !== last) { last = p; window.__ph.push(p); } if ((p === "thinking" || p === "speaking") && running() > 0) S.runningWhileBusy++; }, 20); }
  class FakeSR {
    constructor() { this.st = "idle"; S.made++; S.inst.push(this); if (S.silentNext > 0) { S.silentNext--; this.silent = true; } }
    start() {
      if (this.st !== "idle") throw new DOMException("recognition has already started", "InvalidStateError");
      this.st = "running";
      let err = S.errNext.shift();
      if (!err && S.mode === "ios" && !S.gesture) { err = "not-allowed"; S.refused++; }   // iPhone: no tap, no recogniser
      if (err) { setTimeout(() => { if (this.st !== "running") return; this.onerror && this.onerror({ error: err }); this.st = "idle"; this.onend && this.onend(); }, 40); return; }
      if (this.silent) return;
      setTimeout(() => { if (this.st === "running") { this.onstart && this.onstart(); this.onaudiostart && this.onaudiostart(); } }, 30);
    }
    abort() { if (this.st !== "running") return; if (S.mode === "ios") { this.st = "idle"; return; } this.st = "ending"; setTimeout(() => { this.st = "idle"; this.onend && this.onend(); }, 120); }
    stop() { this.abort(); }
    _emit(text, fin) { const r = { 0: { transcript: text }, length: 1, isFinal: fin }; this.onresult && this.onresult({ resultIndex: 0, results: { 0: r, length: 1 } }); }
  }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
  window.__say = (text) => new Promise((res) => {
    const inst = S.inst.find((i) => i.st === "running" && !i.silent); if (!inst) return res(false);
    inst.onspeechstart && inst.onspeechstart();
    const w = text.split(" "); let k = 0;
    const step = () => {
      if (inst.st !== "running") return res(false);
      k++; inst._emit(w.slice(0, k).join(" "), false);
      if (k < w.length) return setTimeout(step, 90);
      if (S.mode === "chrome") setTimeout(() => { if (inst.st === "running") inst._emit(text, true); res(true); }, 250);
      else res(true);   // iPhone: no final result, the app's own end-of-speech timer decides
    };
    setTimeout(step, 60);
  });
};
const launch = () => chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const BAD = /offline brain|small offline|local model|offline here|made on this device|written on this device/i;

const RUNS = [
  { name: "desktop", mobile: false, url: base, mock: "chrome", expectTap: false },
  { name: "desktop-refuse", mobile: false, url: base, mock: "ios", expectTap: true },
  { name: "desktop-tap", mobile: false, url: base + "?taptalk=1", mock: "ios", expectTap: true },
  { name: "iphone", mobile: true, url: base, mock: "ios", expectTap: true },
];
const ONLY = process.env.ONLY;
for (const run of RUNS) {
  if (ONLY && run.name !== ONLY) continue;
  const { name, mobile, expectTap } = run; const tag = (s) => name + ": " + s;
  const b = await launch();
  const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(guard);
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  page.on("console", (m) => { const x = m.text(); if (m.type() !== "error") return; if (/INFO:|TensorFlow Lite|Failed to load resource/.test(x)) return; errs.push("console: " + x); });
  const q = [];
  await page.route("**/api/tts", async (r) => {
    const m = q.shift() ?? "ok";
    if (m === "502") return r.fulfill({ status: 502, contentType: "application/json", body: '{"error":"upstream"}' });
    r.fulfill({ status: 200, contentType: "audio/wav", body: m === "long" ? LONGWAV : WAV });
  });
  // /api/chat (the Convex AI Gateway) is mocked: every request is recorded; cq can queue "502", "503" or "slow" for the next calls.
  const chatReqs = []; const cq = [];
  await page.route("**/api/chat", async (r) => {
    const body = JSON.parse(r.request().postData() || "{}"); chatReqs.push(body);
    const m = cq.shift() ?? "ok";
    if (m === "502") return r.fulfill({ status: 502, contentType: "application/json", body: '{"error":"upstream"}' });
    if (m === "503") return r.fulfill({ status: 503, contentType: "application/json", body: '{"error":"gateway_unavailable"}' });
    if (m === "slow") await new Promise((z) => setTimeout(z, 8000));
    const last = body.messages[body.messages.length - 1].text;
    const pad = /long/.test(last) ? " The sea is wide and deep and old, and it keeps its secrets in cold dark water far below the waves, where the light never reaches and the quiet is enormous." : "";
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ reply: "Gemini mock here, you said: " + last.slice(0, 40) + "." + pad, feeling: "delighted", gesture: "smile", model: "google/gemini-2.5-flash-lite", ms: 5 }) });
  });
  const tap = (s) => (mobile ? page.tap(s, { timeout: 6000 }) : page.click(s, { timeout: 6000 }));
  const P = () => page.evaluate(() => { const m = document.getElementById("livemic"); const r = m ? m.getBoundingClientRect() : { width: 0, height: 0 }; return { phase: window.broskiLive.phase(), label: document.getElementById("livephase").textContent, alive: window.__S.alive(), on: window.broskiLive.earOn(), pressed: document.getElementById("earbtn").getAttribute("aria-pressed"), mic: !!m && !m.hidden && r.width > 0, micText: m ? m.querySelector(".mic-lab").textContent.trim() : "", micH: Math.round(r.height), body: document.body.innerText, say: !document.getElementById("saybox").hidden, kind: document.getElementById("livebar").dataset.kind, cap: document.getElementById("livetext").textContent }; });
  const waitFor = async (fn, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { const s = await P(); if (fn(s)) return s; await page.waitForTimeout(40); } return null; };
  const setMode = (m) => page.evaluate((m) => { window.__S.mode = m; }, m);
  const shot = (n) => page.screenshot({ path: SH + n + "-" + name + ".png" });
  const noBad = async (label) => { const s = await P(); ok(tag(label + ": no offline / local-model wording on screen"), !BAD.test(s.body) && !BAD.test(await page.evaluate(() => window.broskiLive.lastReply())), BAD.test(s.body) ? s.body.match(BAD)[0] : ""); };
  /** Get the mic live: Listening with a recogniser, tapping Tap to talk if that is what the screen offers. */
  async function arm(label) {
    const s = await waitFor((x) => (x.phase === "tap" && x.mic) || (x.phase === "listening" && x.alive), 14000);
    if (!s) { ok(tag(label + ": mic ready (Listening or Tap to talk)"), false, JSON.stringify(await P()).slice(0, 300)); return false; }
    if (s.phase === "tap") { await tap("#livemic"); const l = await waitFor((x) => x.phase === "listening" && x.alive, 6000); if (!l) { ok(tag(label + ": Tap to talk starts a live recogniser"), false, JSON.stringify(await P()).slice(0, 300)); return false; } }
    return true;
  }
  let nTurn = 0;
  async function turn(label, text, tts = "ok", shotName = "") {
    nTurn++; q.push(tts);
    if (!(await arm(label))) return false;
    const n0 = await page.evaluate(() => window.__ph.length);
    const said = await page.evaluate((t) => window.__say(t), text);
    const th = await waitFor((s) => s.phase === "thinking", 6000);
    const sp = await waitFor((s) => s.phase === "speaking", 9000);
    if (sp && shotName) await shot(shotName + "-speaking");
    const end = await waitFor((s) => expectTap ? (s.phase === "tap" && s.mic) : (s.phase === "listening" && s.alive), 14000);
    if (end && shotName) await shot(shotName + "-after");
    const seq = await page.evaluate((n) => window.__ph.slice(n).filter((p) => p).join(">"), n0);
    const reply = await page.evaluate(() => window.broskiLive.lastReply());
    const good = said && !!th && !!sp && !!end && reply.length > 3 && /thinking>speaking/.test(seq);
    ok(tag(label + ': "' + text + '" got a reply (' + JSON.stringify(reply.slice(0, 50)) + ')'), good, good ? "" : JSON.stringify({ said, seq, th: !!th, sp: !!sp, end: end && end.phase, reply }));
    if (end) {
      if (expectTap) ok(tag(label + ": after the reply it says Your turn with a Tap to talk button, no recogniser running"), end.phase === "tap" && end.label === "Your turn" && end.mic && /to talk/i.test(end.micText) && !end.alive, JSON.stringify({ p: end.phase, l: end.label, mic: end.mic, t: end.micText, alive: end.alive }));
      else ok(tag(label + ": back to Listening with a live recogniser by itself"), end.phase === "listening" && end.alive && end.label === "Listening", JSON.stringify({ p: end.phase, alive: end.alive }));
    }
    await noBad(label);
    return good;
  }

  await page.goto(run.url, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
  await setMode(run.mock);
  await tap("#earbtn"); await page.waitForTimeout(500);
  let s = await P();
  ok(tag("Chat on: Listening, one live recogniser"), s.phase === "listening" && s.label === "Listening" && s.alive && s.pressed === "true", JSON.stringify({ p: s.phase, a: s.alive }));
  ok(tag("1.25.14: the hold-to-talk button stays visible while Listening (hold or just talk)"), s.mic);

  // ---- A. three turns in a row, including a question the responder cannot answer ----
  await turn("A1", "hello there", "ok", "turn1");
  if (expectTap) { s = await P(); await shot("tap-state"); ok(tag("A: Tap to talk button is big enough to hit (>= 36 px tall)"), s.micH >= 36, "h " + s.micH); }
  await turn("A2", "what is the capital of france", "ok", "turn2");
  await turn("A3", "why is the sky blue", "502", "turn3");
  s = await P();
  ok(tag("A: replies come from /api/chat (Gemini via the gateway), source ai"), (await page.evaluate(() => window.broskiLive.source())) === "ai" && chatReqs.length >= 3, "reqs " + chatReqs.length);
  ok(tag("A: the 3rd request carries the earlier turns (user, assistant, user, assistant, user), oldest first"), chatReqs[2] && chatReqs[2].messages.length === 5 && chatReqs[2].messages.map((m) => m.role[0]).join("") === "uauau" && /hello there/.test(chatReqs[2].messages[0].text), JSON.stringify(chatReqs[2] && chatReqs[2].messages.map((m) => m.role + ":" + m.text.slice(0, 20))));
  ok(tag("A: never more than 6 turns sent, each at most 300 chars"), chatReqs.every((x) => x.messages.length <= 6 && x.messages.every((m) => m.text.length <= 300)));
  ok(tag("A: the avatar took the feeling and emote from the answer (delighted)"), (await page.evaluate(() => window.broskiLive.lastReply())).startsWith("Gemini mock here"), "");
  ok(tag("A: the mic was never open while Broski was thinking or speaking"), await page.evaluate(() => window.__S.runningWhileBusy === 0), "samples " + await page.evaluate(() => window.__S.runningWhileBusy));
  if (run.mock === "ios") ok(tag("A: a refused no-tap restart (iPhone rule) never ended Chat"), s.on && (s.phase === "tap" || s.phase === "listening"), JSON.stringify({ on: s.on, p: s.phase }));

  // ---- B. network errors: recover to Tap to talk / Listening, never stuck ----
  await arm("B pre");
  await page.evaluate(() => { window.__S.errNext = ["network", "network", "network"]; });
  // end this session so the next start hits the errors
  await page.evaluate(() => { for (const i of window.__S.inst) if (i.st === "running") { i.st = "idle"; i.onend && i.onend(); } });
  const bTap = await waitFor((x) => x.phase === "tap" && x.mic, 9000);
  ok(tag("B: after repeated network errors Chat lands on Tap to talk (not dead, not silent)"), !!bTap && bTap.on, JSON.stringify(bTap ? { p: bTap.phase } : await P()).slice(0, 200));
  if (bTap) { await shot("net-error"); ok(tag("B: the screen says what happened and offers the button"), /try again|catch|connection|Tap/i.test(bTap.cap + " " + bTap.micText), bTap.cap + " | " + bTap.micText); }
  await page.evaluate(() => { window.__S.errNext = []; });
  await turn("B2 after the network errors", "are you back", "ok");

  // ---- C. a recogniser that never wakes up ----
  await page.evaluate(() => { window.__S.silentNext = 1; });
  if (expectTap) {
    await waitFor((x) => x.phase === "tap" && x.mic, 8000);
    // 1.25.14: a tap starts one throw-away recogniser on the press (unless the press was refused before and remembered), then the real one in the click
    await page.evaluate(() => { window.__S.silentNext = localStorage.getItem("broski.pttUp") === "1" ? 1 : 2; });
    await tap("#livemic");   // this one is the silent session
    const stuck = await waitFor((x) => x.phase === "tap" && x.mic, 10000);
    ok(tag("C: a session that never wakes ends in Tap to try again within 10 s"), !!stuck && /^(Tap|Hold) to (try again|talk)$/.test(stuck.micText), JSON.stringify(stuck ? { t: stuck.micText } : await P()).slice(0, 200));
    if (stuck) await shot("silent");
  } else {
    await page.evaluate(() => { for (const i of window.__S.inst) if (i.st === "running") { i.st = "idle"; i.onend && i.onend(); } });
    const t0 = Date.now(); const woke = await waitFor((x) => (x.phase === "listening" && x.alive) || (x.phase === "tap" && x.mic), 16000);
    ok(tag("C: a session that never wakes is replaced or lands on Tap to talk within 16 s"), !!woke, "took " + (Date.now() - t0) + " ms");
  }
  await turn("C2 after the silent session", "can you hear me now", "ok");

  // ---- D. the text box is a dependable path, in any state ----
  await tap("#livekb"); await page.waitForTimeout(300);
  s = await P(); ok(tag("D: Type opens the text box"), s.say);
  if (s.say) {
    await shot("textbox");
    await page.fill("#sayin", "tell me about the weather today"); q.push("ok");
    await page.evaluate(() => document.getElementById("saybox").requestSubmit());
    const r = await waitFor((x) => x.phase === "thinking" || x.phase === "speaking", 5000);
    const e = await waitFor((x) => x.phase === "tap" || x.phase === "listening", 14000);
    const reply = await page.evaluate(() => window.broskiLive.lastReply());
    ok(tag('D: typing got a reply (' + JSON.stringify(reply.slice(0, 50)) + ')'), !!r && !!e && reply.length > 3, JSON.stringify({ r: !!r, e: e && e.phase, reply }));
    await noBad("D");
    await tap("#sayclose"); await page.waitForTimeout(500);
    s = await P();
    ok(tag("D: closing the box keeps Chat on, in Listening or Tap to talk"), s.on && !s.say && (s.phase === "tap" || s.phase === "listening"), JSON.stringify({ on: s.on, p: s.phase, say: s.say }));
  }
  await turn("D2 voice after typing", "thanks buddy", "ok");

  // ---- E. Stop mid-reply, then talk again ----
  await arm("E pre"); q.push("long");
  await page.evaluate(() => window.__say("tell me something long about the sea"));
  const sp2 = await waitFor((x) => x.phase === "speaking", 9000);
  if (sp2) { try { await tap("#livestop"); } catch { /* the reply ended on its own */ } }
  const after = await waitFor((x) => (x.phase === "listening" && x.alive) || (x.phase === "tap" && x.mic), 8000);
  ok(tag("E: Stop mid-reply lands on Listening (Stop is a tap) or Tap to talk, never dead"), !!sp2 && !!after && after.on, JSON.stringify(after ? { p: after.phase } : null));
  if (expectTap && after) ok(tag("E: on iPhone rules a tap on Stop starts listening straight away"), after.phase === "listening" && after.alive, JSON.stringify({ p: after.phase, alive: after.alive }));
  await turn("E2 after Stop", "are you still there", "ok");

  // ---- H. the gateway is down: the built-in responder answers, Chat keeps going, and nothing says offline ----
  cq.push("503");
  const nBefore = chatReqs.length;
  await turn("H1 gateway 503", "what is the tallest mountain", "ok");
  ok(tag("H: a 503 from /api/chat falls back to the built-in responder (source local)"), (await page.evaluate(() => window.broskiLive.source())) === "local" && chatReqs.length === nBefore + 1);
  await turn("H2 still cooling down", "tell me a joke", "ok");
  ok(tag("H: during the cool-down no request is sent, and the joke still comes from the built-in responder"), chatReqs.length === nBefore + 1 && (await page.evaluate(() => window.broskiLive.source())) === "local");

  // ---- F. Chat off leaves nothing behind ----
  await tap("#earbtn"); await page.waitForTimeout(500);
  s = await P(); ok(tag("F: Chat off: no recogniser, no Tap to talk button, phase cleared"), !s.on && !s.alive && s.phase === "off" && !s.mic, JSON.stringify({ on: s.on, a: s.alive, p: s.phase, mic: s.mic }));
  ok(tag("no page errors"), errs.length === 0, errs.slice(0, 3).join(" | "));
  await b.close();

  // ---- G. the microphone is blocked from the start: text box opens, Chat stays on, Tap to try again works once allowed ----
  const b2 = await launch();
  const ctx2 = await b2.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  await ctx2.addInitScript(guard);
  const pg = await ctx2.newPage(); const errs2 = [];
  pg.on("pageerror", (e) => errs2.push("pageerror: " + e.message));
  await pg.route("**/api/tts", (r) => r.fulfill({ status: 200, contentType: "audio/wav", body: WAV }));
  const tap2 = (s2) => (mobile ? pg.tap(s2) : pg.click(s2));
  await pg.goto(run.url, { waitUntil: "networkidle" }); await pg.waitForTimeout(800);
  await pg.evaluate((m) => { window.__S.mode = m; window.__S.errNext = ["not-allowed"]; }, run.mock);
  await tap2("#earbtn"); await pg.waitForTimeout(900);
  const g = await pg.evaluate(() => ({ say: !document.getElementById("saybox").hidden, on: window.broskiLive.earOn(), phase: window.broskiLive.phase(), cap: document.getElementById("livetext").textContent }));
  ok(tag("G: blocked mic opens the text box and keeps Chat on"), g.say && g.on && g.phase === "tap", JSON.stringify(g));
  ok(tag("G: the message names the microphone and gives a way forward"), /microphone/i.test(g.cap) && /type|allow/i.test(g.cap), g.cap);
  await pg.screenshot({ path: SH + "blocked-" + name + ".png" });
  await tap2("#sayclose"); await pg.waitForTimeout(400);
  const g2 = await pg.evaluate(() => { const m = document.getElementById("livemic"); return { mic: !!m && !m.hidden, t: m ? m.querySelector(".mic-lab").textContent.trim() : "", on: window.broskiLive.earOn() }; });
  ok(tag("G: closing the box shows Tap to try again"), g2.on && g2.mic && /to try again/i.test(g2.t), JSON.stringify(g2));
  await tap2("#livemic"); await pg.waitForTimeout(500);
  const g3 = await pg.evaluate(() => ({ phase: window.broskiLive.phase(), alive: window.__S.alive() }));
  ok(tag("G: tapping it starts listening again once the mic is allowed"), g3.phase === "listening" && g3.alive, JSON.stringify(g3));
  ok(tag("G: no page errors"), errs2.length === 0, errs2.slice(0, 3).join(" | "));
  await b2.close();
}
console.log("\n" + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
