import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4174/";
const out = "/workspace/broski-3d-site-shots/";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await browser.newContext({ ...devices["iPhone 13"], defaultBrowserType: undefined });
const page = await ctx.newPage();
const errs = []; page.on("pageerror", (e) => errs.push(e.message));
await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
const st = () => page.evaluate(() => {
  const vis = (id) => { const e = document.getElementById(id); const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.right <= innerWidth + 1 && r.left >= -1; };
  const inl = (id) => document.getElementById(id).getAttribute("style") || "";
  const info = document.getElementById("info").getBoundingClientRect();
  const reset = document.getElementById("resetbtn").getBoundingClientRect();
  return { typing: document.body.classList.contains("typing"), lock: document.documentElement.classList.contains("typing-lock"), scrollY: Math.round(scrollY), scrollX: Math.round(scrollX),
    stageStyle: inl("stage"), hudStyle: inl("hud"), bodyTop: document.body.style.top, composerOpen: !document.getElementById("emote").hidden,
    joy: vis("joywrap"), diamond: vis("actions"), topbar: vis("topbar"), infoRight: Math.round(info.right), resetBtn: [Math.round(reset.width), Math.round(reset.height), Math.round(reset.left)],
    cam: window.broski.cameraState(), head: (() => { const h = window.broski.headBox(); return [Math.round(h.x), Math.round(h.y)]; })() };
});
const log = (k) => st().then((v) => console.log(k, JSON.stringify(v)));
await log("load");
// typing flow
await page.tap("#emotebtn"); await page.waitForTimeout(400);
await page.tap("#em-input");
await page.setViewportSize({ width: 390, height: 400 });
await page.keyboard.type("I think I'm happy but mad", { delay: 30 });
await page.waitForTimeout(800);
await log("typingKeyboard");
await page.evaluate(() => document.getElementById("em-input").blur());
await page.setViewportSize({ width: 390, height: 664 });
await page.waitForTimeout(1000);
await log("afterBlurRestore");
// close composer via X (take exists -> composer closes)
await page.tap("#em-close"); await page.waitForTimeout(600);
await log("composerClosed");
// weird camera
const c = await page.locator("canvas#view").boundingBox();
await page.mouse.move(c.x + c.width / 2, c.y + 250); await page.mouse.down();
await page.mouse.move(c.x + c.width / 2 + 160, c.y + 250 - 120, { steps: 12 }); await page.mouse.up();
await page.waitForTimeout(900);
await log("orbitWeird");
await page.screenshot({ path: out + "v11-reset-before-iphone.png" });
await page.tap("#resetbtn"); await page.waitForTimeout(1200);
await log("afterReset");
await page.screenshot({ path: out + "v11-reset-after-iphone.png" });
console.log("errors", JSON.stringify(errs));
await browser.close();
