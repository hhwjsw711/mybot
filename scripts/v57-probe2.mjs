import { chromium } from "playwright-core";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await (await b.newContext({ viewport: { width: 960, height: 640 } })).newPage();
await page.goto("http://127.0.0.1:4500/?style=person", { waitUntil: "networkidle" });
await page.waitForFunction(() => window.__personReal && (window.__personReal.ready || window.__personReal.error), null, { timeout: 40000 }).catch(() => {});
await page.evaluate(() => window.broski.focus("face")); await page.waitForTimeout(2500);
await page.evaluate(() => { const s=window.broski; s.debugFreeze = true; s.debugStill = true; s.blinkHold = true; s.clips=[]; });
for (const [n,fn] of [["face anger", () => { const s=window.broski; s.setFeeling("calm"); s.setFace(null); s.setFace("anger"); }], ["feeling angry", () => { const s=window.broski; s.setFace(null); s.setFeeling("angry"); }]]) {
  await page.evaluate(() => { const s=window.broski; s.setFeeling("calm"); s.setFace(null); s.debugAdvance(4); });
  await page.evaluate(fn); await page.evaluate(() => window.broski.debugAdvance(3)); await page.waitForTimeout(500);
  console.log(n, JSON.stringify(await page.evaluate(() => ({ex: window.__realExpr.map(v=>+v.toFixed(2)), a: window.__realAngry, faceId: window.broski.faceId, feel: window.broski.feeling}))));
}
await b.close();