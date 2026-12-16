// v60 probe: quick shots of chosen hair styles (STYLES=4,2 FOCUS=face) to /tmp/v60p-*.png
import { chromium, devices } from "playwright-core";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await b.newContext(process.env.VP === "iphone" ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 960, height: 640 } }); const page = await ctx.newPage(); const errs = [];
page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
if (process.env.NOUNDER) await page.addInitScript(() => { window.__noUnder = true; });
await page.goto("http://127.0.0.1:4482/?style=person", { waitUntil: "networkidle" });
await page.waitForFunction(() => window.__personReal && (window.__personReal.ready || window.__personReal.error), null, { timeout: 60000 }).catch(() => {});
console.log("ready", await page.evaluate(() => [window.__personReal.ready, window.__personReal.error]));
const edit = page.locator("#personedit"); if (await edit.isVisible()) await edit.click(); await page.waitForTimeout(400);
await page.locator("#person .pc-tabs button", { hasText: /^Hair$/ }).click(); await page.waitForTimeout(300);
const N = ["bald","buzz","short","bob","long","ponytail","bun","curly","waves"];
for (const v of (process.env.STYLES ?? "4").split(",")) { await page.locator('#person .pc-row[data-key="hair"] button[data-v="' + v + '"]').click();
  await page.waitForFunction((w) => window.__cards && window.__cards.style === w, N[+v], { timeout: 30000 }).catch(() => {});
  console.log(JSON.stringify(await page.evaluate(() => window.__cards)));
  const hide = await page.addStyleTag({ content: "#hud > *:not(#view), #person, #styles, #actions, #nav, header { visibility: hidden !important }" });
  await page.evaluate((fz) => window.broski.focus(fz), process.env.FOCUS ?? "face"); await page.waitForTimeout(2500);
  await page.screenshot({ path: "/tmp/v60p-" + N[+v] + ".png", clip: { x: 180, y: 30, width: 600, height: 580 } }); await hide.evaluate((e) => e.remove()); }
console.log("errs", errs.slice(0, 3)); await b.close();
