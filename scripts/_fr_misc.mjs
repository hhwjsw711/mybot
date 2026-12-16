import { chromium, devices } from "playwright-core";
const base = process.argv[2];
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream","--autoplay-policy=no-user-gesture-required"] });
for (const vp of ["desktop","iphone"]) {
  const mobile = vp === "iphone";
  const ctx = await b.newContext({ ...(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } }), permissions: ["camera","microphone"] });
  const page = await ctx.newPage(); const errs = []; page.on("pageerror", e => errs.push(e.message));
  const tap = s => mobile ? page.tap(s) : page.click(s);
  for (const bg of ["off","on"]) {
    await page.goto(base + "?style=broski&bgq=0.5" + (bg === "on" ? "&bg=headroom" : ""), { waitUntil: "networkidle" }); await page.waitForTimeout(900);
    const on = await page.evaluate(() => window.broskiBg.layer.on ?? null);
    await tap("#cambtn"); let s; for (let i = 0; i < 40; i++) { await page.waitForTimeout(500); s = await page.evaluate(() => ({ cam: window.broskiLive.camera(), tr: window.broski.isTracking() })); if (s.cam === "on") break; }
    await page.waitForTimeout(1500); const s2 = await page.evaluate(() => ({ cam: window.broskiLive.camera(), tr: window.broski.isTracking() }));
    await tap("#cambtn"); await page.waitForTimeout(500);
    await tap("#earbtn"); let e; for (let i = 0; i < 20; i++) { await page.waitForTimeout(500); e = await page.evaluate(() => window.broskiLive.ear()); if (e !== "off") break; }
    await tap("#earbtn"); await page.waitForTimeout(400); const e2 = await page.evaluate(() => window.broskiLive.ear());
    await tap("#emotebtn"); await page.waitForTimeout(500);
    const em = await page.evaluate(() => !document.getElementById("emote").hidden);
    await page.fill("#em-input", "hello there"); await page.waitForTimeout(900);
    const mouth = await page.evaluate(() => ({ assist: window.broski.assist, rec: !document.getElementById("em-rec").hidden }));
    console.log(vp, "bg", bg, JSON.stringify({ bgLayer: on, cam: s2, ear: e, earOff: e2, emoteOpen: em, mouth }));
  }
  console.log(vp, "errors", JSON.stringify(errs)); await ctx.close();
}
await b.close();