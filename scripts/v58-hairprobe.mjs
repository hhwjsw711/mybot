// 1.25.13: rerun only the v55 long-hair check on iPhone 13, timing how long the cards take to switch.
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://127.0.0.1:4520/";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await b.newContext({ ...devices["iPhone 13"], defaultBrowserType: undefined }); const page = await ctx.newPage();
await page.goto(base + "?style=person", { waitUntil: "networkidle" });
await page.waitForFunction(() => window.__personReal && window.__personReal.ready, null, { timeout: 60000 });
await page.evaluate(() => window.broski.focus("full")); await page.waitForTimeout(1500);
const edit = page.locator("#personedit"); if (await edit.isVisible()) await edit.click(); await page.waitForTimeout(400);
await page.locator("#person .pc-tabs button", { hasText: /^Hair$/ }).click(); await page.waitForTimeout(300);
for (const round of [1, 2]) for (const [v, nm] of [[2, "short"], [3, "bob"], [4, "long"], [8, "waves"], [5, "ponytail"], [6, "bun"]]) {
  const t0 = Date.now(); await page.locator('#person .pc-row[data-key="hair"] button[data-v="' + v + '"]').click();
  let st = ""; while (Date.now() - t0 < 15000) { st = await page.evaluate(() => window.__cards?.style); if (st === nm) break; await page.waitForTimeout(100); }
  const at1800 = Date.now() - t0;
  const build = await page.evaluate(() => window.__personReal.lastBuildMs);
  console.log("round", round, nm, st === nm ? "ok" : "MISS", "switched after ms", at1800, "lastBuildMs", Math.round(build));
}
await b.close();
