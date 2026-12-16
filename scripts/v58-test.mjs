// 1.25.13 (Wayne: "Ok do all of your suggestions! Add links to resources"): tracker HUD, per-user calibrated direct blendshape retarget
// (any Person face, both looks, one-sided expressions), One Euro + requestVideoFrameCallback + hidden-tab pause, the user's expression
// label to Chat plus broski:emotion, the shared PAD space (camera, text, LLM) and the About resources.
// Node part: pure maths (One Euro on synthetic and real MediaPipe data, Mimic calibration and gain, PAD). Browser part: Chrome's fake camera
// with a stubbed landmarker (window.__broskiStubLandmarker) so blendshapes can be scripted, desktop 1280x800 and iPhone 13.
// usage: node scripts/v58-test.mjs [base]   (ONLY=node|desktop|iphone)
import { chromium, devices } from "playwright-core"; import { build } from "esbuild"; import fs from "fs"; import os from "os"; import path from "path";
const base = process.argv[2] ?? "http://127.0.0.1:4520/";
const SH = "/workspace/broski-3d-site-shots/v58-";
const only = process.env.ONLY;
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };

// ---------------- Node: maths ----------------
if (!only || only === "node") {
  const out = path.join(os.tmpdir(), "v58-bundle.mjs");
  fs.writeFileSync(path.join(os.tmpdir(), "v58-entry.ts"), 'export * from "' + path.resolve("src/oneeuro.ts") + '"; export * from "' + path.resolve("src/pad.ts") + '"; export { Mimic, RAW_KEYS, ZERO_SAMPLE } from "' + path.resolve("src/mimic.ts") + '";');
  await build({ entryPoints: [path.join(os.tmpdir(), "v58-entry.ts")], bundle: true, format: "esm", outfile: out, logLevel: "error" });
  const M = await import(out + "?" + Date.now());
  // One Euro: still signal with noise -> much less jitter; a step -> fast; 15 fps and 60 fps agree (time-based)
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
  const run = (fps, secs, f, filt) => { const o = []; for (let i = 0; i < fps * secs; i++) o.push(filt.step(f(i / fps), 1 / fps)); return o; };
  const sd = (a) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };
  const noisy = (t) => 0.4 + 0.06 * rnd();
  const rawN = []; seed = 7; for (let i = 0; i < 60; i++) rawN.push(noisy(i / 30)); seed = 7;
  const fN = run(30, 2, noisy, new M.OneEuro(1.4, 1.8));
  ok("node: One Euro cuts jitter on a still face by more than half", sd(fN.slice(10)) < sd(rawN.slice(10)) / 2, "raw sd " + sd(rawN.slice(10)).toFixed(4) + " filtered " + sd(fN.slice(10)).toFixed(4));
  const reach = (fps, filt) => { const o = run(fps, 1, (t) => (t < 0.1 ? 0 : 1), filt); const i = o.findIndex((v, k) => k / fps >= 0.1 && v >= 0.9); return i < 0 ? 99 : i / fps - 0.1; };
  const ema = (a) => ({ x: 0, s: false, step(v) { if (!this.s) { this.s = true; this.x = v; return v; } this.x += (v - this.x) * a; return this.x; } });
  const tOE15 = reach(15, new M.OneEuro(1.4, 1.8)), tOE60 = reach(60, new M.OneEuro(1.4, 1.8)), tEMA15 = reach(15, ema(0.3)), tEMA60 = reach(60, ema(0.3));
  ok("node: One Euro reaches 90% of a smile step within 0.2 s", tOE15 <= 0.2 && tOE60 <= 0.2, "15 fps " + tOE15.toFixed(3) + " s, 60 fps " + tOE60.toFixed(3) + " s");
  ok("node: One Euro timing is frame-rate independent (old per-frame EMA was not)", Math.abs(tOE15 - tOE60) < 0.08 && Math.abs(tEMA15 - tEMA60) > 0.15, "One Euro " + tOE15.toFixed(3) + "/" + tOE60.toFixed(3) + ", old EMA " + tEMA15.toFixed(3) + "/" + tEMA60.toFixed(3));
  // real MediaPipe output (Riley's labelled take): filtered smile follows the raw score with less frame-to-frame jitter
  const F = JSON.parse(fs.readFileSync("/workspace/broski-3d-site-test/riley/features.json", "utf8"));
  const sm = F.map((f) => (f.bs.mouthSmileLeft + f.bs.mouthSmileRight) / 2); const fo = new M.OneEuro(1.4, 1.8); const fs2 = sm.map((v) => fo.step(v, 1 / 30));
  // jitter = frame-to-frame wobble (second difference), which real expression changes barely add to
  const jit = (a) => { let s = 0; for (let i = 2; i < a.length; i++) s += Math.abs(a[i] - 2 * a[i - 1] + a[i - 2]); return s / (a.length - 2); };
  const mae = sm.reduce((s, v, i) => s + Math.abs(v - fs2[i]), 0) / sm.length;
  ok("node: on real MediaPipe smile data the filter lowers jitter and stays close", jit(fs2) < jit(sm) * 0.7 && mae < 0.06, "frames " + sm.length + " jitter raw " + jit(sm).toFixed(4) + " filtered " + jit(fs2).toFixed(4) + " mean error " + mae.toFixed(4));
  // Mimic: per-user neutral, learned peak, mirrored one-sided output
  const mk = (over) => { const r = {}; for (const k of M.RAW_KEYS) r[k] = 0; return Object.assign(r, over); };
  const m = new M.Mimic(); m.startCalibration(); let t = 0;
  for (let i = 0; i < 60; i++) { m.step({ ...M.ZERO_SAMPLE }, t, mk({ browDownLeft: 0.25, browDownRight: 0.25, mouthSmileLeft: 0.08, mouthSmileRight: 0.08 })); t += 33; }
  ok("node: calibration learns this user's resting brows and smile", !m.calibrating && Math.abs(m.neutral.browDownLeft - 0.25) < 0.02 && Math.abs(m.neutral.mouthSmileLeft - 0.08) < 0.02, JSON.stringify({ bd: m.neutral.browDownLeft, sm: m.neutral.mouthSmileLeft }));
  let o; for (let i = 0; i < 20; i++) { o = m.step({ ...M.ZERO_SAMPLE }, t, mk({ browDownLeft: 0.25, browDownRight: 0.25, mouthSmileLeft: 0.08, mouthSmileRight: 0.08 })); t += 33; }
  ok("node: a resting face maps to near zero (brows that sit low don't read as angry)", o.face.browDownLeft < 0.05 && o.face.mouthSmileLeft < 0.05, JSON.stringify({ bd: o.face.browDownLeft, sm: o.face.mouthSmileLeft }));
  for (let i = 0; i < 20; i++) { o = m.step({ ...M.ZERO_SAMPLE }, t, mk({ browDownLeft: 0.25, browDownRight: 0.25, mouthSmileLeft: 0.6, mouthSmileRight: 0.08 })); t += 33; }
  ok("node: your left half smile shows on her right (mirror), the other side stays still", o.face.mouthSmileRight > 0.75 && o.face.mouthSmileLeft < 0.05, JSON.stringify({ L: o.face.mouthSmileLeft, R: o.face.mouthSmileRight }));
  const before = o.face.mouthSmileRight;
  for (let i = 0; i < 20; i++) { o = m.step({ ...M.ZERO_SAMPLE }, t, mk({ browDownLeft: 0.25, browDownRight: 0.25, mouthSmileLeft: 0.95, mouthSmileRight: 0.08 })); t += 33; }
  for (let i = 0; i < 20; i++) { o = m.step({ ...M.ZERO_SAMPLE }, t, mk({ browDownLeft: 0.25, browDownRight: 0.25, mouthSmileLeft: 0.6, mouthSmileRight: 0.08 })); t += 33; }
  ok("node: gain adapts to this user (after a bigger smile, the same 0.6 maps lower)", o.face.mouthSmileRight < before - 0.15 && m.peak.mouthSmileLeft > 0.9, "before " + before.toFixed(2) + " after " + o.face.mouthSmileRight.toFixed(2) + " peak " + m.peak.mouthSmileLeft.toFixed(2));
  // PAD
  ok("node: every feeling's PAD point is nearest to itself", Object.keys(M.FEELING_PAD).every((f) => M.nearestFeeling(M.FEELING_PAD[f]) === f));
  const mx = M.mixAt({ p: 0.8, a: 0.6, d: 0.4 }); const tot = Object.values(mx).reduce((a, b) => a + b, 0);
  ok("node: a PAD point blends feelings (shares near 1, delighted leads)", tot > 0.9 && tot <= 1.001 && Object.entries(mx).sort((a, b) => b[1] - a[1])[0][0] === "delighted", JSON.stringify(mx));
  const pf = M.padFromFace({ mouthSmileLeft: 0.9, mouthSmileRight: 0.9, cheekSquintLeft: 0.5, cheekSquintRight: 0.5 }), pa = M.padFromFace({ browDownLeft: 0.9, browDownRight: 0.9, eyeSquintLeft: 0.6, eyeSquintRight: 0.6, noseSneerLeft: 0.5, noseSneerRight: 0.5 });
  ok("node: face to PAD: a smile is pleasant, a scowl is unpleasant and dominant", pf.p > 0.6 && pa.p < -0.3 && pa.d > 0.4 && M.nearestFeeling(pa) === "angry", JSON.stringify({ smile: pf, scowl: pa }));
  ok("node: face labels are plain words", M.faceLabel({ mouthSmileLeft: 0.8, mouthSmileRight: 0.1 }) === "half smile" && M.faceLabel({}) === "neutral" && M.faceLabel({ browOuterUpLeft: 0.8, browOuterUpRight: 0.1, browInnerUp: 0.2 }) === "one brow raised");
}

