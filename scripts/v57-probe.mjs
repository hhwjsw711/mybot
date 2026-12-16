import { chromium } from "playwright-core";
const base = "http://127.0.0.1:4500/";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await (await b.newContext({ viewport: { width: 960, height: 640 } })).newPage();
await page.goto(base + "?style=person", { waitUntil: "networkidle" });
await page.waitForFunction(() => window.__personReal && (window.__personReal.ready || window.__personReal.error), null, { timeout: 40000 }).catch(() => {});
await page.evaluate(() => window.broski.focus("face")); await page.waitForTimeout(2500);
await page.evaluate(() => { window.broski.debugFreeze = true; window.broski.debugStill = true; window.broski.blinkHold = true; });
const feelings = (process.argv[2] ?? "calm,angry,delighted,startled,deflated,unsure,warm,listening,curious,thinking").split(",");
for (const f of feelings) {
  await page.evaluate((f) => { const s = window.broski; s.clips=[]; s.setFace(null); s.setFeeling("calm"); if (f.startsWith("face:")) s.setFace(f.slice(5)); else if (f.startsWith("g:")) s.perform(f.slice(2)); else s.setFeeling(f); }, f);
  await page.evaluate(() => window.broski.debugAdvance(3)); await page.waitForTimeout(500);
  await page.screenshot({ path: "/tmp/v57-probe-" + f.replace(":","_") + ".png", clip: {x:200,y:50,width:560,height:520} });
}
await b.close();