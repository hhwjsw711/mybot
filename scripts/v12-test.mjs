import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4174/";
const vp = process.argv[3] ?? "desktop";
const mobile = vp === "iphone";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await browser.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errs = []; page.on("pageerror", (e) => errs.push(e.message));
await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
const st = () => page.evaluate(() => {
  const f = window.broski.faceState();
  return { style: document.querySelector("#styles button.on")?.dataset.style, feeling: window.broski.feeling, face: f.id, brow: +f.brow.toFixed(2), lidTop: +f.lidTop.toFixed(2),
    stripHidden: document.getElementById("wheelstrip").hidden, tokens: document.querySelectorAll("#wheelstrip .wi").length,
    selected: [...document.querySelectorAll("#wheelstrip .wi.sel")].map((b) => b.dataset.feeling).join(",") };
});
const tap = (s) => (mobile ? page.tap(s) : page.click(s));
for (const style of ["glow", "ascii", "broski", "clay", "joystick", "feelings"]) {
  await page.evaluate((s) => document.querySelector('#styles button[data-style="' + s + '"]').click(), style); await page.waitForTimeout(400);
  if (await page.evaluate(() => document.getElementById("wheel").hidden)) { await tap("#wheelbtn"); await page.waitForTimeout(500); }
  console.log(vp, style, "wheelOpen", JSON.stringify(await st()));
  await tap('#wheelstrip .wi[data-feeling="angry"]'); await page.waitForTimeout(700);
  console.log(vp, style, "tokenAngry", JSON.stringify(await st()));
  if (style === "glow") await page.screenshot({ path: "/workspace/broski-3d-site-shots/v12-bar-blueglow-" + vp + ".png" });
  if (style === "ascii") await page.screenshot({ path: "/workspace/broski-3d-site-shots/v12-bar-ascii-" + vp + ".png" });
  await tap('#wheelstrip .wi[data-feeling="calm"]'); await page.waitForTimeout(700);
  console.log(vp, style, "tokenCalm", JSON.stringify(await st()));
}
// diamond angry keeps style
await page.evaluate(() => document.querySelector('#styles button[data-style="glow"]').click()); await page.waitForTimeout(300);
await tap('#actions .act[data-gesture="angry"]'); await page.waitForTimeout(800);
console.log(vp, "diamondAngryInGlow", JSON.stringify(await st()));
if (!mobile) { await page.evaluate(() => document.querySelector('#styles button[data-style="ascii"]').click()); await page.keyboard.press("3"); await page.waitForTimeout(800); console.log(vp, "key3InAscii", JSON.stringify(await st())); }
console.log("errors", JSON.stringify(errs));
await browser.close();
