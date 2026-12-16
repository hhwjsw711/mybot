import { chromium, devices } from "playwright-core";
const base = process.argv[2]; const out = process.argv[3]; const bgq = process.argv[4] ?? "";
import fs from "node:fs"; fs.mkdirSync(out, { recursive: true });
const styles = ["broski","glow","orb","clay","feelings","joystick","ascii"];
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const vp of ["desktop", "iphone"]) {
  for (const st of styles) {
    const ctx = await b.newContext(vp === "iphone" ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript(() => { let s = 12345; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; });
    const page = await ctx.newPage();
    await page.clock.install({ time: 0 }); await page.clock.pauseAt(1000);
    await page.goto(base + "?style=" + st + bgq, { waitUntil: "load" });
    await page.clock.runFor(2500);
    await page.waitForTimeout(300);
    await page.screenshot({ path: out + "/" + vp + "-" + st + ".png", timeout: 120000 });
    await ctx.close();
  }
  console.log(vp, "done");
}
await b.close();
