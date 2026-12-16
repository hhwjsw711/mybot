// 1.25.6: the live page, real /api/chat, typed turns through the text box (no mic in headless Chrome). usage: node scripts/v52-live-ui.mjs [base]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "https://secret-bass-765.convex.site/";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const ctx = await b.newContext({ ...devices["iPhone 13"], defaultBrowserType: undefined });
const page = await ctx.newPage(); const errs = [];
page.on("pageerror", (e) => errs.push(e.message));
let n = 0; page.on("response", (r) => { if (r.url().endsWith("/api/chat")) n++; });
await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
await page.tap("#earbtn"); await page.waitForTimeout(600);
for (const [i, t] of ["hi, my name is Wayne", "what is my name?", "tell me a quick joke"].entries()) {
  await page.fill("#sayin", t); await page.evaluate(() => document.getElementById("saybox").requestSubmit());
  const t0 = Date.now();
  await page.waitForFunction((k) => ["tap", "listening"].includes(window.broskiLive.phase()) && window.broskiLive.lastReply(), null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1500);
  console.log("turn " + (i + 1) + " you: " + t + "\n  broski (" + await page.evaluate(() => window.broskiLive.source()) + "): " + await page.evaluate(() => window.broskiLive.lastReply()) + "   [" + (Date.now() - t0) + " ms to finish speaking]");
  if (i === 1) await page.screenshot({ path: "/workspace/broski-3d-site-shots/v52-live-iphone.png" });
}
console.log("api/chat responses seen: " + n + ", page errors: " + errs.length + " " + errs.slice(0, 2).join(" | "));
await b.close();
