// 1.6.0 verification. Usage: node scripts/v7-test.mjs <baseUrl> <desktop|iphone> [prefix]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4174/";
const vp = process.argv[3] ?? "desktop";
const pre = process.argv[4] ?? "v7";
const out = "/workspace/broski-3d-site-shots/";
const mobile = vp === "iphone";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await browser.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined, acceptDownloads: true } : { viewport: { width: 1280, height: 800 }, acceptDownloads: true });
const page = await ctx.newPage();
const errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(900);
const tap = async (sel) => (mobile ? page.tap(sel) : page.click(sel));
const log = (k, v) => console.log(k, JSON.stringify(v));
const face = () => page.evaluate(() => { const f = window.broski.faceState(); return { id: f.id, brow: +f.brow.toFixed(2), lean: +f.lean.toFixed(3) }; });
const setStyle = (id) => page.evaluate((s) => document.querySelector('#styles button[data-style="' + s + '"]').click(), id);
// diamond labels
log("diamond", await page.$$eval("#actions .act", (bs) => bs.map((b) => b.dataset.pos + ":" + b.querySelector(".lbl").textContent + (b.querySelector("kbd") ? "(" + b.querySelector("kbd").textContent + ")" : ""))));
for (const st of ["broski", "ascii", "joystick", "glow"]) {
  await setStyle(st); await page.waitForTimeout(400);
  await tap('#actions .act[data-gesture="angry"]'); await page.waitForTimeout(700);
  const f = await face();
  await page.screenshot({ path: out + pre + "-angry-" + st + "-" + vp + ".png" });
  await page.waitForTimeout(3200);
  log("angryButton", { style: st, during: f, after: await face() });
}
if (!mobile) { await page.keyboard.press("3"); await page.waitForTimeout(600); log("key3", await face()); await page.waitForTimeout(3200); }
// wheel has Think
await setStyle("broski"); await tap("#wheelbtn"); await page.waitForTimeout(500);
log("wheel", await page.$$eval("#wheel .wi", (bs) => bs.map((b) => b.textContent)));
await page.screenshot({ path: out + pre + "-wheel-" + vp + ".png" });
await page.keyboard.press("Escape"); await page.waitForTimeout(300);
// feelings bar
await setStyle("feelings"); await page.waitForTimeout(400);
await tap("#wheelbtn"); await page.waitForTimeout(600);
const barInfo = () => page.evaluate(() => {
  const s = document.getElementById("wheelstrip"); const r = s.getBoundingClientRect();
  const toks = [...s.querySelectorAll(".wi")].map((b) => { const g = b.querySelector(".glyph").getBoundingClientRect(); return { label: b.querySelector(".lab").textContent, w: Math.round(g.width), h: Math.round(g.height), sel: b.classList.contains("sel") }; });
  const box = (id) => { const e = document.getElementById(id); if (!e || e.hidden) return null; const q = e.getBoundingClientRect(); return [Math.round(q.left), Math.round(q.top), Math.round(q.right), Math.round(q.bottom)]; };
  const overlaps = (a, b) => a && b && a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const sb = [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)];
  return { hidden: s.hidden, strip: sb, scrollLeft: Math.round(s.scrollLeft), scrollWidth: s.scrollWidth, clientWidth: s.clientWidth, fades: s.className, tokens: toks.length, minToken: Math.min(...toks.map((t) => Math.min(t.w, t.h))), selected: toks.filter((t) => t.sel).map((t) => t.label), overlapJoy: overlaps(sb, box("joy")), overlapActions: overlaps(sb, box("actions")) };
});
log("bar", await barInfo());
await page.screenshot({ path: out + pre + "-bar-" + vp + ".png" });
// scroll the strip
await page.evaluate(() => { const s = document.getElementById("wheelstrip"); s.scrollLeft = s.scrollWidth; });
await page.waitForTimeout(300);
log("barScrolled", await barInfo());
await page.screenshot({ path: out + pre + "-bar-scrolled-" + vp + ".png" });
await page.evaluate(() => { document.getElementById("wheelstrip").scrollLeft = 0; });
// select angry token
await page.click('#wheelstrip .wi[data-feeling="angry"]'); await page.waitForTimeout(500);
log("barSelectAngry", { feeling: await page.evaluate(() => window.broski.feeling), bar: await barInfo() });
await page.screenshot({ path: out + pre + "-bar-selected-" + vp + ".png" });
if (!mobile) {
  await page.keyboard.press("]"); await page.waitForTimeout(200);
  log("bracketNext", (await barInfo()).selected);
  await page.keyboard.press("ArrowLeft"); await page.waitForTimeout(200);
  log("arrowPrev", (await barInfo()).selected);
  await page.keyboard.press("Enter"); await page.waitForTimeout(300);
  log("enterSelect", await page.evaluate(() => window.broski.feeling));
}
log("errors", errs);
await browser.close();
