import { chromium, devices } from "playwright-core"; import { initScript } from "./_convo.mjs";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const ctx = await b.newContext({ ...devices["iPhone 13"], defaultBrowserType: undefined }); await ctx.addInitScript(initScript);
const page = await ctx.newPage(); let calls = 0; const st = [];
page.on("request", (r) => { if (r.url().endsWith("/api/tts")) calls++; }); page.on("response", (r) => { if (r.url().endsWith("/api/tts")) st.push(r.status() + " " + r.headers()["content-type"]); });
await page.goto("https://secret-bass-765.convex.site/", { waitUntil: "networkidle" }); await page.waitForTimeout(800);
await page.tap("#gear"); await page.waitForTimeout(300); await page.tap("#voicetest");
let peak = 0, started = false; const t = Date.now();
while (Date.now() - t < 9000) { const s = await page.evaluate(() => ({ a: window.__audio.on, o: window.broski.mouthState().open, v: window.broskiLive.voice.state() })); if (s.a) { if (!started) { started = true; await page.waitForTimeout(400); await page.screenshot({ path: "/workspace/broski-3d-site-shots/v27-live-real-voice-iphone.png" }); } peak = Math.max(peak, s.o); } else if (started) break; await page.waitForTimeout(40); }
const v = await page.evaluate(() => window.broskiLive.voice.state());
console.log(JSON.stringify({ calls, st, started, peak: +peak.toFixed(2), last: v.last, timings: v.timings }));
await b.close();