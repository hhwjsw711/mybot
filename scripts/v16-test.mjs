
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4174/";
const prefix = process.argv[3] ?? "v16";
const SH = "/workspace/broski-3d-site-shots/" + prefix + "-";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone";
  const ctx = await browser.newContext({ ...(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } }), deviceScaleFactor: mobile ? 3 : 2 });
  const page = await ctx.newPage();
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  const tap = (s) => (mobile ? page.tap(s) : page.click(s));
  await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(1200);
  const clip = () => page.evaluate(() => { const b = window.broski.headBox(); const c = document.getElementById("view").getBoundingClientRect(); const u = b.rx / 0.15 / 2.762;
    const cx = c.left + b.x, cy = c.top + b.y; const hw = 0.46 * u, top = 0.6 * u, bot = 0.68 * u;
    const x = Math.max(0, cx - hw), y = Math.max(0, cy - top);
    return { x: Math.round(x), y: Math.round(y), width: Math.round(Math.min(innerWidth, cx + hw) - x), height: Math.round(Math.min(innerHeight, cy + bot) - y) }; });
  const shot = async (name) => page.screenshot({ path: SH + name + "-" + vp + ".png", clip: await clip() });
  const peak = async (name, frames = 36) => { let best = -1; for (let i = 0; i < frames; i++) { await page.waitForTimeout(35); const o = await page.evaluate(() => window.broski.mouthState().open); if (o > best) { best = o; await shot(name); } } return best; };
  const mouth = () => page.evaluate(() => window.broski.mouthState());
  for (const style of ["orb", "glow", "clay", "feelings", "ascii", "broski"]) {
    await page.evaluate((s) => { window.broski.setAssist(null); window.broski.setFeeling("calm"); window.broski.setStyle(s); }, style);
    await page.waitForTimeout(1100);
    await shot(style + "-idle");
    const idle = await mouth();
    await page.evaluate(() => window.broski.setAssist("speaking"));
    const sp = await peak(style + "-speaking");
    console.log(vp, style, "idle", JSON.stringify(idle), "speakingPeakOpen", sp.toFixed(2));
  }
  // moods: happy smile, sad frown, surprised open
  await page.evaluate(() => { window.broski.setAssist(null); window.broski.setStyle("orb"); });
  for (const f of ["delighted", "deflated", "startled"]) {
    await page.evaluate((f) => window.broski.setFeeling(f), f); await page.waitForTimeout(1300);
    await shot("orb-mood-" + f);
    console.log(vp, "mood", f, JSON.stringify(await mouth()));
  }
  // emote with me typing
  await page.evaluate(() => window.broski.setFeeling("calm"));
  await tap("#emotebtn"); await page.waitForTimeout(500);
  if (mobile) await page.tap("#em-input"); else await page.click("#em-input");
  const typeP = page.keyboard.type("Hello there, how are you today?", { delay: 70 });
  const em = await peak("emote-typing", 30);
  await typeP; await page.waitForTimeout(1500);
  const settled = await mouth();
  console.log(vp, "emote typing peakOpen", em.toFixed(2), "settled", JSON.stringify(settled), "errors", JSON.stringify(errs));
  // resources links in the guide (opened by the info button)
  await page.evaluate(() => { window.broski.setAssist(null); window.broski.setFeeling("calm"); window.broski.setStyle("orb"); });
  await tap("#em-close"); await page.waitForTimeout(700);
  await tap("#info"); await page.waitForTimeout(1400);
  await page.evaluate(() => { const li = [...document.querySelectorAll("#guide a")].find((a) => a.href.includes("2131019350727332240")); li.scrollIntoView({ block: "center" }); });
  await page.waitForTimeout(400);
  const links = await page.evaluate(() => [...document.querySelectorAll("#guide a")].filter((a) => /2131019350727332240|2130598307919499421|2130474733988925734|2130408379206033658/.test(a.href)).map((a) => { const r = a.getBoundingClientRect(); return { text: a.textContent.trim(), target: a.target, h: Math.round(r.height), visible: r.width > 0 && r.top >= 0 && r.bottom <= innerHeight }; }));
  const gl = await page.evaluate(() => { const r = document.getElementById("guide").getBoundingClientRect(); return { top: Math.round(r.top), open: document.getElementById("guide").open }; });
  await page.screenshot({ path: SH + "resources-" + vp + ".png" });
  console.log(vp, "resources", JSON.stringify({ gl, links }));
  await ctx.close();
}
await browser.close();
