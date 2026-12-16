import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4174/";
const vp = process.argv[3] ?? "desktop";
const mobile = vp === "iphone";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await browser.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errs = []; page.on("pageerror", (e) => errs.push(e.message));
await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
await page.click("#emotebtn"); await page.waitForTimeout(400);
if (mobile) await page.tap("#em-input"); else await page.click("#em-input");
const text = "I think I'm happy but mad";
const live = [];
for (const ch of text) {
  await page.keyboard.type(ch); await page.waitForTimeout(120);
  const l = await page.evaluate(() => document.getElementById("em-mood").textContent.trim());
  if (l && live[live.length - 1] !== l) live.push(l);
}
await page.waitForTimeout(400);
const tl = await page.evaluate(() => window.broskiEmote.timeline().map((e) => e.mood));
const tlSeq = []; for (const m of tl) if (m !== "neutral" && m !== "none" && tlSeq[tlSeq.length - 1] !== m) tlSeq.push(m);
console.log(vp, "liveMoodLabel:", live.join(" > "));
console.log(vp, "timelineAxes:", tlSeq.join(" > "));
await page.screenshot({ path: "/workspace/broski-3d-site-shots/v11-moods-sequence" + (mobile ? "-iphone" : "") + ".png" });
console.log("errors", JSON.stringify(errs));
await browser.close();
