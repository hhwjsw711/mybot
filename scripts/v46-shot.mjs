// quick Person screenshots: node scripts/v46-shot.mjs [base] [tag] [json-params] [focus] [open]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://127.0.0.1:4460/";
const tag = process.argv[3] ?? "dev";
const params = process.argv[4] ? JSON.parse(process.argv[4]) : null;
const focus = process.argv[5] ?? "full";
const openUI = process.argv[6] === "open";
const vps = (process.argv[7] ?? "desktop,iphone").split(",");
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const vp of vps) {
  const mobile = vp === "iphone";
  const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await page.goto(base + "?style=person", { waitUntil: "networkidle" }); await page.waitForTimeout(1500);
  if (params) await page.evaluate((p) => window.broskiPerson.set(p), params);
  if (openUI) await page.evaluate(() => window.broskiPerson.open());
  if (process.env.NOEYES) await page.evaluate(() => { const t = setInterval(() => { if (window.broski.personR) { window.broski.personR.debug.noEyes = true; clearInterval(t); } }, 50); });
  await page.evaluate((f) => { window.broski.focus(f); }, focus);
  await page.evaluate(() => { window.broski.debugPose = { yaw: 0, pitch: 0, roll: 0 }; });
  await page.waitForTimeout(2500);
  const info = await page.evaluate(() => ({ ri: window.broski.renderInfo(), st: window.broski.personStats(), style: window.broski.styleId }));
  await page.screenshot({ path: "/workspace/broski-3d-site-shots/v46-" + tag + "-" + vp + ".png" });
  console.log(vp, JSON.stringify(info), errs.slice(0, 5).join(" | "));
  await ctx.close();
}
await b.close();
