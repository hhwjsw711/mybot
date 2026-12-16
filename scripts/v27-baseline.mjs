// v27 baseline: measures the ear conversation loop timings. usage: node scripts/v27-baseline.mjs [base] [label] [finalMode]
import { chromium, devices } from "playwright-core"; import fs from "fs";
import { initScript, analyseTurn } from "./_convo.mjs";
const base = process.argv[2] ?? "http://localhost:4205/"; const label = process.argv[3] ?? "run"; const finalMode = process.argv[4] ?? "final";
const MP3 = fs.readFileSync("/workspace/broski-3d-site-test/v27-jessica.mp3");
const out = {};
for (const vp of ["desktop", "iphone"]) {
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
  const ctx = await b.newContext(vp === "iphone" ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(initScript);
  await ctx.addInitScript((m) => { window.__srMode = m; }, finalMode);
  const page = await ctx.newPage();
  await page.route("**/api/tts", async (r) => { await new Promise((z) => setTimeout(z, +(process.env.TTS_DELAY ?? 450))); r.fulfill({ status: 200, contentType: "audio/mpeg", body: MP3 }); });
  await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
  await page.evaluate(() => { window.__sr.finalMode = window.__srMode; });
  if (vp === "iphone") await page.tap("#earbtn"); else await page.click("#earbtn");
  await page.waitForTimeout(700);
  const turns = [];
  for (const said of ["hello there", "how are you doing"]) {
    const t0 = await page.evaluate(() => performance.now());
    const okSay = await page.evaluate((s) => window.__say(s), said);
    await page.waitForTimeout(6500);
    const [log, frames] = await page.evaluate(() => [window.__log, window.__frames]);
    turns.push({ said, okSay, ...analyseTurn(log, frames, t0) });
  }
  out[vp] = turns;
  await b.close();
}
console.log(label, JSON.stringify(out, null, 1));
