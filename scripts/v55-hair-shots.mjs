import { chromium } from "playwright-core";
const base = "http://127.0.0.1:4482/"; const SH = "/workspace/broski-3d-site-shots/v55-";
const styles = (process.env.STYLES || "4,8,5,6,3").split(",").map(Number); const views = (process.env.VIEWS || "front,3q,side").split(",");
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await (await b.newContext({ viewport: { width: 900, height: 900 } })).newPage(); const errs = [];
page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
await page.goto(base + "?style=person", { waitUntil: "networkidle" });
await page.waitForFunction(() => window.__personReal && (window.__personReal.ready || window.__personReal.error), null, { timeout: 40000 }).catch(() => {});
await page.addStyleTag({ content: "#hud > *:not(#view), #person, #styles { visibility: hidden !important }" });
await page.evaluate(() => { window.broski.blinkHold = true; window.broski.debugPose = { yaw: 0, pitch: 0, roll: 0 }; });
const NAMES = ["bald","buzz","short","bob","long","ponytail","bun","curly","waves"];
for (const h of styles) {
  await page.evaluate((h) => window.broski.setPerson({ ...window.broski.personP, hair: h, hairColor: 1 }), h); await page.waitForTimeout(1500);
  console.log(NAMES[h], JSON.stringify(await page.evaluate(() => window.__cards)));
  for (const v of views) { const yaw = v === "front" ? 0 : v === "3q" ? 0.75 : v === "back" ? 3.1 : 1.5;
    await page.evaluate((yaw) => window.broski.setCamera(yaw, 0.06, 3.6), yaw); await page.waitForTimeout(900);
    await page.screenshot({ path: SH + "hair-" + NAMES[h] + "-" + v + ".png" }); }
}
console.log("errors", errs.slice(0, 4)); await b.close();