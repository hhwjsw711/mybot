
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4174/";
for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone";
  const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  for (const style of ["glow", "clay", "feelings"]) {
    const ctx = await browser.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    const errs = []; page.on("pageerror", (e) => errs.push(e.message));
    await page.goto(base + "?style=" + style, { waitUntil: "networkidle" }); await page.waitForTimeout(1000);
    const tap = (s) => (mobile ? page.tap(s) : page.click(s));
    const trayOpen = () => page.evaluate(() => !document.getElementById("tray").hidden);
    await tap("#wheelbtn"); await page.waitForTimeout(600);
    const out = { open: await trayOpen() };
    await tap('#actrow .wi[data-gesture="blink"]'); await page.waitForTimeout(300);
    out.afterBlink = await trayOpen();
    await tap('#wheelstrip .wi[data-feeling="startled"]'); await page.waitForTimeout(300);
    out.afterFeeling = await trayOpen();
    out.colors = await page.evaluate(() => {
      const lab = [...document.querySelectorAll("#wheelstrip .wi.feel .lab")];
      const sel = document.querySelector("#wheelstrip .wi.feel.sel .lab");
      const act = document.querySelector("#actrow .wi");
      const c = document.getElementById("trayclose"); const r = c.getBoundingClientRect(); const t = document.getElementById("tray").getBoundingClientRect();
      const ar = document.getElementById("actrow").getBoundingClientRect();
      return { label: getComputedStyle(lab[0]).color, selLabel: sel && getComputedStyle(sel).color, action: getComputedStyle(act).color, trayBg: getComputedStyle(document.getElementById("tray")).backgroundColor,
        close: { w: Math.round(r.width), h: Math.round(r.height), right: Math.round(t.right - r.right), top: Math.round(r.top - t.top), aria: c.getAttribute("aria-label"), overlapsActrow: r.left < ar.right && ar.top < r.bottom && r.top < ar.bottom } };
    });
    if (style === "glow") await page.screenshot({ path: "/workspace/broski-3d-site-shots/v14-tray-" + vp + ".png" });
    else await page.screenshot({ path: "/workspace/broski-3d-site-shots/v14-tray-" + style + "-" + vp + ".png" });
    await tap("#trayclose"); await page.waitForTimeout(300);
    out.afterX = await trayOpen();
    if (!mobile) {
      await tap("#wheelbtn"); await page.waitForTimeout(500);
      await page.keyboard.press("Escape"); await page.waitForTimeout(300);
      out.afterEsc = await trayOpen();
    }
    console.log(vp, style, JSON.stringify(out), "errors", JSON.stringify(errs));
    await ctx.close();
  }
  await browser.close();
}
