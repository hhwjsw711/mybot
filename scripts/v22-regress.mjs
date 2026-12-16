// 1.16.0 regression: with no seed, every background must render exactly as in 1.15.0 (frozen time, deterministic frame).
// Compares the background canvas pixels only (the avatar in front keeps animating, so full-page screenshots never match byte for byte).
// usage: node scripts/v22-regress.mjs <new base> <1.15.0 base>
import { chromium, devices } from "playwright-core";
const A = process.argv[2] ?? "http://localhost:4195/", B = process.argv[3] ?? "http://localhost:4196/";
const ids = ["headroom","aurora","halftone","cyc","contour","synth","riso","warp","mercury","rain","chroma"];
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const grab = (page) => page.evaluate(() => { const c = document.getElementById("bgview"); const t = document.createElement("canvas"); t.width = c.width; t.height = c.height; const g = t.getContext("2d"); g.drawImage(c, 0, 0); return Array.from(g.getImageData(0, 0, c.width, c.height).data); });
let fails = 0, n = 0;
for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone";
  for (const style of ["glow", "feelings"]) { // 1.18.1: ASCII removed; Feelings (the default) replaces it
    const shots = [];
    for (const base of [A, B]) {
      const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage(); const out = {};
      for (const id of ids) {
        await page.goto(base + "?style=" + style + "&bg=" + id + "&bgq=1", { waitUntil: "networkidle" }); await page.waitForTimeout(900);
        await page.evaluate(() => { window.broskiBg.layer.fixedTime = 7.3; window.broskiBg.layer.forceE = 0.3; }); await page.waitForTimeout(500);
        out[id] = await grab(page);
      }
      shots.push(out); await ctx.close();
    }
    for (const id of ids) {
      const x = shots[0][id], y = shots[1][id]; let diff = 0; for (let i = 0; i < Math.max(x.length, y.length); i++) if (x[i] !== y[i]) diff++;
      const same = x.length === y.length && diff === 0; n++; if (!same) fails++;
      console.log((same ? "PASS " : "FAIL ") + vp + " " + style + " " + id + ": no seed matches 1.15.0 (" + diff + " values differ)");
    }
  }
}
await b.close();
console.log((fails ? fails + " FAILED" : "ALL PASSED") + " of " + n);
