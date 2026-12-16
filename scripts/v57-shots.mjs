// 1.25.12 before/after Angry shots in Realistic. BEFORE=1 for the old build. usage: node scripts/v57-shots.mjs <base> <tag>
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://127.0.0.1:4500/", tag = process.argv[3] ?? "after";
const SH = "/workspace/broski-3d-site-shots/v57-";
const only = process.env.ONLY;
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const [dev, cfg] of [["desktop", { viewport: { width: 1280, height: 800 } }], ["iphone", { ...devices["iPhone 13"], defaultBrowserType: undefined }]].filter(([n]) => !only || n === only)) {
  const ctx = await b.newContext(cfg); const page = await ctx.newPage();
  await page.goto(base + "?style=person", { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__personReal && (window.__personReal.ready || window.__personReal.error), null, { timeout: 40000 }).catch(() => {});
  await page.addStyleTag({ content: "#railwrap, #railtab, #topbtns, #tray, #wheelstrip, #actrow, #actions, #panel { visibility: hidden !important }" });
  await page.evaluate(() => window.broski.focus("face")); await page.waitForTimeout(3000);
  await page.evaluate(() => { const s = window.broski; s.debugFreeze = true; s.debugStill = true; s.blinkHold = true; s.clips = []; s.setFeeling("calm"); s.debugAdvance(4); }); await page.waitForTimeout(600);
  await page.screenshot({ path: SH + "calm-" + tag + "-" + dev + ".png" });
  await page.evaluate(() => { const s = window.broski; s.setFeeling("angry"); s.debugAdvance(4); }); await page.waitForTimeout(600);
  await page.screenshot({ path: SH + "angry-chip-" + tag + "-" + dev + ".png" });
  await ctx.close();
}
await b.close(); console.log("shots done", tag);
