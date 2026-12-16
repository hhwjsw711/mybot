// usage: node scripts/v28-measure.mjs <base> [tag]  prints neck metrics per style, desktop + iPhone 13
import { chromium, devices } from "playwright-core"; import { neckMetrics } from "./_neck28.mjs";
const base = process.argv[2] ?? "http://localhost:4205/";
const out = {};
for (const vp of ["desktop", "iphone"]) {
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const ctx = await b.newContext(vp === "iphone" ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage(); page.__base = base;
  for (const st of ["broski", "glow", "orb", "clay", "feelings", "joystick"]) { const r = await neckMetrics(page, st); out[vp + "/" + st] = r; console.log(vp.padEnd(8), st.padEnd(9), JSON.stringify(r)); }
  await b.close();
}