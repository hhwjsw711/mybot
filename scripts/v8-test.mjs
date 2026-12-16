// 1.7.0: diamond Angry -> Feelings view with Angry token; pressed / toggled-on button look.
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4174/";
const vp = process.argv[3] ?? "desktop";
const mobile = vp === "iphone";
const out = "/workspace/broski-3d-site-shots/";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await browser.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errs = []; page.on("pageerror", (e) => errs.push(e.message));
await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
const log = (k, v) => console.log(k, JSON.stringify(v));
const state = () => page.evaluate(() => {
  const chip = document.querySelector("#styles button.on");
  const sel = [...document.querySelectorAll("#wheelstrip .wi.sel")].map((b) => b.dataset.feeling);
  const s = document.getElementById("wheelstrip"); const tok = s.querySelector(".wi.sel");
  let inView = null;
  if (tok) { const a = tok.getBoundingClientRect(), b = s.getBoundingClientRect(); inView = a.left >= b.left - 1 && a.right <= b.right + 1; }
  return { chip: chip ? chip.dataset.style : null, stripHidden: s.hidden, wheelOpen: !document.getElementById("wheel").hidden, selected: sel, tokenInView: inView, face: window.broski.faceState().id, feeling: window.broski.feeling, angryBtnSel: document.querySelector('#actions .act[data-gesture="angry"]').classList.contains("sel") };
});
log("start", await state());
if (mobile) await page.tap('#actions .act[data-gesture="angry"]'); else await page.click('#actions .act[data-gesture="angry"]');
await page.waitForTimeout(900);
log("afterAngryTap", await state());
await page.screenshot({ path: out + "v8-angry-feelings-" + vp + ".png" });
await page.waitForTimeout(3200);
log("angryFaceAfter3.2s", (await state()).face);
// back to broski, then key 3 on desktop
await page.evaluate(() => document.querySelector('#styles button[data-style="broski"]').click()); await page.waitForTimeout(400);
if (!mobile) { await page.keyboard.press("3"); await page.waitForTimeout(900); log("afterKey3", await state()); }
// pressed state: hold pointer on a style chip and a diamond button
const hold = async (sel, name) => {
  const b = await page.locator(sel).boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(250);
  const st = await page.evaluate((s) => { const e = document.querySelector(s); const g = e.classList.contains("feel") ? e.querySelector(".glyph") : e; const cs = getComputedStyle(g); return { transform: cs.transform, shadow: cs.boxShadow.slice(0, 90) }; }, sel);
  await page.screenshot({ path: out + "v8-pressed-" + name + "-" + vp + ".png" });
  await page.mouse.move(2, 2); await page.mouse.up(); await page.waitForTimeout(300);
  return st;
};
log("pressedChip", await hold('#styles button[data-style="glow"]', "chip"));
log("pressedDiamond", await hold('#actions .act[data-pos="left"]', "diamond"));
log("pressedToken", await hold('#wheelstrip .wi[data-feeling="delighted"]', "token"));
await page.screenshot({ path: out + "v8-selected-" + vp + ".png" });
// composer buttons pressed
await page.click("#emotebtn"); await page.waitForTimeout(400);
await page.click("#em-input"); await page.keyboard.type("hello there"); await page.waitForTimeout(300);
log("pressedComposerDone", await hold("#em-done", "composer"));
log("errors", errs);
await browser.close();
