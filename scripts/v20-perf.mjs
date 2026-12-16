import { chromium, devices } from "playwright-core";
const base = "http://localhost:4191/";
const ids = ["headroom","aurora","halftone","cyc","contour","synth","riso","warp","mercury","rain","chroma"];
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const vp of ["desktop", "iphone"]) {
  const ctx = await b.newContext(vp === "iphone" ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const fps = async (secs) => page.evaluate((s) => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < s * 1000) requestAnimationFrame(f); else res(n / s); }; requestAnimationFrame(f); }), secs);
  await page.goto(base + "?style=feelings", { waitUntil: "networkidle" }); await page.waitForTimeout(800);
  const off = await fps(3);
  console.log(vp, "scene fps, bg OFF:", off.toFixed(1));
  await page.evaluate(() => window.broskiBg.apply(true, 0));
  const out = [];
  for (let i = 0; i < ids.length; i++) {
    await page.evaluate((i) => { window.broskiBg.apply(true, i); window.broskiBg.layer.pinQuality = true; }, i);
    await page.waitForTimeout(400);
    const ms = await page.evaluate(() => window.broskiBg.layer.bench(6));
    const size = await page.evaluate(() => { const c = document.getElementById("bgview"); return c.width + "x" + c.height; });
    const f = await fps(2);
    out.push(ids[i] + ": " + ms.toFixed(1) + " ms/draw @" + size + ", scene " + f.toFixed(1) + " fps");
  }
  console.log(vp, "bg ON per background:\n  " + out.join("\n  "));
  await page.evaluate(() => window.broskiBg.apply(false));
  await page.waitForTimeout(500);
  console.log(vp, "scene fps, bg OFF again:", (await fps(3)).toFixed(1));
  // adaptive resolution check: unpinned, run 4s and report quality scale
  await page.evaluate(() => { window.broskiBg.layer.pinQuality = false; window.broskiBg.apply(true, 0); });
  await page.waitForTimeout(6000);
  console.log(vp, "adaptive canvas after 6s:", await page.evaluate(() => { const c = document.getElementById("bgview"); return c.width + "x" + c.height + " css " + c.clientWidth + "x" + c.clientHeight; }));
  // reduced-motion time scale
  await ctx.close();
}
const rctx = await b.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
const rp = await rctx.newPage(); await rp.goto(base + "?style=broski&bgq=1&bg=headroom", { waitUntil: "networkidle" }); await rp.waitForTimeout(500);
const t0 = await rp.evaluate(() => window.broskiBg.layer.tAcc); await rp.waitForTimeout(2000); const t1 = await rp.evaluate(() => window.broskiBg.layer.tAcc);
const nctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); const np = await nctx.newPage(); await np.goto(base + "?style=broski&bgq=1&bg=headroom", { waitUntil: "networkidle" }); await np.waitForTimeout(500);
const n0 = await np.evaluate(() => window.broskiBg.layer.tAcc); await np.waitForTimeout(2000); const n1 = await np.evaluate(() => window.broskiBg.layer.tAcc);
console.log("backdrop time advance over 2s: reduced-motion", (t1 - t0).toFixed(2), "vs normal", (n1 - n0).toFixed(2), "calm flag", await rp.evaluate(() => window.broskiBg.layer.reduce.matches));
await b.close();
