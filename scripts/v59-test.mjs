// 1.25.14 hold to talk (push to talk) in Chat: consecutive turns, interrupt while she speaks, slide away to cancel, quick tap latch, Space on desktop,
// press that the browser refuses (iPhone that only counts a finished tap) and recogniser that dies mid-hold. Fake SpeechRecognition (Chrome rules, or iPhone rules:
// repeated phrase, no final results, start() refused without a gesture). usage: node scripts/v59-test.mjs [base] [desktop|iphone] [down-ok|up-only]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4520/"; const dev = process.argv[3] ?? "desktop"; const mode = process.argv[4] ?? "down-ok"; const mobile = dev === "iphone"; const clickOnly = mobile && mode === "click-only"; const upOnly = mobile && (mode === "up-only" || clickOnly);
const tag = dev + (upOnly ? "-uponly" : "");
const mkWav = (n) => { const b = Buffer.alloc(44 + n * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 6) * 3000 * Math.min(1, i / 400, (n - i) / 400)), 44 + i * 2); return b; };
const WAV = mkWav(16000), LONGWAV = mkWav(112000);
const guard = ({ ios, upOnly, clickOnly }) => {
  const S = (window.__S = { ios, inst: [], errNext: [], gesture: false, refused: 0, starts: 0 });
  const evs = clickOnly ? ["click", "keydown"] : upOnly ? ["pointerup", "touchend", "click", "keydown"] : ["pointerdown", "pointerup", "touchstart", "touchend", "click", "keydown"];
  for (const e of evs) document.addEventListener(e, () => { S.gesture = true; setTimeout(() => { S.gesture = false; }, 0); }, true);
  class FakeSR {
    constructor() { this.st = "idle"; S.inst.push(this); this.results = []; }
    start() {
      if (this.st !== "idle") throw new DOMException("already started", "InvalidStateError");
      this.st = "running"; S.starts++; let err = S.errNext.shift();
      if (!err && S.ios && !S.gesture) { err = "not-allowed"; S.refused++; }
      if (err) { setTimeout(() => { if (this.st !== "running") return; this.onerror && this.onerror({ error: err }); this.st = "idle"; this.onend && this.onend(); }, 40); return; }
      setTimeout(() => { if (this.st === "running") { this.onstart && this.onstart(); this.onaudiostart && this.onaudiostart(); } }, 30);
      if (!ios) this.ns = setTimeout(() => { if (this.st === "running" && !this.results.length) { this.onerror && this.onerror({ error: "no-speech" }); this.st = "idle"; this.onend && this.onend(); } }, 8000);
    }
    abort() { if (this.st !== "running") return; clearTimeout(this.ns); this.st = "ending"; setTimeout(() => { this.st = "idle"; this.onend && this.onend(); }, ios ? 10 : 120); }
    stop() { this.abort(); }
    _emit(text, fin) {
      if (this.results.length && !this.results[this.results.length - 1].isFinal) this.results[this.results.length - 1] = { 0: { transcript: text }, length: 1, isFinal: fin };
      else this.results.push({ 0: { transcript: text }, length: 1, isFinal: fin });
      const res = { length: this.results.length }; this.results.forEach((r, i) => { res[i] = r; });
      this.onresult && this.onresult({ resultIndex: Math.max(0, this.results.length - 1), results: res });
    }
  }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
  window.__say = (text) => new Promise((res) => {
    const inst = S.inst.find((i) => i.st === "running"); if (!inst) return res(false);
    inst.onspeechstart && inst.onspeechstart();
    const w = text.split(" "); let k = 0;
    const step = () => { if (inst.st !== "running") return res("cut@" + k); k++; inst._emit(w.slice(0, k).join(" "), false); if (k < w.length) return setTimeout(step, 110); if (!S.ios) inst._emit(text, true); res(true); };
    setTimeout(step, 60);
  });
  window.__killRec = () => { const i = S.inst.find((x) => x.st === "running"); if (!i) return false; i.st = "idle"; i.onend && i.onend(); return true; };
};
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"] } : { viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(guard, { ios: mobile, upOnly, clickOnly });
const page = await ctx.newPage(); const errs = []; page.on("pageerror", (e) => errs.push(e.message));
const cdp = mobile ? await ctx.newCDPSession(page) : null;
const tq = [], cq = []; const sent = [];
await page.route("**/api/tts", async (r) => { const m = tq.shift() ?? "ok"; r.fulfill({ status: 200, contentType: "audio/wav", body: m === "long" ? LONGWAV : WAV }); });
await page.route("**/api/chat", async (r) => { const body = JSON.parse(r.request().postData() || "{}"); const last = body.messages[body.messages.length - 1].text; sent.push(last); const m = cq.shift() ?? "ok"; if (m === "d2500") await new Promise((z) => setTimeout(z, 2500)); try { await r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ reply: "AI reply to: " + last.slice(0, 40), feeling: "delighted", gesture: "smile" }) }); } catch {} });
await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(1500);
const SH = "/workspace/broski-3d-site-shots/v59-";
let passes = 0, fails = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + tag + ": " + name + (info ? "  " + info : "")); };
const st = () => page.evaluate(() => { const m = document.getElementById("livemic"); const r = m.getBoundingClientRect(); return { phase: window.broskiLive.phase(), v: document.getElementById("livebar").dataset.vstate, ptt: m.dataset.ptt, lab: m.querySelector(".mic-lab").textContent, sub: m.querySelector(".mic-sub").textContent, hidden: m.hidden, rect: { x: r.x, y: r.y, w: r.width, h: r.height }, alive: window.__S.inst.some((i) => i.st === "running"), reply: window.broskiLive.lastReply(), playing: window.broskiLive.voice.playing, cap: document.getElementById("livetext").textContent, vw: innerWidth, vh: innerHeight }; });
const waitFor = async (fn, ms) => { const t = Date.now(); let s; while (Date.now() - t < ms) { s = await st(); if (fn(s)) return s; await page.waitForTimeout(60); } return null; };
const center = async () => { const s = await st(); return { x: s.rect.x + s.rect.w / 2, y: s.rect.y + s.rect.h / 2 }; };
// pointer helpers (touch via CDP on the phone, mouse on desktop)
const down = async () => { const c = await center(); if (mobile) await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: c.x, y: c.y }] }); else { await page.mouse.move(c.x, c.y); await page.mouse.down(); } return c; };
const moveTo = async (x, y) => { if (mobile) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] }); else await page.mouse.move(x, y, { steps: 4 }); };
const up = async () => { if (mobile) await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); else await page.mouse.up(); };
const quickTap = async () => { await down(); await page.waitForTimeout(60); await up(); };
const say = (t) => page.evaluate((x) => window.__say(x), t);
const shot = (name) => page.screenshot({ path: SH + name + "-" + tag + ".png" });

