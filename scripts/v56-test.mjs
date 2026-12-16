// 1.25.11 voice loop (button labels updated for the 1.25.14 hold-to-talk button): a scripted 10-turn conversation plus every failure path, on desktop (Chrome rules) and iPhone 13 (one tap per turn).
// Fake SpeechRecognition (iPhone: refuses starts without a tap, repeats the phrase in each new result, no final results), mocked /api/chat and /api/tts,
// and a speaker-echo model (any recogniser left running while Emily's audio plays hears her). usage: node scripts/v56-test.mjs [base] [desktop|iphone]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4310/"; const dev = process.argv[3] ?? "desktop"; const mobile = dev === "iphone";
const mkWav = (n) => { const b = Buffer.alloc(44 + n * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 6) * 3000 * Math.min(1, i / 400, (n - i) / 400)), 44 + i * 2); return b; };
const WAV = mkWav(16000), LONGWAV = mkWav(96000);
const guard = (ios) => {
  const S = (window.__S = { ios, inst: [], errNext: [], gesture: false, refused: 0, echo: 0 });
  document.addEventListener("click", () => { S.gesture = true; setTimeout(() => { S.gesture = false; }, 0); }, true);
  class FakeSR {
    constructor() { this.st = "idle"; S.inst.push(this); this.results = []; }
    start() {
      if (this.st !== "idle") throw new DOMException("already started", "InvalidStateError");
      this.st = "running"; let err = S.errNext.shift();
      if (!err && S.ios && !S.gesture) { err = "not-allowed"; S.refused++; }
      if (err) { setTimeout(() => { if (this.st !== "running") return; this.onerror && this.onerror({ error: err }); this.st = "idle"; this.onend && this.onend(); }, 40); return; }
      setTimeout(() => { if (this.st === "running") { this.onstart && this.onstart(); this.onaudiostart && this.onaudiostart(); } }, 30);
      if (!ios) this.ns = setTimeout(() => { if (this.st === "running" && !this.results.length) { this.onerror && this.onerror({ error: "no-speech" }); this.st = "idle"; this.onend && this.onend(); } }, 8000);   // Chrome: no-speech after ~8 s
    }
    abort() { if (this.st !== "running") return; clearTimeout(this.ns); this.st = "ending"; setTimeout(() => { this.st = "idle"; this.onend && this.onend(); }, ios ? 10 : 120); }
    stop() { this.abort(); }
    _emit(text, fin) {
      // iOS Safari with continuous=true: each new result repeats the whole phrase so far (documented WebKit behaviour), Chrome replaces the last interim
      if (S.ios && this.results.length && this.results[this.results.length - 1].isFinal === false && this.results.length < 3 && text.split(" ").length % 3 === 0) this.results.push({ 0: { transcript: text }, length: 1, isFinal: fin });
      else if (this.results.length && !this.results[this.results.length - 1].isFinal) this.results[this.results.length - 1] = { 0: { transcript: (S.ios && this.results.length > 1 ? " " : "") + text }, length: 1, isFinal: fin };
      else this.results.push({ 0: { transcript: text }, length: 1, isFinal: fin });
      const res = { length: this.results.length }; this.results.forEach((r, i) => { res[i] = r; });
      this.onresult && this.onresult({ resultIndex: Math.max(0, this.results.length - 1), results: res });
    }
  }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
  // speaker echo: while Emily's audio element plays, any running recogniser hears her
  setInterval(() => { const a = [...document.querySelectorAll("audio")]; const playing = window.broskiLive && window.broskiLive.voice && window.broskiLive.voice.playing; if (!playing) return; for (const i of S.inst) if (i.st === "running" && !i.echoed) { i.echoed = true; S.echo++; i._emit("emily voice echo", !S.ios); } }, 100);
  window.__say = (text, gapAt = -1, gapMs = 0) => new Promise((res) => {
    const inst = S.inst.find((i) => i.st === "running"); if (!inst) return res(false);
    inst.onspeechstart && inst.onspeechstart();
    const w = text.split(" "); let k = 0;
    const step = () => { if (inst.st !== "running") return res("cut@" + k); k++; inst._emit(w.slice(0, k).join(" "), false); if (k < w.length) return setTimeout(step, k === gapAt ? gapMs : 120); if (!S.ios) setTimeout(() => { if (inst.st === "running") inst._emit(text, true); res(true); }, 300); else res(true); };
    setTimeout(step, 60);
  });
};
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"] } : { viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(guard, mobile);
const page = await ctx.newPage(); const errs = []; page.on("pageerror", (e) => errs.push(e.message));
const tq = [], cq = []; const sent = [];
await page.route("**/api/tts", async (r) => { const m = tq.shift() ?? "ok"; if (m === "502") return r.fulfill({ status: 502, contentType: "application/json", body: '{"error":"upstream"}' }); if (m === "429") return r.fulfill({ status: 429, contentType: "application/json", body: '{"error":"rate","retryAfter":40}' }); r.fulfill({ status: 200, contentType: "audio/wav", body: m === "long" ? LONGWAV : WAV }); });
await page.route("**/api/chat", async (r) => { const body = JSON.parse(r.request().postData() || "{}"); const last = body.messages[body.messages.length - 1].text; sent.push(last); const m = cq.shift() ?? "ok"; if (m === "slow") await new Promise((z) => setTimeout(z, 8000)); if (m === "502") return r.fulfill({ status: 502, contentType: "application/json", body: '{"error":"upstream"}' }); try { await r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ reply: "AI reply to: " + last.slice(0, 40), feeling: "delighted", gesture: "smile" }) }); } catch {} });
await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(1500);
const st = () => page.evaluate(() => ({ phase: window.broskiLive.phase(), src: window.broskiLive.source(), reply: window.broskiLive.lastReply(), voice: window.broskiLive.voice.state().last, alive: window.__S.inst.some((i) => i.st === "running"), cap: document.getElementById("livetext").textContent }));
const waitFor = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { const s = await st(); if (fn(s)) return s; await page.waitForTimeout(60); } return null; };
const tap = (s) => (mobile ? page.tap(s) : page.click(s));
await tap("#earbtn");
const turns = [
  { t: "hi emily how are you" },
  { t: "SILENCE", silence: true },
  { t: "tell me a joke please", tts: "502" },
  { t: "what is your favourite colour", chat: "slow" },
  { t: "do you like music" },
  { t: "i went to the park today and then", gapAt: 5, gapMs: 1100 },
  { t: "what can you do", barge: true },
  { t: "my name is wayne", tts: "429" },
  { t: "what is my name" },
  { t: "goodbye emily" },
];
const out = [];
for (const [i, tu] of turns.entries()) {
  // get the mic live
  let s = await waitFor((x) => (x.phase === "listening" && x.alive) || x.phase === "tap", 15000);
  if (s && s.phase === "tap") { await tap("#livemic").catch(() => {}); s = await waitFor((x) => x.phase === "listening" && x.alive, 5000); }
  if (!s) { out.push({ i, t: tu.t, ok: false, why: "mic never ready", st: await st() }); continue; }
  if (tu.silence) { const r = await waitFor((x) => x.phase !== "listening", 10000); out.push({ i, t: tu.t, ok: true, after: (await st()).phase, cap: (await st()).cap.slice(0, 60) }); continue; }
  if (tu.tts) tq.push(tu.tts); if (tu.chat) cq.push(tu.chat);
  const n0 = sent.length; const prevReply = (await st()).reply;
  const said = await page.evaluate(([t, g, m]) => window.__say(t, g, m), [tu.t, tu.gapAt ?? -1, tu.gapMs ?? 0]);
  if (tu.barge) { await waitFor((x) => x.phase === "speaking", 9000); const before = await st(); const r2 = await page.evaluate(() => window.__say("wait stop")); out.push({ i, t: "barge-in while speaking", heard: r2, phase: before.phase }); }
  const sp = await waitFor((x) => x.phase === "speaking", 12000);
  const end = await waitFor((x) => x.phase === "listening" || x.phase === "tap", 20000);
  const f = await st();
  out.push({ i, t: tu.t, said, sentToModel: sent.slice(n0), spoke: !!sp, src: f.src, voice: f.voice, reply: f.reply.slice(0, 50), end: end && end.phase, ok: !!sp && !!end && f.reply !== prevReply && f.src === "ai" });
}
let passes = 0, fails = 0; const SH = "/workspace/broski-3d-site-shots/v56-";
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + dev + ": " + name + (info ? "  " + info : "")); };
const conv = out.filter((o) => o.t !== "SILENCE" && o.t !== "barge-in while speaking");
for (const o of conv) ok("turn " + o.i + ' "' + o.t + '" spoke a reply and came back to ' + (mobile ? "Your turn" : "Listening"), o.spoke && o.end === (mobile ? "tap" : "listening"), JSON.stringify(o).slice(0, 240));
ok("10-turn script: 9 spoken turns completed", conv.filter((o) => o.spoke && o.end).length === 9, String(conv.filter((o) => o.spoke && o.end).length));
ok("every turn used the model (slow 8 s gateway reply still lands, no local cooldown after it)", conv.every((o) => o.src === "ai"), conv.map((o) => o.src).join(","));
ok("words go to the model once, never doubled", conv.every((o) => o.sentToModel.length === 1 && o.sentToModel[0] === o.t), JSON.stringify(conv.map((o) => o.sentToModel)));
ok("a 1.1 s pause mid-sentence does not cut the sentence", conv.find((o) => o.i === 5)?.sentToModel[0] === "i went to the park today and then");
ok("TTS 502 falls back to the device voice for that reply only", conv.find((o) => o.i === 2)?.voice === "device" && conv.find((o) => o.i === 3)?.voice === "eleven", conv.map((o) => o.voice).join(","));
ok("TTS 429 uses the device voice while it cools down", conv.find((o) => o.i === 7)?.voice === "device");
const sil = out.find((o) => o.t === "SILENCE");
ok("silence leaves Chat usable (" + (mobile ? "listening, then Your turn" : "listening, the mic restarts") + ")", sil && (sil.after === "listening" || sil.after === "tap"));
const S = await page.evaluate(() => ({ echo: window.__S.echo, refused: window.__S.refused, made: window.__S.inst.length }));
ok("Emily never heard her own voice (no recogniser running while her audio played)", S.echo === 0, JSON.stringify(S));
ok("no page errors in the 10-turn run", errs.length === 0, errs.slice(0, 2).join(" | "));
await page.screenshot({ path: SH + "after10-" + dev + ".png" });

