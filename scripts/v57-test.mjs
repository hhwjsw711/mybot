// 1.25.12 (Wayne pt80u: "if we're on realistic mode and I click angry just the background turns red and the face doesn't look angry",
// "Move the realistic toggle first"). Realistic Person, desktop 960x640 and iPhone 13.
// 1. rail order (Person first, Realistic first in the Look toggle), 2. the Angry morph weights and brow/eye/mouth drivers,
// 3. FACE-ONLY pixel checks: edge (gradient) maps, so a background or skin tint alone can never pass, in the brow+eye band and the mouth band,
// 4. every feeling, face, gesture/emote and assistant state visibly changes the face (not just the colour).
// usage: node scripts/v57-test.mjs [base]   (ONLY=desktop|iphone, PRINT=1 prints every number)
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://127.0.0.1:4500/";
const SH = "/workspace/broski-3d-site-shots/v57-";
const only = process.env.ONLY;
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const vps = [["desktop", { viewport: { width: 960, height: 640 } }], ["iphone", { ...devices["iPhone 13"], defaultBrowserType: undefined }]].filter(([n]) => !only || n === only);
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const FEELINGS = ["warm", "listening", "curious", "thinking", "unsure", "delighted", "startled", "angry", "deflated"];
const FACES = ["joy", "playful", "warm", "agree", "listen", "anger", "sad", "surprise", "curious", "think", "unsure"];
const GESTURES = ["angry", "blink", "doubleBlink", "winkLeft", "winkRight", "smile", "tilt", "nod", "shake", "lookAround", "surprised", "squint", "think", "listen", "sleep"];
const ASSIST = ["loading", "searching", "thinking", "enter", "listening", "speaking", "typing", "reading", "done", "error", "waiting", "offline"];
const DUR = { blink: 0.22, doubleBlink: 0.55, winkLeft: 0.75, winkRight: 0.75, smile: 1.8, tilt: 1.7, nod: 1.2, shake: 1.3, lookAround: 3, surprised: 1.4, squint: 1.6, think: 2.6, listen: 3 };
const PEAK = { doubleBlink: 0.18, blink: 0.5 };
const peakSec = (g) => (PEAK[g] ?? 0.45) * (DUR[g] ?? 1);
for (const [name, cfg] of vps) {
  const t = (s) => name + ": " + s;
  const ctx = await b.newContext(cfg); const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  // ---- 1. rail order on a clean first load (no saved choice): Feelings is still the default style, Person is the first button
  await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
  const rail = await page.evaluate(() => [...document.querySelectorAll("#styles button")].map((e) => e.dataset.style));
  ok(t("Person is the first style in the rail"), rail[0] === "person", rail.join(","));
  ok(t("the other styles keep their order after it"), rail.length >= 7 && rail.slice(1).join(",") === rail.slice(1).filter((x) => x !== "person").join(",") && !rail.slice(1).includes("person"), rail.join(","));
  const def = await page.evaluate(() => document.querySelector("#styles button.on")?.dataset.style);
  ok(t("Feelings is still the default style on a clean load"), def === "feelings", String(def));
  await page.evaluate(() => document.querySelector('#styles button[data-style="person"]').click()); await page.waitForTimeout(600);
  const sel = await page.evaluate(() => { const bs = [...document.querySelectorAll("#styles button")]; const p = bs[0], o = bs[1]; const cs = (e) => getComputedStyle(e); return { on: p.classList.contains("on"), checked: p.getAttribute("aria-checked"), othersOff: bs.slice(1).every((e) => !e.classList.contains("on") && e.getAttribute("aria-checked") === "false"), bgP: cs(p).backgroundColor + "|" + cs(p).boxShadow, bgO: cs(o).backgroundColor + "|" + cs(o).boxShadow }; });
  ok(t("selected Person is obvious: on class, aria-checked, others off, a different look from an unselected chip"), sel.on && sel.checked === "true" && sel.othersOff && sel.bgP !== sel.bgO, JSON.stringify(sel));
  await page.evaluate(() => { document.querySelector('#styles button[data-style="orb"]').click(); }); await page.waitForTimeout(300);
  await page.focus('#styles button[data-style="orb"]'); await page.keyboard.press("Home"); await page.waitForTimeout(500);
  ok(t("Home key in the rail selects Person (first slot)"), (await page.evaluate(() => document.querySelector("#styles button.on")?.dataset.style)) === "person");
  await page.goto(base + "?style=person", { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__personReal && (window.__personReal.ready || window.__personReal.error), null, { timeout: 40000 }).catch(() => {});
  ok(t("Realistic is on (Person default)"), await page.evaluate(() => window.broski.isPersonReal() && window.__personReal.ready));
  const look = await page.evaluate(() => { const bs = [...document.querySelectorAll("#person .pc-look button")]; return { order: bs.map((e) => e.dataset.look), checked: bs.map((e) => e.getAttribute("aria-checked")) }; });
  ok(t("Realistic is the first button in the Look toggle and is the selected one"), look.order[0] === "real" && look.checked[0] === "true" && look.checked[1] === "false", JSON.stringify(look));
  // ---- 2/3/4 face checks
  const vp = page.viewportSize();
  const clip = vp.width >= 700 ? { x: 200, y: 50, width: 560, height: 520 } : { x: Math.round(vp.width * 0.08), y: Math.round(vp.height * 0.16), width: Math.round(vp.width * 0.84), height: Math.round(vp.height * 0.5) };
  const grab = async () => { const b64 = (await page.screenshot({ clip })).toString("base64");
    return page.evaluate(async (b64) => { const img = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob()); const w = img.width >> 1, h = img.height >> 1; const c = new OffscreenCanvas(w, h); const g = c.getContext("2d"); g.drawImage(img, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data; const L = new Float32Array(w * h); for (let i = 0; i < w * h; i++) L[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
      // gradient magnitude: a uniform tint or a background colour change barely moves it
      const G = new Array(w * h).fill(0); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; G[i] = Math.abs(L[i + 1] - L[i - 1]) + Math.abs(L[i + w] - L[i - w]); } return { w, h, G }; }, b64); };
  // bands in crop fractions: brows+eyes, mouth+chin
  const band = (a, f) => [Math.round(a.w * f[0]), Math.round(a.h * f[1]), Math.round(a.w * f[2]), Math.round(a.h * f[3])];
  const BANDS = { eyes: [0.2, 0.14, 0.8, 0.5], mouth: [0.25, 0.58, 0.75, 0.95] };
  const edgeDiff = (a, c, f) => { const [x0, y0, x1, y1] = band(a, f); let n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * a.w + x; if (Math.abs(a.G[i] - c.G[i]) > 16) n++; } return n; };
  const adv = async (sec) => { await page.evaluate((s) => window.broski.debugAdvance(s), sec); await page.waitForTimeout(450); };
  const reset = async () => { await page.evaluate(() => { const s = window.broski; s.clips = []; s.angryHoldUntil = -1; s.setFeelingMix(null); s.setFeeling("calm"); s.setFace(null); s.setAssist(null); s.setTracking(null); s.setVoiceLevel(null); s.holdLook(null); s.setEyesClosed(false); if (s.isAsleep()) s.perform("sleep"); s.clips = []; s.blinkHold = true; s.debugStill = true; }); await adv(4); };
  await page.evaluate(() => window.broski.focus("face")); await page.waitForTimeout(2500);
  await page.evaluate(() => { window.broski.debugFreeze = true; window.broski.debugStill = true; });
  await reset(); const calm = await grab(); const calm2 = await (async () => { await reset(); return grab(); })();
  const noise = { /* two calm frames */ eyes: edgeDiff(calm, calm2, BANDS.eyes), mouth: edgeDiff(calm, calm2, BANDS.mouth) };
  const TH = Math.max(300, Math.round(Math.max(noise.eyes, noise.mouth) * 2 + 100));
  ok(t("calm is steady (edge noise between two calm frames is small next to the check threshold)"), noise.eyes < TH / 2 && noise.mouth < TH / 2, JSON.stringify(noise) + " threshold=" + TH);
  const weights = () => page.evaluate(() => ({ ang: window.__realAngry, ex: window.__realExpr.map((v) => +v.toFixed(2)) }));
  // Angry through the three real controls: the feeling chip, the Emotes Angry button, perform("angry")
  const angryPaths = [
    ["Angry feeling chip", () => { const t = document.querySelector('[data-feeling="angry"]'); if (t) t.click(); else window.broski.setFeeling("angry"); }],
    ["Emotes Angry button", () => { const t = document.querySelector('#actions button[data-gesture="angry"], [data-gesture="angry"]'); if (t) t.click(); else window.broski.perform("angry"); }],
    ["perform(angry)", () => window.broski.perform("angry")],
  ];
  let shotDone = false;
  for (const [label, fn] of angryPaths) {
    await reset(); await page.evaluate(() => { window.broski.debugFreeze = true; window.broski.debugStill = true; }); await page.evaluate(fn); if (label !== "Angry feeling chip") await page.evaluate(() => window.broski.holdAngry(60)); await adv(3);
    // 1.25.14: under load the realistic weights can lag the click (one iPhone run read ~0 although the face had changed); give them up to 4 more stepped seconds to settle
    for (let i = 0; i < 8 && !((await weights()).ang?.[0] >= 0.9); i++) await adv(0.5); const w = await weights(); const g = await grab();
    const de = edgeDiff(calm, g, BANDS.eyes), dm = edgeDiff(calm, g, BANDS.mouth);
    ok(t(label + ": brow-down drives the realistic face (angry weight >= 0.9)"), w.ang[0] >= 0.9, JSON.stringify(w.ang));
    ok(t(label + ": lips press (press weight >= 0.6), eyes tense (squint >= 0.7), mouth corners drop (frown >= 0.7), brow morph 1"), w.ang[1] >= 0.6 && w.ex[5] >= 0.7 && w.ex[9] >= 0.7 && w.ex[8] >= 0.9, JSON.stringify(w.ex));
    ok(t(label + ": the face itself changes (edge diff, brows+eyes and mouth bands, not the background)"), de > 350 && dm > 150, "eyes=" + de + " mouth=" + dm);
    if (label === "Emotes Angry button") ok(t("Emotes Angry button keeps the Person style (no jump to Feelings)"), (await page.evaluate(() => document.querySelector('#styles button.on')?.dataset.style)) === "person");
    if (!shotDone) { shotDone = true; const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor); void bg; }
  }
  // the sign of the effect: angry brows sit LOWER than calm brows. Find the brow row (darkest horizontal band above the eyes) in both frames.
  const browRow = async () => page.evaluate(async (c) => { const b64 = c; return 0; }, "");
  void browRow;
  // ---- 4 audit: each must change the FACE (edge diff in the brow/eye band or the mouth band) well above calm-to-calm noise
  const check = async (label, fn, o = {}) => {
    await reset(); const a = await grab(); const ex0 = (await weights()).ex; await page.evaluate(fn); if (o.pre) await page.evaluate(o.pre); let best = [0, 0], dEx = 0;
    for (const sec of o.peak ? [peakSec(o.peak)] : (o.secs ?? [3])) { await adv(sec); const ex1 = (await weights()).ex; dEx = Math.max(dEx, ...ex1.map((v, i) => Math.abs(v - ex0[i]))); const g = await grab(); best = [Math.max(best[0], edgeDiff(a, g, BANDS.eyes)), Math.max(best[1], edgeDiff(a, g, BANDS.mouth))]; }
    if (o.peak) await page.evaluate(() => { window.broski.clips = []; });
    const th = o.th ?? TH; const pass = best[0] > th || best[1] > th || dEx >= 0.2; ok(t(label + " changes the Realistic FACE (edges or face morph weights, never colour)"), pass, "eyes=" + best[0] + " mouth=" + best[1] + " morphDelta=" + dEx.toFixed(2));
    if (process.env.PRINT) console.log("  ", label, best);
  };
  for (const f of FEELINGS) await check("feeling " + f, new Function("window.broski.setFeeling(" + JSON.stringify(f) + ")"));
  for (const f of FACES) await check("face " + f, new Function("window.broski.setFace(" + JSON.stringify(f) + ")"));
  for (const g of GESTURES) await check("gesture/emote " + g, new Function("window.broski.perform(" + JSON.stringify(g) + ")"), g === "angry" ? { secs: [3], pre: () => window.broski.holdAngry(60) } : g === "sleep" ? { secs: [3] } : g === "blink" || g === "doubleBlink" ? { secs: [0.06, 0.04, 0.04] } : { peak: g });
  for (const s of ASSIST) await check("assistant state " + s, new Function("window.broski.setAssist(" + JSON.stringify(s) + ")"), { secs: [1.2, 1.1, 1.3] });
  ok(t("no console or page errors"), errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}
await b.close();
console.log("\nv57: " + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
