// 1.15.0 camera mimic upgrade: calibration, lip-gap mouth, wide-eye surprise, glare vs smile, blended feelings, turn/nod directions.
// Fake camera = Riley's labelled take (https://v2.video/riley/expression-tracking/v1) drawn into a canvas stream I can seek, so every check is repeatable.
import { chromium, devices } from "playwright-core"; import fs from "fs";
const base = process.argv[2] ?? "http://localhost:4181/";
const only = process.argv[3] ?? "all";
const SH = "/workspace/broski-3d-site-shots/v21-";
const CLIP = "/workspace/broski-3d-site-test/riley/clip640.mp4";
const B64 = fs.readFileSync(CLIP).toString("base64");
const results = []; let fails = 0;
const ok = (name, cond, info = "") => { results.push([cond, name, info]); if (!cond) fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };

const initFake = (b64) => {
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.src = URL.createObjectURL(new Blob([bin], { type: "video/mp4" })); v.preload = "auto";
  const c = document.createElement("canvas"); c.width = 640; c.height = 360; const g = c.getContext("2d");
  setInterval(() => { try { g.drawImage(v, 0, 0, 640, 360); } catch {} }, 33);
  const seek = (t) => new Promise((res) => { v.pause(); const done = () => { v.removeEventListener("seeked", done); res(); }; v.addEventListener("seeked", done); v.currentTime = t; setTimeout(res, 1500); });
  window.__fake = { v, seek, play: () => v.play(), pause: () => v.pause() };
  navigator.mediaDevices.getUserMedia = async () => c.captureStream(30);
};
const launch = () => chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const snap = (page) => page.evaluate(() => { const L = window.broskiLive, S = window.broski; const m = L.metrics(); return { t: +window.__fake.v.currentTime.toFixed(2), cam: L.camera(), cal: m.calibrating, calDone: m.calibrated, prog: +m.progress.toFixed(2), dom: m.dominant, st: m.strength, mouth: +m.mouth.toFixed(2), wide: +m.wide.toFixed(2), tr: m.track, mix: S.feelingMix(), open: +S.mouthState().open.toFixed(2), feeling: S.feeling, cap: document.getElementById("livebar").hidden ? null : document.getElementById("livetext").textContent, tracking: S.isTracking() }; });
// Centroid of the bright eye pixels on the canvas (Blue glow style: white eyes on a dark head).
const eyeCentroid = async (page) => { const buf = await page.screenshot(); return page.evaluate(async (b64) => { const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0, sx = 0, sy = 0; for (let y = 0; y < c.height * 0.8; y++) for (let x = 0; x < c.width; x++) { const i = (y * c.width + x) * 4; if (d[i] > 240 && d[i + 1] > 240 && d[i + 2] > 240) { n++; sx += x; sy += y; } } return { n, x: n ? sx / n / c.width : 0, y: n ? sy / n / c.height : 0 }; }, buf.toString("base64")); };

