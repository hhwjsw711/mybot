import { chromium, devices } from "playwright-core";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const out = process.argv[2] ?? "/workspace/broski-3d-site-shots/g-";
for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone";
  const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage(); const errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (m.type() === "error" && !/INFO:|TensorFlow|Failed to load/.test(m.text())) errs.push(m.text()); });
  await page.goto("http://localhost:4310/", { waitUntil: "networkidle" }); await page.waitForTimeout(900);
  const tap = (s) => (mobile ? page.tap(s) : page.click(s));
  await page.screenshot({ path: out + "default-" + vp + ".png" });
  await tap('#styles button[data-style="orb"]'); await page.waitForTimeout(2200);
  await tap("#wheelbtn"); await page.waitForTimeout(900);
  await page.screenshot({ path: out + "orb-tray-" + vp + ".png" });
  await tap("#trayclose").catch(() => {}); await page.waitForTimeout(300);
  await tap("#cleanbtn"); await page.waitForFunction(() => getComputedStyle(document.getElementById("hud")).opacity === "0", null, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(400);
  await page.screenshot({ path: out + "clean-" + vp + ".png" });
  console.log(vp, errs.slice(0, 3).join("|"));
  await ctx.close();
}
await b.close();