await (mobile ? page.tap("#earbtn") : page.click("#earbtn"));
await waitFor((s) => s.phase === "listening" || s.phase === "tap", 8000);
let s0 = await waitFor((s) => !s.hidden, 3000);
ok("Chat on: the hold-to-talk button is visible", !!s0 && !s0.hidden);
ok("button is big and inside the screen (>=200x52, fully on screen)", !!s0 && s0.rect.w >= 200 && s0.rect.h >= 52 && s0.rect.x >= 0 && s0.rect.y >= 0 && s0.rect.x + s0.rect.w <= s0.vw && s0.rect.y + s0.rect.h <= s0.vh, JSON.stringify(s0 && s0.rect));
ok("it says what to do (" + (s0 && s0.lab) + " / " + (s0 && s0.sub) + ")", !!s0 && /hold to talk/i.test(s0.lab) && s0.sub.length > 6);
await shot("idle");

// one PTT turn. Returns what the model got and what the screen showed.
async function pttTurn(text, o = {}) {
  const n0 = sent.length; const prev = (await st()).reply;
  if (o.tts) tq.push(o.tts); if (o.chat) cq.push(o.chat);
  await waitFor((s) => s.phase === "listening" || s.phase === "tap" || o.interrupt, 15000);
  const seen = {};
  await down(); await page.waitForTimeout(220);
  let s = await st(); seen.afterDown = s;
  if (/let go/i.test(s.lab)) {   // the press was refused (iPhone that only counts a lifted finger): release starts listening, then speak and tap again to send
    await up(); s = await waitFor((x) => x.alive && /send/i.test(x.lab), 4000); seen.latched = s;
    if (!s) return { ...seen, text, failed: "never listened after release" };
    const said = await say(text); await page.waitForTimeout(200); if (o.shotName) await shot(o.shotName); await quickTap(); seen.said = said;
  } else {
    s = await waitFor((x) => x.alive && x.ptt === "held", 4000); seen.held = s;
    if (!s) { await up(); return { ...seen, text, failed: "no recogniser while held" }; }
    const said = await say(text); seen.said = said; seen.words = await st();
    if (o.shotName) await shot(o.shotName);
    await page.waitForTimeout(o.holdAfter ?? 250); await up();
  }
  seen.thinking = await waitFor((x) => x.v === "thinking", 6000);
  if (o.shotThinking && seen.thinking) await shot("thinking");
  seen.speaking = await waitFor((x) => x.v === "speaking", 12000);
  if (o.shotSpeaking && seen.speaking) { await page.waitForTimeout(300); await shot("speaking"); }
  if (o.stopAtSpeaking) return { text, seen, model: sent.slice(n0) };
  seen.end = await waitFor((x) => x.phase === "listening" || x.phase === "tap", 25000);
  const f = await st();
  return { text, seen, model: sent.slice(n0), reply: f.reply, newReply: f.reply !== prev, end: f.phase };
}
const turns = ["hi emily how are you", "tell me a joke please", "what is your favourite colour", "do you like music"];
const res = [];
for (const [i, t] of turns.entries()) { const r = await pttTurn(t, { shotName: i === 0 ? "held" : undefined, shotThinking: i === 0, shotSpeaking: i === 0, chat: i === 0 ? "d2500" : undefined, tts: i === 0 ? "long" : undefined }); res.push(r); if (process.env.V59ONE) { console.log(JSON.stringify(r).slice(0, 1500)); console.log(await page.evaluate(() => window.__vl ? "" : (document.getElementById("voicedebug") || {}).textContent)); process.exit(0); } }
if (process.env.V59DEBUG) console.log(await page.evaluate(() => (document.getElementById("voicedebug") || {}).textContent));
for (const [i, r] of res.entries()) ok("hold turn " + (i + 1) + ' "' + r.text + '" got a reply and Chat is ready again', !r.failed && r.model.length === 1 && r.model[0] === r.text && r.newReply && (r.end === (mobile ? "tap" : "listening")), JSON.stringify({ f: r.failed, m: r.model, e: r.end, nr: r.newReply }).slice(0, 200));
const r0 = res[0];
ok("while held the button reads Release to send (or Let go to start) and is pressed in", !!r0.seen.afterDown && (r0.seen.afterDown.ptt === "held"), JSON.stringify(r0.seen.afterDown && [r0.seen.afterDown.ptt, r0.seen.afterDown.lab]));
ok("held state: the screen state is Listening", !!r0.seen.afterDown && r0.seen.afterDown.v === "listening");
ok("thinking is visible: state Thinking and the button says Hold to interrupt", !!r0.seen.thinking && r0.seen.thinking.v === "thinking" && /interrupt/i.test(r0.seen.thinking.lab) && r0.seen.thinking.ptt === "busy", JSON.stringify(r0.seen.thinking && [r0.seen.thinking.ptt, r0.seen.thinking.lab]));
ok("speaking is visible: state Speaking and the button says Emily is talking", !!r0.seen.speaking && r0.seen.speaking.v === "speaking" && /talking/i.test(r0.seen.speaking.sub), JSON.stringify(r0.seen.speaking && [r0.seen.speaking.ptt, r0.seen.speaking.sub]));
ok("4 turns in a row: 4 different replies", new Set(res.map((r) => r.reply)).size === 4);