for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone";
  const b = await launch();
  const ctx = await b.newContext({ ...(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } }), permissions: ["camera", "microphone"] });
  await ctx.addInitScript(initFake, B64);
  const page = await ctx.newPage(); const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  const tap = (s) => (mobile ? page.tap(s) : page.click(s));
  const tag = (s) => vp + ": " + s;
  await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
  ok(tag("Feelings is still the default style"), await page.evaluate(() => window.broski.styleId === "feelings"));
  // recalibrate is dim while the camera is off
  await tap("#gear"); await page.waitForTimeout(300);
  const off = await page.evaluate(() => { const b = document.getElementById("camrecal"); return { dis: b.disabled, text: b.textContent, hint: document.getElementById("camhint").textContent }; });
  ok(tag("Recalibrate is disabled and says so while the camera is off"), off.dis && /Turn on Copy face/.test(off.hint), JSON.stringify(off));
  await tap("#gear"); await page.waitForTimeout(300);

  // engine convention (no camera): +yaw moves the eyes to screen right, +pitch moves them up. The mimic sends mirrored angles, so a raw +yaw (user's left) goes screen left.
  await page.evaluate(() => document.querySelector('#styles button[data-style="glow"]')?.click()); await page.waitForTimeout(500);
  const conv = {};
  for (const [k, y, pi] of [["c", 0, 0], ["yawPlus", 0.5, 0], ["yawMinus", -0.5, 0], ["pitchPlus", 0, 0.3], ["pitchMinus", 0, -0.3]]) { await page.evaluate(([a, c]) => window.broski.setTracking({ yaw: a, pitch: c, roll: 0, blinkL: 0, blinkR: 0, jaw: 0 }), [y, pi]); await page.waitForTimeout(1200); conv[k] = await eyeCentroid(page); }
  await page.evaluate(() => window.broski.setTracking(null)); await page.waitForTimeout(600);
  ok(tag("engine convention: +yaw looks screen-right, +pitch looks up"), conv.yawPlus.x > conv.c.x && conv.yawMinus.x < conv.c.x && conv.pitchPlus.y < conv.c.y && conv.pitchMinus.y > conv.c.y, JSON.stringify({ c: conv.c, yawPlus: conv.yawPlus.x, yawMinus: conv.yawMinus.x, pitchPlus: conv.pitchPlus.y, pitchMinus: conv.pitchMinus.y }));
  await page.evaluate(() => document.querySelector('#styles button[data-style="feelings"]')?.click()); await page.waitForTimeout(400);
  // ---------- 2. calibration on camera start (take is paused on its relaxed first frame) ----------
  await page.evaluate(() => window.__fake.seek(0));
  await tap("#cambtn");
  let s0 = null; for (let i = 0; i < 80; i++) { await page.waitForTimeout(150); s0 = await snap(page); if (s0.cal && s0.cap && /calibrating/i.test(s0.cap)) break; }
  ok(tag("caption says Hold still, calibrating"), !!s0.cap && /Hold still, calibrating/.test(s0.cap), JSON.stringify({ cap: s0.cap, prog: s0.prog }));
  await page.screenshot({ path: SH + "calibrating-" + vp + ".png" });
  let mid = null; for (let i = 0; i < 40; i++) { await page.waitForTimeout(120); mid = await snap(page); if (mid.prog > 0.3 && mid.cal) break; }
  ok(tag("Broski holds centre while calibrating"), mid.tr && Math.abs(mid.tr.yaw) < 0.001 && Math.abs(mid.tr.pitch) < 0.001, JSON.stringify(mid.tr));
  let s1 = null; for (let i = 0; i < 60; i++) { await page.waitForTimeout(150); s1 = await snap(page); if (!s1.cal && s1.calDone) break; }
  ok(tag("calibration finishes by itself"), s1.calDone && !s1.cal, "prog " + s1.prog);
  ok(tag("calibrated caption shows"), !!s1.cap && /Calibrated/.test(s1.cap), String(s1.cap));
  await page.waitForTimeout(700); const s2 = await snap(page);
  const cal = await page.evaluate(() => window.broskiLive.metrics().cal);
  console.log(vp, "baseline head angles (deg): yaw", (cal.yaw * 57.3).toFixed(1), "pitch", (cal.pitch * 57.3).toFixed(1), " Riley's frame 0 raw: yaw 5.2 pitch 9.3");
  ok(tag("off-centre resting head reads as centre"), Math.abs(cal.yaw) > 0.05 && Math.abs(s2.tr.yaw) < 0.03 && Math.abs(s2.tr.pitch) < 0.03, "rest yaw " + (cal.yaw * 57.3).toFixed(1) + " pitch " + (cal.pitch * 57.3).toFixed(1) + " deg -> reads yaw " + (s2.tr.yaw * 57.3).toFixed(1) + " pitch " + (s2.tr.pitch * 57.3).toFixed(1));
  await page.screenshot({ path: SH + "calibrated-" + vp + ".png" });

  // ---------- turn and nod directions: seek to Riley's labelled moments, measure where Broski's eyes go ----------
  await tap("#cambtn"); await page.waitForTimeout(400);   // camera off, so the style switch below is clean
  await page.evaluate(() => document.querySelector('#styles button[data-style="glow"]')?.click()); await page.waitForTimeout(500);
  await page.evaluate(() => window.__fake.seek(0)); await tap("#cambtn");
  for (let i = 0; i < 80; i++) { await page.waitForTimeout(150); const q = await snap(page); if (q.calDone && !q.cal) break; }
  await page.waitForTimeout(900); const c0 = await eyeCentroid(page); const t0 = await snap(page);
  await page.evaluate(() => window.__fake.seek(15.0)); await page.waitForTimeout(1600);
  const c15 = await eyeCentroid(page); const t15 = await snap(page);
  await page.screenshot({ path: SH + "chin-drop-15s-" + vp + ".png" });
  await page.evaluate(() => window.__fake.seek(21.0)); await page.waitForTimeout(1600);
  const c21 = await eyeCentroid(page); const t21 = await snap(page);
  await page.screenshot({ path: SH + "turn-21s-" + vp + ".png" });
  console.log(vp, "eye centroid neutral", JSON.stringify(c0), "15s", JSON.stringify(c15), "21s", JSON.stringify(c21));
  console.log(vp, "tracked (Broski frame, rad)", "15s", JSON.stringify(t15.tr), "21s", JSON.stringify(t21.tr));
  const ps = await page.evaluate(() => window.broski.pose);
  ok(tag("chin drop at 15 s (Riley pitch +26.3 deg): Broski looks DOWN"), c15.y > c0.y + 0.004 && t15.tr.pitch < -0.1, "eyes y " + c0.y.toFixed(3) + " -> " + c15.y.toFixed(3));
  // Riley's camera is not mirrored: yaw +28.3 deg = face turned to the right of the camera image = the user's own left.
  // A mirror shows that on the left of the screen, so Broski should turn screen-LEFT.
  ok(tag("head turn at 21 s (Riley yaw +28.3 deg): Broski turns like a mirror image (screen left)"), c21.x < c0.x - 0.0008 && t21.tr.yaw < -0.1 && ps.yaw < -0.05, "eyes x " + c0.x.toFixed(3) + " -> " + c21.x.toFixed(3));

  // ---------- full take, played in real time ----------
  await page.evaluate(() => document.querySelector('#styles button[data-style="feelings"]')?.click()); await page.waitForTimeout(400);
  await tap("#cambtn"); await page.waitForTimeout(400);
  await page.evaluate(() => window.__fake.seek(0)); await tap("#cambtn");
  for (let i = 0; i < 80; i++) { await page.waitForTimeout(150); const q = await snap(page); if (q.calDone && !q.cal) break; }
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__fake.play());
  const tl = []; const shots = { 9: false, 16: false, 2: false };
  for (let i = 0; i < 400; i++) {
    await page.waitForTimeout(120); const q = await snap(page); tl.push(q);
    if (!shots[2] && q.t >= 2.2 && q.dom === "delighted") { shots[2] = true; await page.screenshot({ path: SH + "smile-" + vp + ".png" }); }
    if (!shots[9] && q.t >= 8.6 && q.dom === "startled") { shots[9] = true; await page.screenshot({ path: SH + "surprise-open-mouth-" + vp + ".png" }); }
    if (!shots[16] && q.t >= 16 && q.dom === "angry") { shots[16] = true; await page.screenshot({ path: SH + "glare-" + vp + ".png" }); }
    if (q.t >= 21.2) break;
  }
  const w = (a, z) => tl.filter((q) => q.t >= a && q.t <= z);
  const mx = (arr, f) => Math.max(0, ...arr.map(f));
  fs.writeFileSync("/tmp/v21-tl-" + vp + ".json", JSON.stringify(tl));
  // 1) mouth
  const surp = w(7.8, 10.5);
  console.log(vp, "surprise window: jawOpen peaks ~0.24 in Riley's take. mouth input max", mx(surp, (q) => q.mouth), "Broski mouthOpen max", mx(surp, (q) => q.open), "(old mapping would give about", ((0.24 - 0.06) / 0.6 * 1.25).toFixed(2) + ")");
  ok(tag("1 mouth: a clearly open mouth opens Broski's mouth fully"), mx(surp, (q) => q.mouth) >= 0.9 && mx(surp, (q) => q.open) >= 0.85);
  ok(tag("1 mouth: Startled triggers on the open mouth"), surp.some((q) => q.dom === "startled"), "frames startled " + surp.filter((q) => q.dom === "startled").length + "/" + surp.length);
  // 3) wide eyes
  ok(tag("3 eyes: eye widening alone is read (wide > 0.8 in the surprise window)"), mx(surp, (q) => q.wide) > 0.8, "wide max " + mx(surp, (q) => q.wide));
  // 4) smile fade does not flip to angry
  const fade = w(3.0, 6.5), allSm = w(0.5, 12.5);   // (20 to 21 s is a snarl turning into a smile; the page tracks a little behind the video here because headless Chrome has no GPU)
  ok(tag("4 smile: Delighted during the smile"), w(1.8, 3.4).some((q) => q.dom === "delighted"));
  ok(tag("4 smile: a fading closed smile never flips to Angry"), !allSm.some((q) => q.dom === "angry") && !fade.some((q) => q.dom === "angry"), "angry strength max in fade " + mx(fade, (q) => q.st?.angry ?? 0).toFixed(2));
  ok(tag("4 glare: a real glare still reads Angry (15 to 18.5 s)"), w(15.2, 18.5).filter((q) => q.dom === "angry").length >= 3, w(15.2, 18.5).filter((q) => q.dom === "angry").length + " samples");
  // 5) blend
  const blended = tl.filter((q) => q.mix && Object.values(q.mix).filter((v) => v > 0.15).length >= 1 && Object.values(q.mix).some((v) => v > 0.15 && v < 0.85));
  ok(tag("5 blend: the face runs on partial strengths, not only on/off"), blended.length >= 3, blended.length + " samples with a partial mix, e.g. " + JSON.stringify(blended[0]?.mix));
  const twoWay = tl.filter((q) => q.mix && Object.values(q.mix).filter((v) => v > 0.1).length >= 2);
  console.log(vp, "samples with two feelings mixed at once:", twoWay.length, JSON.stringify(twoWay[0]?.mix ?? null));
  ok(tag("5 blend: dominant feeling is named in the caption"), tl.some((q) => q.cap && /^Feeling: (Delighted|Startled|Angry)/.test(q.cap)), JSON.stringify([...new Set(tl.map((q) => q.cap).filter(Boolean))].slice(0, 6)));
  await page.evaluate(() => window.__fake.pause());

  // ---------- 5 in all 7 styles (frozen on the surprised frame, camera live) ----------
  await page.evaluate(() => window.__fake.seek(9.3)); await page.waitForTimeout(1500);
  const styles = await page.evaluate(() => [...document.querySelectorAll("#styles button[data-style]")].map((x) => x.dataset.style));
  console.log(vp, "styles", styles.join(","));
  for (const st of styles) {
    await page.evaluate((id) => document.querySelector('#styles button[data-style="' + id + '"]').click(), st); await page.waitForTimeout(1100);
    const q = await snap(page); const face = await page.evaluate(() => window.broski.faceState());
    ok(tag("5 style " + st + ": blended face is live (startled dominant, mouth open, face pose blended)"), (q.mix?.startled ?? 0) > 0.4 && q.open > 0.6 && face.w > 0.5, JSON.stringify({ dom: q.dom, mix: q.mix, open: q.open, eyeScale: +face.eyeScale.toFixed(2) }));
    await page.screenshot({ path: SH + "style-" + st + "-" + vp + ".png" });
  }
  await page.evaluate(() => document.querySelector('#styles button[data-style="feelings"]').click()); await page.waitForTimeout(500);

  // ---------- recalibrate from settings ----------
  await page.evaluate(() => window.__fake.seek(15.0)); await page.waitForTimeout(1200);
  const before = await snap(page);
  await tap("#gear"); await page.waitForTimeout(350);
  const rb = await page.evaluate(() => { const b = document.getElementById("camrecal"); return { dis: b.disabled, text: b.textContent }; });
  ok(tag("recalibrate button is enabled while the camera is on"), !rb.dis && /Set neutral/.test(rb.text), JSON.stringify(rb));
  await tap("#camrecal"); await page.waitForTimeout(500);
  const rc = await page.evaluate(() => { const b = document.getElementById("camrecal"); return { pressed: b.getAttribute("aria-pressed"), text: b.textContent, cap: document.getElementById("livebar").hidden ? null : document.getElementById("livetext").textContent }; });
  ok(tag("recalibrate looks pressed in and says Calibrating"), rc.pressed === "true" && /Calibrating/.test(rc.text), JSON.stringify(rc));
  await page.screenshot({ path: SH + "recalibrate-" + vp + ".png" });
  for (let i = 0; i < 80; i++) { await page.waitForTimeout(150); const q = await snap(page); if (q.calDone && !q.cal) break; }
  await page.waitForTimeout(800); const after = await snap(page);
  console.log(vp, "chin-down pose before recalibration pitch", (before.tr.pitch * 57.3).toFixed(1), "after", (after.tr.pitch * 57.3).toFixed(1));
  ok(tag("recalibrating at a new resting pose makes it read centre"), Math.abs(before.tr.pitch) > 0.1 && Math.abs(after.tr.pitch) < 0.05);
  await page.evaluate(() => window.__fake.seek(0)); await page.waitForTimeout(1500); const back = await snap(page);
  ok(tag("and the old pose now reads as a head tilt the other way"), back.tr.pitch > 0.1, "pitch " + (back.tr.pitch * 57.3).toFixed(1));
  const rb2 = await page.evaluate(() => document.getElementById("camrecal").getAttribute("aria-pressed")); ok(tag("button released after calibrating"), rb2 === "false");
  await tap("#gear"); await page.waitForTimeout(300);

  // ---------- camera off returns to the old behaviour ----------
  await tap("#cambtn"); await page.waitForTimeout(700);
  const offS = await page.evaluate(() => ({ tracking: window.broski.isTracking(), mix: window.broski.feelingMix(), feeling: window.broski.feeling, cam: window.broskiLive.camera() }));
  ok(tag("camera off: tracking released, no feeling mix, back to calm"), !offS.tracking && offS.mix === null && offS.feeling === "calm" && offS.cam === "off", JSON.stringify(offS));
  ok(tag("no page errors"), errs.length === 0, JSON.stringify(errs));
  await ctx.close(); await b.close();
}
console.log("\n" + (fails ? fails + " FAILED" : "ALL PASSED") + " of " + results.length);
process.exit(fails ? 1 : 0);
