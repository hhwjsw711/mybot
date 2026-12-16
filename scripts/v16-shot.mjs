
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4174/";
const tag = process.argv[3] ?? "t";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errs = []; page.on("pageerror", (e) => errs.push(e.message));
await page.goto(base + "?style=orb", { waitUntil: "networkidle" }); await page.waitForTimeout(1200);
const clip = await page.evaluate(() => { const b = window.broski.headBox(); const c = document.getElementById("view").getBoundingClientRect(); const u = b.rx / 0.15 / 2.762;
  const cx = c.left + b.x, cy = c.top + b.y; const hw = 0.5 * u, top = 0.62 * u, bot = 0.75 * u;
  return { x: Math.round(cx - hw), y: Math.round(cy - top), width: Math.round(hw * 2), height: Math.round(top + bot) }; });
await page.screenshot({ path: "/tmp/v16-" + tag + "-idle-orb.png", clip });
await page.evaluate(() => window.broski.setAssist("speaking"));
// grab several frames, pick the most open
let best = -1;
for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(40);
  const o = await page.evaluate(() => window.broski.mouthState().open);
  if (o > best) { best = o; await page.screenshot({ path: "/tmp/v16-" + tag + "-speaking-orb.png", clip }); }
}
console.log(tag, "maxOpen", best.toFixed(2), JSON.stringify(clip), JSON.stringify(errs));
await browser.close();
