import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4174/";
const vp = process.argv[3] ?? "desktop";
const mobile = vp === "iphone";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await browser.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errs = []; page.on("pageerror", (e) => errs.push(e.message));
await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(1000);
const box = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e || e.hidden || getComputedStyle(e).display === "none") return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }; }, sel);
const hit = (a, b) => a && b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
const others = ["#topbtns", "#joywrap", "#actions", "#wheelstrip", "#emote", "#wheel"];
async function overlaps(tag) {
  const rail = await box("#styles"); const out = {};
  for (const o of others) { const b = await box(o); out[o] = b ? (hit(rail, b) ? "OVERLAP" : "ok") : "hidden"; }
  console.log(vp, tag, "rail", JSON.stringify(rail), JSON.stringify(out));
}
const active = () => page.evaluate(() => ({ on: document.querySelector("#styles button.on")?.textContent.trim(), checked: document.querySelector('#styles button[aria-checked="true"]')?.textContent.trim(), saved: localStorage.getItem("broski-style"), scrollTop: Math.round(document.getElementById("styles").scrollTop), fades: document.getElementById("styles").className, role: document.getElementById("styles").getAttribute("role") }));
const tap = (s) => (mobile ? page.tap(s) : page.click(s));
console.log(vp, "default", JSON.stringify(await active()));
await overlaps("default");
await tap('#styles button[data-style="glow"]'); await page.waitForTimeout(500);
console.log(vp, "tap glow", JSON.stringify(await active()));
await tap('#styles button[data-style="ascii"]'); await page.waitForTimeout(500);
console.log(vp, "tap ascii", JSON.stringify(await active()));
// scroll the rail
const railBox = await box("#styles");
await page.mouse.move(railBox.l + 20, (railBox.t + railBox.b) / 2);
await page.mouse.wheel(0, 300); await page.waitForTimeout(400);
console.log(vp, "wheel scroll", JSON.stringify(await active()));
// keyboard
await page.focus('#styles button[data-style="ascii"]');
await page.keyboard.press("ArrowDown"); await page.waitForTimeout(400);
console.log(vp, "arrowdown", JSON.stringify(await active()));
await page.screenshot({ path: "/workspace/broski-3d-site-shots/v12-rail-" + vp + "-scrolled.png" });
// feelings bar open
await tap("#wheelbtn"); await page.waitForTimeout(600);
await overlaps("feelings-bar-open");
await tap("#wheelbtn"); await page.waitForTimeout(400);
// composer
await tap("#emotebtn"); await page.waitForTimeout(800);
await overlaps("composer-open");
if (mobile) console.log(vp, "typing class", await page.evaluate(() => document.body.className));
await page.screenshot({ path: "/workspace/broski-3d-site-shots/v12-rail-" + vp + "-composer.png" });
// url and saved style
await page.goto(base + "?style=clay", { waitUntil: "networkidle" }); await page.waitForTimeout(800);
console.log(vp, "?style=clay", JSON.stringify(await active()));
await page.evaluate(() => localStorage.setItem("broski-style", "joystick"));
await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
console.log(vp, "saved joystick", JSON.stringify(await active()));
await page.evaluate(() => localStorage.removeItem("broski-style"));
await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
console.log(vp, "no saved", JSON.stringify(await active()));
await page.waitForTimeout(400);
await page.screenshot({ path: "/workspace/broski-3d-site-shots/v12-rail-" + vp + ".png" });
console.log(vp, "errors", JSON.stringify(errs));
await browser.close();
