
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4174/";
const tag = process.argv[3] ?? "local";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const mobile of [false, true]) {
  const ctx = await browser.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
  if (mobile) await page.tap("#info"); else await page.click("#info");
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => { const g = document.getElementById("guide").getBoundingClientRect(); const b = document.getElementById("below").getBoundingClientRect();
    const li = [...document.querySelectorAll("#guide a")].find((a) => a.href.includes("2131019350727332240")).getBoundingClientRect();
    return { scrollX: Math.round(scrollX), scrollY: Math.round(scrollY), guideLeft: Math.round(g.left), guideRight: Math.round(g.right), belowLeft: Math.round(b.left), linkLeft: Math.round(li.left), vw: innerWidth, docW: document.documentElement.scrollWidth }; });
  console.log(tag, mobile ? "iphone" : "desktop", JSON.stringify(r));
  await page.screenshot({ path: "/workspace/broski-3d-site-shots/v16-resources-" + (mobile ? "iphone" : "desktop") + (tag === "local" ? "" : "-" + tag) + ".png" });
  await ctx.close();
}
await browser.close();