// ---- failure paths, each must end in a usable state ----
const vs = () => page.evaluate(() => ({ v: window.broskiLive.voiceState(), phase: window.broskiLive.phase(), chip: document.getElementById("livephase").textContent, mic: (() => { const m = document.getElementById("livemic"); return !!m && !m.hidden ? m.querySelector(".mic-lab").textContent.trim() : ""; })(), dv: document.getElementById("livebar").dataset.vstate, pressed: document.getElementById("earbtn").getAttribute("aria-pressed"), running: window.__S.inst.filter((i) => i.st === "running").length, say: !document.getElementById("saybox").hidden }));
const waitV = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { const s = await vs(); if (fn(s)) return s; await page.waitForTimeout(60); } return await vs(); };
async function ready() { let s = await waitV((x) => (x.phase === "listening" && x.running > 0) || x.phase === "tap", 15000); if (s.phase === "tap") { await tap("#livemic"); s = await waitV((x) => x.phase === "listening" && x.running > 0, 5000); } return s.phase === "listening" && s.running > 0; }
// network errors twice -> error state with Tap to try again, then a tap recovers
await ready();
await page.evaluate(() => { window.__S.errNext = ["network", "network", "network"]; const i = window.__S.inst.find((x) => x.st === "running"); i.onerror({ error: "network" }); i.st = "idle"; i.onend(); });
let e1 = await waitV((x) => x.v === "error", 9000);
ok("two network errors land on the error state: chip Mic paused, Tap to try again", e1.v === "error" && e1.dv === "error" && /paused/i.test(e1.chip) && /to try again/i.test(e1.mic), JSON.stringify(e1));
ok("Chat stays on (ear button still pressed) in the error state", e1.pressed === "true");
await page.screenshot({ path: SH + "error-" + dev + ".png" });
await page.evaluate(() => { window.__S.errNext = []; });
await tap("#livemic"); let e2 = await waitV((x) => x.phase === "listening" && x.running > 0, 5000);
ok("Tap to try again recovers to Listening with a live mic", e2.v === "listening" && e2.running > 0, JSON.stringify(e2));
// no-speech and aborted errors are normal: desktop restarts, iPhone goes to Your turn (not error)
await page.evaluate(() => { const i = window.__S.inst.find((x) => x.st === "running"); i.onerror({ error: "no-speech" }); i.st = "idle"; i.onend(); });
let e3 = await waitV((x) => mobile ? x.phase === "tap" : (x.phase === "listening" && x.running > 0), 6000);
ok("no-speech is not an error: " + (mobile ? "Your turn" : "the mic reopens"), mobile ? e3.v === "your-turn" && /to talk/i.test(e3.mic) : e3.v === "listening" && e3.running > 0, JSON.stringify(e3));
if (mobile) await page.screenshot({ path: SH + "yourturn-" + dev + ".png" });
await ready();
await page.evaluate(() => { const i = window.__S.inst.find((x) => x.st === "running"); i.onerror({ error: "aborted" }); i.st = "idle"; i.onend(); });
let e4 = await waitV((x) => mobile ? x.phase === "tap" : (x.phase === "listening" && x.running > 0), 6000);
ok("aborted is not an error either", e4.v === (mobile ? "your-turn" : "listening"), JSON.stringify(e4));
// chat 502 -> built-in reply this turn, model again next turn
await ready(); cq.push("502");
await page.evaluate(() => window.__say("are you there emily")); await waitV((x) => x.phase === "speaking", 12000); await waitV((x) => x.phase === "listening" || x.phase === "tap", 20000);
const s502 = await st();
await ready(); await page.evaluate(() => window.__say("tell me something nice")); await waitV((x) => x.phase === "speaking", 12000); await waitV((x) => x.phase === "listening" || x.phase === "tap", 20000);
const s502b = await st();
ok("gateway 502: that turn still gets a spoken built-in reply", s502.src === "local" && s502.reply.length > 3, JSON.stringify(s502).slice(0, 160));
ok("gateway 502: the next turn uses the model again", s502b.src === "ai" && /tell me something nice/.test(s502b.reply), JSON.stringify(s502b).slice(0, 160));
// echo: a recogniser that hears her last reply is ignored and Chat keeps going
await ready();
const lastR = (await st()).reply;
await page.evaluate((t) => window.__say(t), lastR); await page.waitForTimeout(2600);
const ec = await vs();
ok("hearing her own last reply is ignored (no new turn)", (await st()).reply === lastR && (ec.phase === "listening" || ec.phase === "tap"), JSON.stringify(ec));
// Stop while speaking (barge-in by tap): she stops and the mic opens at once (the tap is the gesture on iPhone)
await ready(); tq.push("long");
await page.evaluate(() => window.__say("tell me a long story"));
const spk = await waitV((x) => x.phase === "speaking", 12000);
ok("while speaking: state speaking and no recogniser running", spk.v === "speaking" && spk.running === 0, JSON.stringify(spk));
await page.screenshot({ path: SH + "speaking-" + dev + ".png" });
await tap("#livestop"); const bi = await waitV((x) => x.phase === "listening" && x.running > 0, 5000);
ok("Stop while she talks: she stops and Listening starts right away", bi.v === "listening" && bi.running > 0 && !(await page.evaluate(() => window.broskiLive.voice.playing)), JSON.stringify(bi));
await page.screenshot({ path: SH + "listening-" + dev + ".png" });
// thinking state is visible
cq.push("slow"); await page.evaluate(() => window.__say("what do you think about cats"));
const thk = await waitV((x) => x.phase === "thinking", 6000);
ok("thinking shows its own state and chip, mic closed", thk.v === "thinking" && /Thinking/i.test(thk.chip) && thk.running === 0, JSON.stringify(thk));
await page.screenshot({ path: SH + "thinking-" + dev + ".png" });
await waitV((x) => x.phase === "listening" || x.phase === "tap", 25000);
// chat off -> idle
await tap("#earbtn"); const off = await vs();
ok("Chat off returns to idle with no recogniser", off.v === "idle" && off.running === 0 && off.pressed === "false", JSON.stringify(off));
const log = await page.evaluate(() => window.broskiLive.voiceLog());
ok("the voice log recorded the transitions", log.some((l) => /listening > thinking/.test(l)) && log.some((l) => /thinking > speaking/.test(l)) && log.some((l) => /> error/.test(l)), log.length + " lines");
ok("no page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
await b.close();

// ---- blocked mic before any turn, and the ?voicedebug=1 panel ----
{
  const b2 = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
  const c2 = await b2.newContext(mobile ? { ...devices["iPhone 13"] } : { viewport: { width: 1280, height: 800 } });
  await c2.addInitScript(guard, mobile); const p2 = await c2.newPage();
  await p2.goto(base + "?voicedebug=1", { waitUntil: "networkidle" }); await p2.waitForTimeout(1200);
  ok("debug panel hidden until Chat starts", (await p2.locator("#voicedebug").count()) === 0);
  await p2.evaluate(() => { window.__S.errNext = ["not-allowed"]; });
  await (mobile ? p2.tap("#earbtn") : p2.click("#earbtn")); await p2.waitForTimeout(1200);
  const g = await p2.evaluate(() => ({ v: window.broskiLive.voiceState(), say: !document.getElementById("saybox").hidden, on: window.broskiLive.earOn(), dbg: document.getElementById("voicedebug")?.textContent ?? "" }));
  ok("blocked mic before any turn: error state, the text box opens, Chat stays on", g.v === "error" && g.say && g.on, JSON.stringify(g).slice(0, 200));
  ok("?voicedebug=1 shows the state transitions", /idle > listening/.test(g.dbg) && /> error/.test(g.dbg) && /mic error: not-allowed/.test(g.dbg), g.dbg.slice(0, 200));
  await p2.screenshot({ path: SH + "debug-" + dev + ".png" });
  const p3 = await c2.newPage(); await p3.goto(base, { waitUntil: "networkidle" }); await p3.waitForTimeout(800);
  ok("no debug panel without ?voicedebug=1", (await p3.evaluate(() => { const e = document.getElementById("voicedebug"); return !e; })));
  await b2.close();
}
console.log("\n" + dev + ": " + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
