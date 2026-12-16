// 1.22.8 (Wayne): in Chat, spoken face commands run ("smile", "look up", "be mad", "switch to orb") and Chat keeps listening.
// Fake recognition transcripts, mocked /api/tts. Desktop + iPhone 13 emulation.   usage: node scripts/v42-test.mjs [base]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4310/";
const SH = "/workspace/broski-3d-site-shots/v42-";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const WAV = (() => { const n = 9600, b = Buffer.alloc(44 + n * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 8) * 2200), 44 + i * 2); return b; })();
const guard = () => {
  const S = (window.__S = { inst: [] });
  class FakeSR {
    constructor() { this.st = "idle"; S.inst.push(this); }
    start() { if (this.st !== "idle") throw new DOMException("already started", "InvalidStateError"); this.st = "running"; setTimeout(() => { if (this.st === "running") { this.onstart && this.onstart(); this.onaudiostart && this.onaudiostart(); } }, 30); }
    abort() { if (this.st !== "running") return; this.st = "ending"; setTimeout(() => { this.st = "idle"; this.onend && this.onend(); }, 120); }
    stop() { this.abort(); }
    _emit(text, fin) { const r = { 0: { transcript: text }, length: 1, isFinal: fin }; this.onresult && this.onresult({ resultIndex: 0, results: { 0: r, length: 1 } }); }
  }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
  window.__alive = () => S.inst.some((i) => i.st === "running");
  window.__say = (text) => new Promise((res) => {
    const inst = S.inst.find((i) => i.st === "running"); if (!inst) return res(false);
    inst.onspeechstart && inst.onspeechstart();
    const w = text.split(" "); let k = 0;
    const step = () => { if (inst.st !== "running") return res(false); k++; inst._emit(w.slice(0, k).join(" "), false); if (k < w.length) return setTimeout(step, 70); setTimeout(() => { if (inst.st === "running") inst._emit(text, true); res(true); }, 200); };
    setTimeout(step, 50);
  });
};
const launch = () => chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
// [phrase, class, setup (page JS run before), check (page JS, polled up to 3 s), shot name or ""]
const P = (t, cls, pre, chk, shot = "") => ({ t, cls, pre, chk, shot });
const CASES = [
  P("blink", "gesture", "", "__perf.includes('blink')"),
  P("can you do a double blink", "gesture", "", "__perf.includes('doubleBlink')"),
  P("Broski, tilt your head", "gesture", "", "__perf.includes('tilt')"),
  P("shake your head", "gesture", "", "__perf.includes('shake')"),
  P("look around", "gesture", "", "__perf.includes('lookAround')"),
  P("please wink", "gesture", "", "__perf.includes('winkRight')"),
  P("nod", "gesture", "", "__perf.includes('nod')"),
  P("be surprised", "gesture", "broski.setFeeling('calm')", "__perf.includes('surprised') && broski.feeling === 'startled'"),
  P("think", "gesture", "broski.setFeeling('calm')", "__perf.includes('think') && broski.feeling === 'thinking'"),
  P("can you smile", "smile", "broski.setFeeling('calm')", "__perf.includes('smile') && broski.feeling === 'delighted'", "smile"),
  P("give me a smile", "smile", "broski.setFeeling('calm')", "__perf.includes('smile')"),
  P("be mad", "feeling", "broski.setFeeling('calm')", "broski.feeling === 'angry'", "mad"),
  P("calm down", "feeling", "broski.setFeeling('angry')", "broski.feeling === 'calm'"),
  P("be warm", "feeling", "broski.setFeeling('calm')", "broski.feeling === 'warm'"),
  P("look curious", "feeling", "broski.setFeeling('calm')", "broski.feeling === 'curious'"),
  P("be unsure", "feeling", "broski.setFeeling('calm')", "broski.feeling === 'unsure'"),
  P("be happy", "feeling", "broski.setFeeling('calm')", "broski.feeling === 'delighted'"),
  P("look scared", "feeling", "broski.setFeeling('calm')", "broski.feeling === 'startled'"),
  P("frown", "feeling", "broski.setFeeling('calm')", "broski.feeling === 'deflated'"),
  P("idle", "state", "broski.setAssist('searching')", "broski.assist === null"),
  P("show loading", "state", "broski.setAssist(null)", "broski.assist === 'loading'", "loading"),
  P("searching", "state", "broski.setAssist(null)", "broski.assist === 'searching'"),
  P("thinking state", "state", "broski.setAssist(null)", "broski.assist === 'thinking'"),
  P("press enter", "state", "broski.setAssist(null)", "broski.assist === 'enter'"),
  P("listening", "state", "broski.setAssist(null)", "broski.assist === 'listening' && __perf.includes('listen')"),
  P("look up", "look", "broski.holdLook(null)", "broski.getLookHold() && broski.getLookHold()[1] > 0.5 && broski.pose.eye[1] > 0.3", "lookup"),
  P("look down", "look", "broski.holdLook(null)", "broski.getLookHold() && broski.getLookHold()[1] < -0.5 && broski.pose.eye[1] < -0.3"),
  P("Broski, look left", "look", "broski.holdLook(null)", "broski.getLookHold() && broski.getLookHold()[0] < -0.5 && broski.pose.eye[0] < -0.3", "lookleft"),
  P("could you look to the right", "look", "broski.holdLook(null)", "broski.getLookHold() && broski.getLookHold()[0] > 0.5 && broski.pose.eye[0] > 0.3"),
  P("close your eyes", "eyes", "broski.setEyesClosed(false)", "broski.eyesClosed && broski.pose.blinkL > 0.8 && broski.pose.blinkR > 0.8", "closed"),
  P("open your eyes", "eyes", "", "!broski.eyesClosed && broski.pose.blinkL < 0.3"),
  P("mouth off", "mouth", "if (!broski.mouthOn) document.getElementById('mouthtoggle').click()", "!broski.mouthOn"),
  P("turn the mouth on", "mouth", "", "broski.mouthOn"),
  P("switch to orb", "style", "", "broski.styleId === 'orb'", "orb"),
  P("change to clay", "style", "", "broski.styleId === 'clay'"),
  P("go to feelings", "style", "", "broski.styleId === 'feelings'"),
  P("change the background", "background", "if (document.getElementById('bgname').textContent === 'Off') document.querySelector('.bgsw[data-bg=\"aurora\"]').click()", "document.getElementById('bgname').textContent !== window.__bg0 && document.getElementById('bgname').textContent !== 'Off'"),
  P("switch to hyperspace background", "background", "", "document.getElementById('bgname').textContent === 'Hyperspace' && broski.bgOn", "bg-hyperspace"),
  P("background off", "background", "", "document.getElementById('bgname').textContent === 'Off'"),
  P("turn the background on", "background", "", "document.getElementById('bgname').textContent !== 'Off'"),
  P("go to sleep", "sleep", "", "broski.isAsleep()"),
  P("wake up", "sleep", "", "!broski.isAsleep()"),
];
for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone"; const tag = (s) => vp + ": " + s;
  const b = await launch();
  const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(guard);
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  page.on("console", (m) => { const x = m.text(); if (m.type() !== "error") return; if (/INFO:|TensorFlow Lite|Failed to load resource/.test(x)) return; errs.push("console: " + x); });
  await page.route("**/api/tts", (r) => r.fulfill({ status: 200, contentType: "audio/wav", body: WAV }));
  const tap = (s) => (mobile ? page.tap(s) : page.click(s));
  const ph = () => page.evaluate(() => window.broskiLive.phase());
  const listening = async (ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { const r = await page.evaluate(() => [window.broskiLive.phase(), window.__alive()]); if (r[0] === "listening" && r[1]) return true; await page.waitForTimeout(50); } return false; };
  await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
  await page.evaluate(() => { window.__perf = []; const o = window.broski.perform.bind(window.broski); window.broski.perform = (g) => { window.__perf.push(g); return o(g); }; });
  await tap("#earbtn"); await page.waitForTimeout(500);
  ok(tag("Chat is on and listening"), await listening(), JSON.stringify(await ph()));
  // Esc or stop of the first-pick stuff: start from a known style so first-pick logic can't change the look
  for (const c of CASES) {
    const name = tag(c.cls + ': "' + c.t + '"');
    if (!(await listening())) { ok(name + " (recogniser was listening)", false, await ph()); continue; }
    await page.evaluate((c) => { document.getElementById("livebar").dataset.cmd = ""; window.__perf.length = 0; window.__bg0 = document.getElementById("bgname").textContent; if (c.pre) (0, eval)("(function(){" + c.pre + "})()"); }, c);
    await page.evaluate((t) => window.__say(t), c.t);
    let seenCap = "", good = false; const t0 = Date.now();
    while (Date.now() - t0 < 3500) {
      const r = await page.evaluate((chk) => ({ ok: !!(0, eval)("(function(){ return " + chk + "})()"), cap: document.getElementById("livetext").textContent, cmd: document.getElementById("livebar").dataset.cmd }), c.chk);
      if (/Command:/.test(r.cap)) seenCap = r.cap;
      if (r.ok) { good = true; if (seenCap || Date.now() - t0 > 1500) break; }
      await page.waitForTimeout(60);
    }
    ok(name + " changes the state", good);
    const cmd = await page.evaluate(() => document.getElementById("livebar").dataset.cmd);
    ok(name + " shows the recognised command", !!cmd && (/Command: /.test(seenCap) || /Command: /.test(await page.evaluate(() => document.getElementById("livetext").textContent))), JSON.stringify([cmd, seenCap]));
    if (c.shot) { await page.waitForTimeout(250); await page.screenshot({ path: SH + c.shot + "-" + vp + ".png" }); }
    ok(name + " Chat keeps listening afterwards", await listening(), await ph());
  }
  // a normal sentence is still a normal reply (no command), and a command mixed with chat
  await page.evaluate(() => { document.getElementById("livebar").dataset.cmd = ""; window.__perf.length = 0; window.broski.setAssist(null); });
  await page.evaluate(() => window.__say("hello there"));
  const sawSpeak = await page.waitForFunction(() => window.broskiLive.phase() === "speaking", null, { timeout: 8000 }).then(() => true, () => false);
  ok(tag('"hello there" is a normal reply (no command)'), sawSpeak && !(await page.evaluate(() => document.getElementById("livebar").dataset.cmd)));
  ok(tag("back to listening after the normal reply"), await listening());
  await page.evaluate(() => { window.__perf.length = 0; document.getElementById("livebar").dataset.cmd = ""; });
  await page.evaluate(() => window.__say("wink and tell me a joke"));
  const mixed = await page.waitForFunction(() => window.broskiLive.phase() === "speaking", null, { timeout: 8000 }).then(() => true, () => false);
  const mx = await page.evaluate(() => ({ perf: window.__perf.join(), cmd: document.getElementById("livebar").dataset.cmd, cap: document.getElementById("livetext").textContent }));
  ok(tag("mixed: wink runs and the joke still gets a spoken reply"), mixed && mx.perf.includes("winkRight") && /Wink/.test(mx.cmd) && !/^Command:/.test(mx.cap), JSON.stringify(mx));
  ok(tag("back to listening after the mixed turn"), await listening());
  // two commands in one go
  await page.evaluate(() => { window.__perf.length = 0; window.broski.holdLook(null); window.broski.setEyesClosed(false); });
  await page.evaluate(() => window.__say("smile and look up and close your eyes"));
  await page.waitForTimeout(700);
  const two = await page.evaluate(() => ({ perf: window.__perf.join(), look: window.broski.getLookHold(), closed: window.broski.eyesClosed, cmd: document.getElementById("livebar").dataset.cmd }));
  ok(tag("three commands in one sentence all run"), two.perf.includes("smile") && two.look && two.look[1] > 0.5 && two.closed, JSON.stringify(two));
  ok(tag("Chat keeps listening after the three-command sentence"), await listening());
  // turning Chat off clears held eyes and look
  await tap("#earbtn"); await page.waitForTimeout(500);
  const off = await page.evaluate(() => ({ closed: window.broski.eyesClosed, look: window.broski.getLookHold(), on: window.broskiLive.earOn() }));
  ok(tag("turning Chat off opens his eyes and clears the look hold"), !off.on && !off.closed && off.look === null, JSON.stringify(off));
  ok(tag("no page errors"), errs.length === 0, errs.slice(0, 3).join(" | "));
  await b.close();
}
console.log("\n" + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
