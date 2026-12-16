import { chromium, devices } from "playwright-core";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const vp of ["desktop", "iphone"]) {
  const ctx = await b.newContext(vp === "iphone" ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage(); const errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await page.goto("http://localhost:4310/", { waitUntil: "networkidle" }); await page.waitForTimeout(800);
  const tap = (s) => (vp === "iphone" ? page.tap(s) : page.click(s));
  await tap('#styles button[data-style="orb"]'); await page.waitForTimeout(2500);
  await page.screenshot({ path: "/workspace/broski-3d-site-shots/v41-orb-first-" + vp + ".png" });
  console.log(vp, errs.slice(0, 3).join("|"));
  await ctx.close();
}
await b.close();