// ---------------- browser ----------------
const stub = () => {
  window.__stubFace = {}; window.__stubCalls = 0; window.__stubCost = 0;
  const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  window.__broskiStubLandmarker = { detectForVideo() { window.__stubCalls++; const t = performance.now(); while (performance.now() - t < window.__stubCost) { /* simulated model time */ }
    const cats = Object.entries(window.__stubFace).map(([categoryName, score]) => ({ categoryName, score })); return { faceLandmarks: [[]], faceBlendshapes: [{ categories: cats }], facialTransformationMatrixes: [{ data: ID }] }; }, close() {} };
  window.__emo = []; window.addEventListener("broski:emotion", (e) => window.__emo.push(e.detail));
  try { localStorage.setItem("broski-voice", "device"); } catch {}
  class FakeSR { constructor() { this.lang = "en-US"; } start() { setTimeout(() => this.onstart && this.onstart(), 30); } stop() { setTimeout(() => this.onend && this.onend(), 30); } abort() { this.stop(); } }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
};
const vps = [["desktop", { viewport: { width: 1280, height: 800 } }], ["iphone", { ...devices["iPhone 13"], defaultBrowserType: undefined }]].filter(([n]) => !only || n === only);
if (vps.length) {
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
  for (const [name, cfg] of vps) {
    const t = (s) => name + ": " + s; const mobile = name === "iphone";
    const ctx = await b.newContext({ ...cfg, permissions: ["camera", "microphone"] }); await ctx.addInitScript(stub);
    const page = await ctx.newPage(); const errs = [];
    page.on("pageerror", (e) => errs.push("pageerror: " + e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
    const chats = [];
    await page.route("**/api/chat", async (r) => { chats.push(JSON.parse(r.request().postData() || "{}")); await r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ reply: "You look happy today!", feeling: null, gesture: null, pad: [0.85, 0.6, 0.35] }) }); });
    await page.route("**/api/tts", (r) => r.fulfill({ status: 503, contentType: "application/json", body: '{"error":"off"}' }));
    const tap = (s) => (mobile ? page.tap(s) : page.click(s));
    await page.goto(base + "?style=person&trackdebug=1", { waitUntil: "networkidle" });
    await page.waitForFunction(() => window.__personReal && (window.__personReal.ready || window.__personReal.error), null, { timeout: 60000 }).catch(() => {});
    ok(t("Realistic Person is on"), await page.evaluate(() => window.broski.isPersonReal() && window.__personReal.ready));
    const hud0 = await page.evaluate(() => { const h = document.getElementById("trackhud"); return h ? { state: h.dataset.state, text: h.querySelector(".th-state").textContent } : null; });
    ok(t("HUD shows with ?trackdebug=1 and says the camera is off"), hud0 && hud0.state === "off" && /Camera off/.test(hud0.text), JSON.stringify(hud0));
    // camera on, calibrate on a relaxed face that rests with a slight smile and low brows
    const REST = { browDownLeft: 0.2, browDownRight: 0.2, mouthSmileLeft: 0.06, mouthSmileRight: 0.06, eyeBlinkLeft: 0.05, eyeBlinkRight: 0.05 };
    await page.evaluate((f) => { window.__stubFace = f; window.__stubCost = 6; }, REST);
    await tap("#cambtn");
    const cal = await page.waitForFunction(() => window.broskiLive.metrics().calibrated && !window.broskiLive.metrics().calibrating, null, { timeout: 40000 }).then(() => true).catch(() => false);
    ok(t("Copy face starts on the stubbed landmarker and calibrates"), cal, JSON.stringify(await page.evaluate(() => ({ m: window.broskiLive.mimicState(), calls: window.__stubCalls, st: window.broskiLive.hub.stats }))));
    await page.waitForTimeout(1500);
    const st = await page.evaluate(() => ({ st: window.broskiLive.hub.stats, via: window.broskiLive.hub.via, hud: Object.fromEntries([...document.querySelectorAll("#trackhud dd")].map((d) => [d.dataset.k, d.textContent])), state: document.getElementById("trackhud").dataset.state, mode: "requestVideoFrameCallback" in HTMLVideoElement.prototype }));
    const vc = await page.evaluate(() => window.broskiLive.hub.viaCount);
    ok(t("frames come from requestVideoFrameCallback (the rAF watchdog only fills gaps)"), st.mode && st.st.mode === "rvfc" && vc.rvfc > 0 && vc.rvfc >= vc.raf, JSON.stringify({ mode: st.st.mode, via: st.via, ...vc }));
    ok(t("HUD: tracking state, detect ms, rate and path"), st.state === "on" && /ms/.test(st.hud.Detect) && /fps/.test(st.hud.Rate) && /^(rvfc|raf), stub/.test(st.hud.Path) && st.st.lastMs >= 5, JSON.stringify(st.hud));
    const restW = await page.evaluate(() => window.broski.rawFace());
    ok(t("calibrated rest: low brows and the resting smile map to near zero"), restW && restW.browDownLeft < 0.08 && restW.mouthSmileLeft < 0.08, JSON.stringify({ bd: restW?.browDownLeft, sm: restW?.mouthSmileLeft }));
    // pixel diffs of the face, with the engine clock frozen and stepped by hand
    const vp = page.viewportSize();
    const clip = vp.width >= 700 ? { x: 380, y: 90, width: 520, height: 520 } : { x: Math.round(vp.width * 0.1), y: Math.round(vp.height * 0.14), width: Math.round(vp.width * 0.8), height: Math.round(vp.height * 0.45) };
    const grab = async () => { const b64 = (await page.screenshot({ clip })).toString("base64"); return b64; };
    const diff = (a, c) => page.evaluate(async ([a, c]) => { const load = async (s) => { const im = await createImageBitmap(await (await fetch("data:image/png;base64," + s)).blob()); const cv = new OffscreenCanvas(im.width >> 1, im.height >> 1); const g = cv.getContext("2d"); g.drawImage(im, 0, 0, cv.width, cv.height); return g.getImageData(0, 0, cv.width, cv.height).data; };
      const A = await load(a), C = await load(c); let n = 0; for (let i = 0; i < A.length; i += 4) if (Math.abs(A[i] - C[i]) + Math.abs(A[i + 1] - C[i + 1]) + Math.abs(A[i + 2] - C[i + 2]) > 30) n++; return n; }, [a, c]);
    const settleFace = async (f) => { await page.evaluate((f) => { window.broski.debugFreeze = false; window.__stubFace = f; }, f); await page.waitForTimeout(1600); await page.evaluate(() => { window.broski.debugStill = true; window.broski.debugFreeze = true; window.broski.debugAdvance(1.2); }); await page.waitForTimeout(400); };
    await settleFace(REST); const shotRest = await grab();
    await settleFace({ ...REST, mouthSmileLeft: 0.75 });
    const half = await page.evaluate(() => ({ w: window.broski.rawFace(), side: window.__realSide, fw: window.broski.faceWeights() }));
    const shotHalf = await grab(); const dHalf = await diff(shotRest, shotHalf);
    ok(t("your left half smile: her right smile weight high, left stays low"), half.w.mouthSmileRight > 0.7 && half.w.mouthSmileLeft < 0.1 && half.fw.mouthSmileRight > 0.6, JSON.stringify({ L: half.w.mouthSmileLeft, R: half.w.mouthSmileRight }));
    ok(t("Realistic gets one-sided smile factors (right 1, left low) and changes the render"), half.side && half.side[1] > 0.95 && half.side[0] < 0.3 && dHalf > 150, "side " + JSON.stringify(half.side?.slice(0, 2)) + " changed " + dHalf);
    await page.screenshot({ path: SH + "halfsmile-" + name + ".png" });
    await settleFace({ ...REST, browOuterUpLeft: 0.8, browInnerUp: 0.3 });
    const brow = await page.evaluate(() => window.broski.rawFace()); const dBrow = await diff(shotRest, await grab());
    ok(t("one raised brow is passed through on the mirrored side and changes the render"), brow.browOuterUpRight > 0.7 && brow.browOuterUpLeft < 0.1 && dBrow > 100, JSON.stringify({ L: brow.browOuterUpLeft, R: brow.browOuterUpRight, changed: dBrow }));
    await settleFace({ ...REST, mouthPucker: 0.8 });
    const puck = await page.evaluate(() => ({ w: window.broski.rawFace(), fw: window.broski.faceWeights() })); const dPuck = await diff(shotRest, await grab());
    ok(t("pucker and the rest of the 24 blendshapes reach the face weights"), puck.fw.mouthPucker > 0.6 && Object.keys(puck.w).length >= 24 && dPuck > 60, "fw.pucker " + puck.fw.mouthPucker + " keys " + Object.keys(puck.w).length + " changed " + dPuck);
    // a smile: emotion event, label, PAD, HUD bars
    await settleFace({ ...REST, mouthSmileLeft: 0.75, mouthSmileRight: 0.75, cheekSquintLeft: 0.5, cheekSquintRight: 0.5 });
    await page.evaluate(() => { window.broski.debugFreeze = false; }); await page.waitForTimeout(600);
    const emo = await page.evaluate(() => ({ list: window.__emo.filter((e) => e.source === "camera"), cur: window.broskiLive.emotion(), bars: [...document.querySelectorAll("#trackhud .th-bars li:not([hidden]) .th-n")].map((n) => n.textContent), looks: document.querySelector('#trackhud [data-k="Looks"]').textContent, pad: document.querySelector('#trackhud [data-k="PAD"]').textContent }));
    const last = emo.list[emo.list.length - 1];
    ok(t("broski:emotion (camera) fires with a plain label, a feeling and a PAD point"), last && /smil/.test(last.label) && last.pad.p > 0.4 && typeof last.confidence === "number" && !("video" in last) && Object.keys(last).sort().join() === "at,confidence,feeling,label,pad,source", JSON.stringify(last));
    ok(t("HUD lists the active blendshapes, the look and PAD"), emo.bars.includes("mouthSmileLeft") && emo.bars.includes("mouthSmileRight") && /smil/.test(emo.looks) && /^P \+/.test(emo.pad), JSON.stringify(emo));
    await page.screenshot({ path: SH + "hud-" + name + ".png" });
    // any Person face: randomize, and the Stylized look
    const edit = page.locator("#personedit"); if (await edit.isVisible()) await edit.click(); await page.waitForTimeout(500);
    await page.locator('#person [data-act="random"]').click(); await page.waitForTimeout(2500);
    const rnd = await page.evaluate(() => ({ real: window.broski.isPersonReal(), smile: window.__realExpr?.[3], side: window.__realSide?.slice(0, 2) }));
    ok(t("a randomized Person face still takes the calibrated smile in Realistic"), rnd.real && rnd.smile > 0.5, JSON.stringify(rnd));
    const looks = page.locator("#person .pc-look button"); await looks.nth(1).click(); await page.waitForTimeout(1500);
    await page.evaluate(() => { window.__stubFace = { browDownLeft: 0.2, browDownRight: 0.2, mouthSmileLeft: 0.06, mouthSmileRight: 0.75 }; }); await page.waitForTimeout(1500);
    const sty = await page.evaluate(() => ({ real: window.broski.isPersonReal(), fw: window.broski.faceWeights() }));
    ok(t("Stylized look gets the same direct weights (mirrored half smile)"), !sty.real && sty.fw.mouthSmileLeft > 0.6 && sty.fw.mouthSmileRight < 0.2, JSON.stringify({ real: sty.real, L: sty.fw.mouthSmileLeft, R: sty.fw.mouthSmileRight }));
    await looks.nth(0).click(); await page.waitForTimeout(1200);
    const closeP = page.locator("#person .pc-close, #person [data-act='close']"); if (await closeP.count()) await closeP.first().click().catch(() => {});
    // hidden tab pauses detection
    await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
    await page.waitForTimeout(300); const c0 = await page.evaluate(() => window.__stubCalls); await page.waitForTimeout(1500); const c1 = await page.evaluate(() => window.__stubCalls);
    const pausedHud = await page.evaluate(() => window.broskiLive.hub.stats.paused);
    await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => false }); document.dispatchEvent(new Event("visibilitychange")); });
    await page.waitForTimeout(1500); const c2 = await page.evaluate(() => window.__stubCalls);
    ok(t("detection pauses while the tab is hidden and resumes after"), c1 - c0 <= 1 && pausedHud && c2 - c1 >= 3, "hidden +" + (c1 - c0) + " visible +" + (c2 - c1));
    // Chat hears the label (never video); LLM PAD; sharing can be turned off
    await page.evaluate(() => { window.__stubFace = { mouthSmileLeft: 0.75, mouthSmileRight: 0.75, cheekSquintLeft: 0.5, cheekSquintRight: 0.5 }; }); await page.waitForTimeout(1200);
    await tap("#earbtn"); await page.waitForTimeout(1200);
    const say = async (txt) => { await page.evaluate((txt) => { const i = document.getElementById("sayin"); i.value = txt; document.getElementById("saybox").requestSubmit(); }, txt); };
    await say("how do i look today"); await page.waitForFunction((n) => window.__emo.some((e) => e.source === "llm"), null, { timeout: 20000 }).catch(() => {});
    const c = chats[chats.length - 1] || {}; const bodyStr = JSON.stringify(c);
    ok(t("Chat request carries a short expression label and nothing else from the camera"), typeof c.userFace === "string" && /smil/.test(c.userFace) && c.userFace.length <= 80 && Object.keys(c).sort().join() === "messages,userFace" && !/data:|base64|landmark|blendshape/i.test(bodyStr), bodyStr.slice(0, 200));
    const llm = await page.evaluate(() => window.__emo.filter((e) => e.source === "llm").pop());
    ok(t("the model's PAD reply becomes a broski:emotion (llm) with the nearest feeling"), llm && llm.feeling === "delighted" && Math.abs(llm.pad.p - 0.85) < 0.01, JSON.stringify(llm));
    await page.waitForTimeout(4000);
    await page.evaluate(() => { const b = document.getElementById("camsharetoggle"); b.checked = false; b.dispatchEvent(new Event("change")); });
    const n0 = chats.length; await say("and now"); await page.waitForFunction((n) => true, null).catch(() => {});
    for (let i = 0; i < 40 && chats.length === n0; i++) await page.waitForTimeout(250);
    const c2b = chats[chats.length - 1] || {};
    ok(t("with 'Tell Chat how my face looks' off, no label is sent"), chats.length > n0 && !("userFace" in c2b), JSON.stringify(c2b).slice(0, 160));
    await page.evaluate(() => { const b = document.getElementById("camsharetoggle"); b.checked = true; b.dispatchEvent(new Event("change")); });
    await tap("#earbtn"); await page.waitForTimeout(600);
    await tap("#cambtn"); await page.waitForTimeout(800);
    ok(t("camera off: raw face released, HUD back to off"), await page.evaluate(() => window.broski.rawFace() === null && document.getElementById("trackhud").dataset.state === "off"));
    // text emotion (Type) into the same PAD space
    const typeBtn = page.locator("#emotebtn"); if (await typeBtn.count()) { await typeBtn.first().click(); await page.waitForTimeout(800);
      const ta = page.locator("#em-input"); await ta.fill("I am so happy and excited today!"); await page.waitForTimeout(900); }
    const txt = await page.evaluate(() => window.__emo.filter((e) => e.source === "text").pop());
    ok(t("typed text emits broski:emotion (text) with a PAD point"), txt && txt.pad && txt.pad.p > 0.3 && /delighted|warm/.test(txt.feeling), JSON.stringify(txt));
    await page.keyboard.press("Escape").catch(() => {});
    // About: Resources
    await page.evaluate(() => { const g = document.getElementById("guide"); g.open = true; document.getElementById("resources").scrollIntoView({ block: "center" }); }); await page.waitForTimeout(500);
    const links = await page.$$eval("#resources a", (as) => as.map((a) => ({ h: a.href, t: a.target, r: a.rel, txt: a.textContent })));
    const WANT = ["https://github.com/joshkim456/visi", "https://x.com/joshkim456/status/2132788333193413068", "https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker/web_js", "https://storage.googleapis.com/mediapipe-assets/Model%20Card%20Blendshape%20V2.pdf", "https://gery.casiez.net/1euro/", "https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback", "https://en.wikipedia.org/wiki/PAD_emotional_state_model"];
    ok(t("About has a Resources section with the 7 verified links, opening in a new tab"), WANT.every((w) => links.some((l) => l.h === w)) && links.every((l) => l.t === "_blank" && /noopener/.test(l.r)), links.length + " links");
    await page.locator("#resources").screenshot({ path: SH + "about-resources-" + name + ".png" });
    ok(t("no console or page errors"), errs.filter((e) => !/INFO:|TensorFlow/.test(e)).length === 0, errs.slice(0, 3).join(" | "));
    await ctx.close();
  }
  await b.close();
}
console.log("\n" + passes + " passed, " + fails + " failed"); process.exit(fails ? 1 : 0);