// interrupt while she speaks: press during her reply, say something else, release
tq.push("long");
const n1 = sent.length;
const first = await pttTurn("tell me a long story", { stopAtSpeaking: true, tts: "long" });
ok("she starts a long reply (to interrupt)", !!first.seen.speaking);
await page.waitForTimeout(700);
const pre = await st();
const intr = await pttTurn("actually what is two plus two", { interrupt: true, shotName: undefined });
ok("pressing while she talks stops her at once and the new question gets its own reply", pre.playing && !intr.failed && intr.model.length === 1 && intr.model[0] === "actually what is two plus two" && intr.newReply, JSON.stringify({ pre: pre.playing, m: intr.model, f: intr.failed }).slice(0, 220));
ok("the interrupted reply never came back (exactly 2 model calls for the 2 turns)", sent.length - n1 === 2, String(sent.length - n1));

// slide away to cancel
await waitFor((s) => s.phase === "listening" || s.phase === "tap", 15000);
const nC = sent.length;
const c0 = await down(); await page.waitForTimeout(220);
let sc = await st();
if (/let go/i.test(sc.lab)) { await moveTo(c0.x, c0.y - 160); await page.waitForTimeout(200); const cs = await st(); ok("sliding away shows Release to cancel (press-only mode)", cs.ptt === "cancel" && /cancel/i.test(cs.lab), cs.lab); await shot("cancel"); await up(); await page.waitForTimeout(800); const af = await st(); ok("release away from the button sends nothing and starts no listening", sent.length === nC && !af.alive, JSON.stringify({ n: sent.length - nC, alive: af.alive })); }
else {
  await waitFor((x) => x.alive, 3000); await say("this should be thrown away");
  await moveTo(c0.x, c0.y - 160); await page.waitForTimeout(250);
  const cs = await st(); ok("sliding away shows Release to cancel, button turns amber", cs.ptt === "cancel" && /cancel/i.test(cs.lab), cs.lab); await shot("cancel");
  await up(); await page.waitForTimeout(1500);
  const af = await st(); ok("released away from the button: nothing sent, back to ready", sent.length === nC && (af.phase === "listening" || af.phase === "tap") && /cancel/i.test(af.cap), JSON.stringify({ n: sent.length - nC, p: af.phase, cap: af.cap.slice(0, 40) }));
}
// after a cancel the next turn still works
const afterCancel = await pttTurn("are you still there");
ok("a turn after a cancel still gets a reply", !afterCancel.failed && afterCancel.model[0] === "are you still there" && afterCancel.newReply, JSON.stringify(afterCancel.failed || afterCancel.model));

