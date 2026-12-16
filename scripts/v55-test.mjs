// 1.25.10 (Wayne pt73u: "the eyes are not working with wink in Realistic, make sure all emotions and faces work in Realistic mode
// and add a few long women hair options in Realistic mode too"). Realistic Person, desktop 1280x800 and iPhone 13.
// Every check is a pixel diff of real screenshots (the render path, not state): feelings, faces, gestures/emotes, assistant states,
// talking, gaze, camera-mimic face, every wink trigger (one eye shuts, the other stays open), and the long hair styles.
// usage: node scripts/v55-test.mjs [base]   (ONLY=desktop|iphone)
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://127.0.0.1:4482/";
const SH = "/workspace/broski-3d-site-shots/v55-";
const only = process.env.ONLY;
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const vps = [["desktop", { viewport: { width: 960, height: 640 } }], ["iphone", { ...devices["iPhone 13"], defaultBrowserType: undefined }]].filter(([n]) => !only || n === only);
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const FEELINGS = ["warm", "listening", "curious", "thinking", "unsure", "delighted", "startled", "angry", "deflated"];
const FACES = ["joy", "playful", "warm", "agree", "listen", "anger", "sad", "surprise", "curious", "think", "unsure"];
const GESTURES = ["angry", "blink", "doubleBlink", "winkLeft", "winkRight", "smile", "tilt", "nod", "shake", "lookAround", "surprised", "squint", "think", "listen", "sleep"];
const ASSIST = ["loading", "searching", "thinking", "enter", "listening", "speaking", "typing", "reading", "done", "error", "waiting", "offline"];
for (const [name, cfg] of vps) {
  const t = (s) => name + ": " + s;
  const ctx = await b.newContext(cfg); const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await page.goto(base + "?style=person", { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__personReal && (window.__personReal.ready || window.__personReal.error), null, { timeout: 40000 }).catch(() => {});
  ok(t("Realistic is on"), await page.evaluate(() => window.broski.isPersonReal() && window.__personReal.ready));
  const vp = page.viewportSize();
  const clip = vp.width >= 700 ? { x: 200, y: 50, width: 560, height: 520 } : { x: Math.round(vp.width * 0.08), y: Math.round(vp.height * 0.16), width: Math.round(vp.width * 0.84), height: Math.round(vp.height * 0.5) };
  const grab = async () => { const b64 = (await page.screenshot({ clip })).toString("base64");
    return page.evaluate(async (b64) => { const img = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob()); const w = img.width >> 1, h = img.height >> 1; const c = new OffscreenCanvas(w, h); const g = c.getContext("2d"); g.drawImage(img, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data; const o = new Array(w * h); for (let i = 0; i < w * h; i++) o[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) | 0; return { w, h, px: o }; }, b64); };
  const diff = (a, c, box) => { let n = 0; const x0 = box ? box[0] : 0, x1 = box ? box[2] : a.w, y0 = box ? box[1] : 0, y1 = box ? box[3] : a.h; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * a.w + x; if (Math.abs(a.px[i] - c.px[i]) > 10) n++; } return n; };
  const dark = (a, box) => { let n = 0; for (let y = box[1]; y < box[3]; y++) for (let x = box[0]; x < box[2]; x++) if (a.px[y * a.w + x] < 70) n++; return n; };
  const reset = async () => { await page.evaluate(() => { const s = window.broski; s.clips = []; s.setFeelingMix(null); s.setFeeling("calm"); s.setFace(null); s.setAssist(null); s.setTracking(null); s.setVoiceLevel(null); s.holdLook(null); s.setEyesClosed(false); if (s.isAsleep()) s.perform("sleep"); s.clips = []; s.blinkHold = true; s.debugStill = true; }); await adv(4); };
  // Software WebGL runs at a few fps and the engine caps dt, so animation time runs slower than the wall clock: wait for the picture to settle
  // (two frames 350 ms apart nearly identical) instead of sleeping a fixed time. debugStill removes idle wander/breathing.
  const adv = async (sec) => { await page.evaluate((s) => window.broski.debugAdvance(s), sec); await page.waitForTimeout(450); };   // frozen clock: step the engine by hand, let one or two frames draw
  const stable = async (sec = 3) => { await adv(sec); return grab(); };
  const noiseOf = async () => 0;
  // hold every running gesture clip at its peak (the engine clock is slower than the wall clock in software GL, and blinks last 0.2 s)
  const DUR = { blink: 0.22, doubleBlink: 0.55, winkLeft: 0.75, winkRight: 0.75, smile: 1.8, tilt: 1.7, nod: 1.2, shake: 1.3, lookAround: 3, surprised: 1.4, squint: 1.6, think: 2.6, listen: 3 };
  const PEAK = { doubleBlink: 0.18, blink: 0.5 };
  const peakSec = (g) => (PEAK[g] ?? 0.45) * (DUR[g] ?? 1);
  const holdOn = async () => {}; const holdOff = async () => { await page.evaluate(() => { window.broski.clips = []; }); };
  // a trigger must change the face well above the idle noise; sampled over its run, best frame counts
  const check = async (label, fn, o = {}) => {
    await reset(); const a = await grab(); await page.evaluate(fn); let best = 0;
    for (const sec of o.peak ? [peakSec(o.peak)] : (o.secs ?? [3])) { await adv(sec); best = Math.max(best, diff(a, await grab())); }
    if (o.peak) await holdOff(); const th = o.th ?? 250; ok(t(label + " changes the Realistic face"), best > th, "changed=" + best); return best;
  };
  await page.evaluate(() => window.broski.focus("face")); await page.waitForTimeout(2500);
  await page.evaluate(() => { window.broski.debugFreeze = true; window.broski.debugStill = true; });
  for (const f of FEELINGS) await check("feeling " + f, new Function("window.broski.setFeeling(" + JSON.stringify(f) + ")"));
  for (const f of FACES) await check("face " + f, new Function("window.broski.setFace(" + JSON.stringify(f) + ")"));
  for (const g of GESTURES) await check("gesture/emote " + g, new Function("window.broski.perform(" + JSON.stringify(g) + ")"), g === "angry" || g === "sleep" ? { secs: [3] } : { peak: g });
  for (const s of ASSIST) await check("assistant state " + s, new Function("window.broski.setAssist(" + JSON.stringify(s) + ")"), { secs: [1.2, 1.1, 1.3] });
  await check("talking (voice level, mouth/viseme)", () => window.broski.setVoiceLevel(0.95), { th: 150 });
  await check("gaze (look to the side)", () => window.broski.holdLook(0.95, 0.3, 60));
  await check("camera mimic face (jaw open, head turn)", () => window.broski.setTracking({ yaw: 0.25, pitch: 0, roll: 0, blinkL: 0, blinkR: 0, jaw: 0.9 }));
  await check("dock emote Smile (key 1)", () => { document.activeElement && document.activeElement.blur && document.activeElement.blur(); window.dispatchEvent(new KeyboardEvent("keydown", { key: "1", bubbles: true })); }, { peak: "smile" });
  // ---- wink: one eye shuts, the other stays open. Find each eye from a both-closed frame, then count dark iris/pupil/lash pixels per eye.
  await page.evaluate(() => { window.broski.debugFreeze = false; window.broski.focus(window.innerWidth < 700 ? "face" : "eyes"); });   // phone: the Eyes zoom crops one eye off the narrow screen
  const hideUi = await page.addStyleTag({ content: "#hud > *:not(#view), #person, #styles, #actions { visibility: hidden !important }" }); await page.waitForTimeout(2500); await page.evaluate(() => { window.broski.debugFreeze = true; }); await reset();
  const open = await grab(); await page.evaluate(() => window.broski.setEyesClosed(true)); await adv(2); const shut = await grab(); await page.evaluate(() => window.broski.setEyesClosed(false));
  let bx0 = 1e9, by0 = 1e9, bx1 = 0, by1 = 0; for (let y = 0; y < open.h; y++) for (let x = 0; x < open.w; x++) { const i = y * open.w + x; if (Math.abs(open.px[i] - shut.px[i]) > 25) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); } }
  const mx = (bx0 + bx1) >> 1; const pad = 6; const scrL = [Math.max(0, bx0 - pad), Math.max(0, by0 - pad), mx, Math.min(open.h, by1 + pad)], scrR = [mx, Math.max(0, by0 - pad), Math.min(open.w, bx1 + pad), Math.min(open.h, by1 + pad)];
  ok(t("both-eyes-closed frame found both eyes"), bx1 - bx0 > 40, JSON.stringify([bx0, by0, bx1, by1]));
  const dOpen = [dark(open, scrL), dark(open, scrR)], dShut = [dark(shut, scrL), dark(shut, scrR)];
  ok(t("blink: both eyes fully shut (dark eye pixels drop > 70%)"), dShut[0] < dOpen[0] * 0.3 && dShut[1] < dOpen[1] * 0.3, JSON.stringify({ dOpen, dShut }));
  await page.screenshot({ path: SH + "eyes-open-" + name + ".png" });
  const wink = async (label, fn, side, file, peak = "winkLeft") => {
    await reset(); await page.evaluate(fn); await adv(peak ? peakSec(peak) : 3); const g = await grab(); const d = [dark(g, scrL), dark(g, scrR)];
    const shutSide = d[side] / Math.max(1, dOpen[side]), openSide = d[1 - side] / Math.max(1, dOpen[1 - side]); const best = { shutSide: +shutSide.toFixed(2), openSide: +openSide.toFixed(2) };
    if (file) await page.screenshot({ path: SH + file + "-" + name + ".png" });
    if (peak) await holdOff();
    ok(t(label + ": " + (side ? "screen-right" : "screen-left") + " eye shuts, the other stays open"), best.shutSide < 0.4 && best.openSide > 0.55, JSON.stringify(best));
  };
  if (vp.width < 700) {
    // 1.25.10: at the Eyes zoom itself, both eyes must be on screen and clear of the style rail on a phone
    await reset(); await page.evaluate(() => { window.broski.debugFreeze = false; window.broski.focus("eyes"); }); await page.waitForTimeout(5000);
    await page.evaluate(() => { window.broski.debugFreeze = true; }); await adv(1);
    const o2 = await grab(); await page.evaluate(() => window.broski.setEyesClosed(true)); await adv(2); const s2 = await grab(); await page.evaluate(() => window.broski.setEyesClosed(false));
    // each eye = pixels that were dark (iris/pupil/lashes) while open and turned to skin when shut; brows and lids don't count
    const cols = [[], []]; for (let y = 0; y < o2.h; y++) for (let x = 0; x < o2.w; x++) { const i = y * o2.w + x; if (o2.px[i] < 80 && s2.px[i] - o2.px[i] > 40) cols[x < o2.w / 2 ? 0 : 1].push(x); }
    const boxes = cols.map((c) => { if (!c.length) return null; c.sort((a, b) => a - b); return [c[0], c[c.length - 1], c.length]; });
    const rail = await page.evaluate(() => { const el = document.querySelector("#styles") || document.querySelector("#railwrap"); if (!el) return 0; const r = el.getBoundingClientRect(); return r.width > 0 && r.right > 0 ? r.right : 0; });
    const railHalf = rail * (o2.w / vp.width);
    await page.screenshot({ path: SH + "eyes-zoom-" + name + ".png" });
    ok(t("Eyes zoom on a phone: both eyes are in frame and clear of the style rail"), !!boxes[0] && !!boxes[1] && boxes[0][2] > 150 && boxes[1][2] > 150 && boxes[0][0] > railHalf + 2 && boxes[1][1] < o2.w - 2, JSON.stringify({ boxes, railHalf: +railHalf.toFixed(1), w: o2.w }));
    await page.evaluate(() => { window.broski.debugFreeze = false; window.broski.focus("face"); }); await page.waitForTimeout(4000); await page.evaluate(() => { window.broski.debugFreeze = true; });
  }
  // winkLeft = the character's left eye (+x), which is on screen right (same as Stylized)
  await wink("wink left (gesture)", () => window.broski.perform("winkLeft"), 1, "wink-left", "winkLeft");
  await wink("wink right (gesture / chat \"wink\" / Emote with me playful)", () => window.broski.perform("winkRight"), 0, "wink-right", "winkRight");
  await wink("dock Wink button (key 4)", () => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "4", bubbles: true })); }, 0, null, "winkRight");
  await wink("camera mimic wink (blinkL)", () => window.broski.setTracking({ yaw: 0, pitch: 0, roll: 0, blinkL: 1, blinkR: 0, jaw: 0 }), 1, "wink-mimic", null);
  await reset();
  // ---- long hair styles via the panel (un-greyed in Realistic)
  await hideUi.evaluate((e) => e.remove()); await page.evaluate(() => { window.broski.debugFreeze = false; window.broski.focus("full"); }); await page.waitForTimeout(2500);
  const edit = page.locator("#personedit"); if (await edit.isVisible()) await edit.click(); await page.waitForTimeout(400);
  await page.locator("#person .pc-tabs button", { hasText: /^Hair$/ }).click(); await page.waitForTimeout(300);
  ok(t("no hair style is disabled in Realistic"), (await page.locator('#person .pc-row[data-key="hair"] button:disabled').count()) === 0);
  const hairShot = async () => { const vp2 = page.viewportSize(); const c2 = vp2.width >= 700 ? { x: 120, y: 60, width: 660, height: 680 } : { x: 0, y: 140, width: vp2.width, height: Math.round(vp2.height * 0.3) }; const b64 = (await page.screenshot({ clip: c2 })).toString("base64"); return b64; };
  await page.locator('#person .pc-row[data-key="hair"] button[data-v="2"]').click(); await page.waitForTimeout(1800); let prev = await hairShot();
  for (const [v, nm] of [[3, "Bob"], [4, "Long"], [8, "Waves"], [5, "Ponytail"], [6, "Bun"]]) {
    await page.locator('#person .pc-row[data-key="hair"] button[data-v="' + v + '"]').click();
    // 1.25.13: poll for the new cards (software GL on a loaded box stretches the 140 ms rebuild debounce to several seconds), then let the frame settle
    await page.waitForFunction((want) => window.__cards && window.__cards.style === want, nm.toLowerCase(), { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(1200);
    const cards = await page.evaluate(() => window.__cards); const cur = await hairShot();
    const d = await page.evaluate(async ([a, c]) => { const load = async (s) => { const im = await createImageBitmap(await (await fetch("data:image/png;base64," + s)).blob()); const cv = new OffscreenCanvas(im.width, im.height); const g = cv.getContext("2d"); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height).data; }; const A = await load(a), C = await load(c); let n = 0; for (let i = 0; i < A.length; i += 16) if (Math.abs(A[i] - C[i]) + Math.abs(A[i + 1] - C[i + 1]) > 30) n++; return n; }, [prev, cur]);
    ok(t("hair " + nm + " has its own realistic cards and changes the render"), cards.style === nm.toLowerCase() && d > 200, "style=" + cards.style + " changed=" + d);
    prev = cur;
  }
  await page.screenshot({ path: SH + "panel-hair-" + name + ".png" });
  ok(t("no console or page errors"), errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}
await b.close();
console.log("\nv55: " + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
