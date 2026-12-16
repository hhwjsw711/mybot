// 1.25.15 hair realism pass (Wayne pt91u "ok do the hair"). Realistic Person, desktop 960x640 and iPhone 13, every hair style.
// PHASE=before saves the pre-change shots and perf; PHASE=after (default) saves the new shots, checks the flow-field/clump/under-layer
// cards, the head-turn sway, the two-lobe highlight (render changed vs before), triangle growth and frame time vs the before run.
// usage: node scripts/v60-test.mjs [base]   (ONLY=desktop|iphone, PHASE=before|after)
import { chromium, devices } from "playwright-core";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:4482/";
const DIR = "/workspace/broski-3d-site-shots/";
const PHASE = process.env.PHASE ?? "after"; const only = process.env.ONLY;
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const vps = [["desktop", { viewport: { width: 960, height: 640 } }], ["iphone", { ...devices["iPhone 13"], defaultBrowserType: undefined }]].filter(([n]) => !only || n === only);
const STYLES = [[0, "bald"], [1, "buzz"], [2, "short"], [3, "bob"], [4, "long"], [5, "ponytail"], [6, "bun"], [7, "curly"], [8, "waves"]];
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const pngDiff = (page, a, c) => page.evaluate(async ([a, c]) => { const load = async (s) => { const im = await createImageBitmap(await (await fetch("data:image/png;base64," + s)).blob()); const cv = new OffscreenCanvas(im.width, im.height); const g = cv.getContext("2d"); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height).data; }; const A = await load(a), C = await load(c); if (A.length !== C.length) return -1; let n = 0; for (let i = 0; i < A.length; i += 16) if (Math.abs(A[i] - C[i]) + Math.abs(A[i + 1] - C[i + 1]) + Math.abs(A[i + 2] - C[i + 2]) > 30) n++; return n; }, [a, c]);
for (const [name, cfg] of vps) {
  const t = (s) => name + ": " + s;
  const ctx = await b.newContext(cfg); const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await page.goto(base + "?style=person", { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__personReal && (window.__personReal.ready || window.__personReal.error), null, { timeout: 60000 }).catch(() => {});
  ok(t("Realistic is on"), await page.evaluate(() => window.broski.isPersonReal() && window.__personReal.ready));
  const edit = page.locator("#personedit"); if (await edit.isVisible()) await edit.click(); await page.waitForTimeout(400);
  await page.locator("#person .pc-tabs button", { hasText: /^Hair$/ }).click(); await page.waitForTimeout(300);
  const vp = page.viewportSize(); const phone = vp.width < 700;
  const clip = phone ? { x: 0, y: Math.round(vp.height * 0.12), width: vp.width, height: Math.round(vp.height * 0.5) } : { x: 180, y: 30, width: 600, height: 580 };
  const frameMs = () => page.evaluate(() => new Promise((res) => { const ts = []; const f = (x) => { ts.push(x); if (ts.length < 26) requestAnimationFrame(f); else { const d = ts.slice(1).map((v, i) => v - ts[i]).sort((a, b) => a - b); res({ median: d[d.length >> 1], mean: d.reduce((s, v) => s + v, 0) / d.length }); } }; requestAnimationFrame(f); }));
  const perf = {};
  const beforePath = DIR + "v60-perf-before-" + name + ".json"; const before = existsSync(beforePath) ? JSON.parse(readFileSync(beforePath, "utf8")) : null;
  for (const [v, st] of STYLES) {
    await page.locator('#person .pc-row[data-key="hair"] button[data-v="' + v + '"]').click();
    await page.waitForFunction((want) => window.__cards && window.__cards.style === want, st, { timeout: 30000 }).catch(() => {});
    const cards = await page.evaluate(() => window.__cards);
    ok(t(st + " cards built"), cards && cards.style === st && (st === "bald" ? cards.hairTris === 0 : cards.hairTris > 0), JSON.stringify(cards));
    const hide = await page.addStyleTag({ content: "#hud > *:not(#view), #person, #styles, #actions, #nav, header, .toast { visibility: hidden !important }" });
    for (const fz of ["face", "full"]) {
      await page.evaluate((fz) => { const s = window.broski; s.debugFreeze = false; s.focus(fz); s.setTracking(null); }, fz); await page.waitForTimeout(2200);
      await page.evaluate(() => { const s = window.broski; s.debugStill = true; s.debugFreeze = true; }); await page.waitForTimeout(500);
      const file = DIR + "v60-" + PHASE + "-" + st + "-" + fz + "-" + name + ".png"; await page.screenshot({ path: file, clip });
      if (PHASE === "after" && st !== "bald") { const bf = DIR + "v60-before-" + st + "-" + fz + "-" + name + ".png";
        if (existsSync(bf)) { const d = await pngDiff(page, readFileSync(bf).toString("base64"), readFileSync(file).toString("base64")); ok(t(st + " " + fz + " render changed vs before (flow, clumps, highlight)"), d > 150, "changed=" + d); } }
      await page.evaluate(() => { const s = window.broski; s.debugFreeze = false; s.debugStill = false; });
    }
    await page.waitForTimeout(600); const fm = await frameMs(); perf[st] = { ...fm, hairTris: cards ? cards.hairTris : 0, under: cards ? cards.underTris ?? 0 : 0 };
    if (PHASE === "after") {
      if (st !== "bald") ok(t(st + " has a fine under-layer and clumps"), (cards.underTris ?? 0) > 0 && (cards.clumps ?? 0) > 0, "under=" + cards.underTris + " clumps=" + cards.clumps);
      if (before && before.perf[st] && st !== "bald") { const g = cards.hairTris / Math.max(1, before.perf[st].hairTris); ok(t(st + " hair triangles grow at most 35%"), g <= 1.35, "x" + g.toFixed(2)); }
      if (st !== "bald" && st !== "bun" && st !== "buzz") {
        // sway: swing the head with the camera-mimic pose and read the spring the hair vertex shader gets
        let mx = 0; for (const yaw of [0.35, -0.35, 0.35]) { await page.evaluate((y) => window.broski.setTracking({ yaw: y, pitch: 0.15, roll: 0, blinkL: 0, blinkR: 0, jaw: 0 }), yaw);
          for (let k = 0; k < 6; k++) { await page.waitForTimeout(70); mx = Math.max(mx, await page.evaluate(() => { const s = window.__hairSway; return s ? Math.hypot(s.x, s.y, s.z) * s.amt : 0; })); } }
        ok(t(st + " sways on a head turn"), mx > (["long", "waves", "ponytail", "bob"].includes(st) ? 0.0006 : 0.00003), "tip=" + (mx * 1000).toFixed(2) + " mm");
        await page.evaluate(() => window.broski.setTracking(null)); await page.waitForTimeout(5000);
        const rest = await page.evaluate(() => { const s = window.__hairSway; return s ? Math.hypot(s.x, s.y, s.z) * s.amt : 0; }); ok(t(st + " sway settles"), rest < Math.max(0.0012, mx * 0.6), "rest=" + (rest * 1000).toFixed(2) + " mm");
      }
    }
    await hide.evaluate((e) => e.remove());
  }
  if (PHASE === "before") writeFileSync(beforePath, JSON.stringify({ perf }, null, 1));
  else { writeFileSync(DIR + "v60-perf-after-" + name + ".json", JSON.stringify({ perf }, null, 1));
    if (before) { const ks = Object.keys(perf).filter((k) => before.perf[k]); const r = ks.reduce((s, k) => s + perf[k].median / before.perf[k].median, 0) / ks.length;
      ok(t("frame time does not regress noticeably (avg ratio <= 1.2)"), r <= 1.2, "ratio=" + r.toFixed(3) + " " + ks.map((k) => k + ":" + before.perf[k].median.toFixed(1) + "->" + perf[k].median.toFixed(1)).join(" ")); } }
  console.log(t("perf " + JSON.stringify(Object.fromEntries(Object.entries(perf).map(([k, v]) => [k, Math.round(v.median * 10) / 10])))));
  ok(t("no console or page errors"), errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}
await b.close();
console.log("\nv60 " + PHASE + ": " + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
