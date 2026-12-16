// usage: node scripts/v28-shots.mjs <base> <tag>  full-page shots: Feelings Angry + Broski 3D, front and 3/4, iPhone 13 and desktop
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4205/", tag = process.argv[3] ?? "before";
const SH = "/workspace/broski-3d-site-shots/v28-";
for (const vp of ["iphone", "desktop"]) {
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const ctx = await b.newContext(vp === "iphone" ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  for (const [st, feel] of [["feelings", "angry"], ["broski", null], ["glow", null], ["orb", null], ["clay", null], ["joystick", null]]) {
    await page.goto(base + "?style=" + st, { waitUntil: "networkidle" }); await page.waitForTimeout(600);
    await page.evaluate((f) => { const s = window.broski; if (f) s.setFeeling(f); s.debugPose = { yaw: 0, pitch: 0, roll: 0 }; s.setCamera(0, 0.0, 5.2); }, feel);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: SH + tag + "-" + st + (feel ? "-" + feel : "") + "-" + vp + ".png" });
    if (st === "broski" || st === "feelings") {
      await page.evaluate(() => { const s = window.broski; s.debugPose = { yaw: 40 * Math.PI / 180, pitch: -12 * Math.PI / 180, roll: 6 * Math.PI / 180 }; s.setCamera(0.5, 0.1, 3.6); });
      await page.waitForTimeout(600); await page.screenshot({ path: SH + tag + "-" + st + "-turn-" + vp + ".png" });
    }
  }
  await b.close();
}