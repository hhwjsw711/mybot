import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4174/";
const vp = process.argv[3] ?? "iphone";
const mobile = vp === "iphone";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await browser.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errs = []; page.on("pageerror", (e) => errs.push(e.message));
await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
const st = () => page.evaluate(() => {
  const vv = window.visualViewport; const h = window.broski.headBox();
  const box = document.getElementById("emote").getBoundingClientRect();
  const top = vv ? vv.offsetTop : 0;
  const fields = [...document.querySelectorAll("input, select, textarea")].filter((e) => e.tabIndex >= 0).map((e) => e.id || e.tagName);
  return { scrollY: Math.round(window.scrollY), typing: document.body.classList.contains("typing"), vvH: Math.round(vv.height), innerH: window.innerHeight,
    head: { top: Math.round(h.y - h.ry), bottom: Math.round(h.y + h.ry), cx: Math.round(h.x) },
    composer: { top: Math.round(box.top), bottom: Math.round(box.bottom) },
    faceAboveComposer: h.y + h.ry < box.top, headVisibleTop: h.y - h.ry >= top - 2,
    cam: window.broski.cameraState(), tabbableFields: fields,
    topbarHidden: getComputedStyle(document.getElementById("topbar")).display === "none" };
});
await page.click("#emotebtn"); await page.waitForTimeout(500);
console.log("emoteOpen", JSON.stringify(await st()));
if (mobile) await page.tap("#em-input"); else await page.click("#em-input");
await page.keyboard.type("I am so angry right now!", { delay: 40 });
if (mobile) { await page.setViewportSize({ width: 390, height: 400 }); }
await page.waitForTimeout(1200);
console.log("typingKeyboard", JSON.stringify(await st()));
await page.screenshot({ path: "/workspace/broski-3d-site-shots/v10-typing-" + vp + ".png" });
await page.evaluate(() => document.getElementById("em-input").blur());
if (mobile) await page.setViewportSize({ width: 390, height: 664 });
await page.waitForTimeout(800);
console.log("blurred", JSON.stringify(await st()));
console.log("errors", JSON.stringify(errs));
await browser.close();