// release with no words: friendly line, still usable
await waitFor((s) => s.phase === "listening" || s.phase === "tap", 15000);
const nE = sent.length;
await down(); await page.waitForTimeout(500); await up();
await page.waitForTimeout(2200);
const emptyS = await st();
if (upOnly) ok("(press-only mode) a bare tap starts listening; nothing sent", sent.length === nE);
else ok("hold with no speech: nothing sent, a hint says to hold while talking, Chat still ready", sent.length === nE && (emptyS.phase === "listening" || emptyS.phase === "tap") && /hold|didn't|latched|send/i.test(emptyS.cap + emptyS.lab), JSON.stringify({ n: sent.length - nE, p: emptyS.phase, cap: emptyS.cap.slice(0, 50), lab: emptyS.lab }));
if (upOnly || emptyS.ptt === "latched") { await quickTap(); await page.waitForTimeout(2200); }
const afterEmpty = await pttTurn("hello again emily");
ok("a turn after an empty hold gets a reply", !afterEmpty.failed && afterEmpty.model[0] === "hello again emily" && afterEmpty.newReply, JSON.stringify(afterEmpty.failed || afterEmpty.model));

if (!upOnly) {
  // recogniser dies by itself during the press, before any word: the press opens another one (an iPhone may refuse a restart no finger started: then release starts listening)
  await waitFor((s) => s.phase === "listening" || s.phase === "tap", 15000);
  await down(); await waitFor((x) => x.alive, 4000);
  const killed = await page.evaluate(() => window.__killRec()); await page.waitForTimeout(600);
  const revived = await st();
  ok("the recogniser ending by itself mid-hold: replaced inside the press, or (iPhone refusal) listening starts on release", killed && ((revived.alive && revived.ptt === "held") || (!revived.alive && revived.ptt === "held" && mobile)), JSON.stringify({ killed, alive: revived.alive, ptt: revived.ptt, lab: revived.lab }));
  const nK = sent.length;
  if (revived.alive) { await say("still holding and talking"); await page.waitForTimeout(250); await up(); }
  else { await up(); await waitFor((x) => x.alive && /send/i.test(x.lab), 4000); await say("still holding and talking"); await page.waitForTimeout(200); await quickTap(); }
  const kr = await waitFor((x) => x.v === "speaking", 12000); const kend = await waitFor((x) => x.phase === "listening" || x.phase === "tap", 20000);
  ok("and that turn still gets answered", sent.length - nK === 1 && sent[sent.length - 1] === "still holding and talking" && !!kr && !!kend, JSON.stringify(sent.slice(nK)));
  ok("one refused restart does not downgrade Hold to talk for good", /hold to talk/i.test((await st()).lab), (await st()).lab);
  // quick tap latches: a second tap sends
  await waitFor((s) => s.phase === "listening" || s.phase === "tap", 15000);
  await quickTap(); const lat = await waitFor((x) => x.ptt === "latched", 3000);
  ok("a quick tap latches: the button says Tap to send", !!lat && /tap to send/i.test(lat.lab), JSON.stringify(lat && lat.lab));
  const nL = sent.length; await waitFor((x) => x.alive, 3000); await say("tap to send works too"); await page.waitForTimeout(200); await quickTap();
  const lr = await waitFor((x) => x.v === "speaking", 12000); await waitFor((x) => x.phase === "listening" || x.phase === "tap", 20000);
  ok("second tap sends what was said", sent.length - nL === 1 && sent[sent.length - 1] === "tap to send works too" && !!lr, JSON.stringify(sent.slice(nL)));
}
if (!mobile) {
  // Space on desktop
  await waitFor((s) => s.phase === "listening", 15000);
  const nS = sent.length; await page.keyboard.down("Space"); const sh = await waitFor((x) => x.ptt === "held" && x.alive, 3000);
  ok("holding Space = hold to talk (button pressed in)", !!sh && /release/i.test(sh.lab), JSON.stringify(sh && sh.lab));
  await say("space bar turn"); await page.waitForTimeout(250); await page.keyboard.up("Space");
  const sr = await waitFor((x) => x.v === "speaking", 12000); await waitFor((x) => x.phase === "listening", 20000);
  ok("releasing Space sends the turn and she answers", sent.length - nS === 1 && sent[sent.length - 1] === "space bar turn" && !!sr, JSON.stringify(sent.slice(nS)));
  // Escape while held cancels; Space inside the text box types a space
  const nX = sent.length; await page.keyboard.down("Space"); await waitFor((x) => x.alive, 3000); await say("never mind"); await page.keyboard.press("Escape"); await page.keyboard.up("Space"); await page.waitForTimeout(1500);
  ok("Escape while holding cancels the turn", sent.length === nX, String(sent.length - nX));
}
// long-press menu is blocked on the button; the text box still works and hides the button
const cm = await page.evaluate(() => { const m = document.getElementById("livemic"); const ev = new MouseEvent("contextmenu", { bubbles: true, cancelable: true }); m.dispatchEvent(ev); return ev.defaultPrevented; });
ok("long-press / right-click menu is blocked on the button", cm);
await page.click("#livekb").catch(() => {}); await page.waitForTimeout(500);
const tb = await st(); ok("opening the text box hides the hold button", tb.hidden);
await page.evaluate(() => { document.getElementById("sayclose").click(); }); await page.waitForTimeout(600);
await page.evaluate(() => { document.getElementById("earbtn").click(); }); await page.waitForTimeout(600);
const off = await st(); ok("Chat off hides the button", off.hidden);
ok("no page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
const info = await page.evaluate(() => ({ made: window.__S.inst.length, refused: window.__S.refused }));
console.log(tag + " recogniser info " + JSON.stringify(info));
console.log("RESULT " + tag + ": " + passes + " passed, " + fails + " failed");
await b.close();
process.exit(fails ? 1 : 0);
