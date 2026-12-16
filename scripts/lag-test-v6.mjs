// Measures caption-to-face lag in playback and clip recording. Usage: node scripts/lag-test-v6.mjs <baseUrl> <desktop|iphone>
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4174/";
const vp = process.argv[3] ?? "desktop";
const mobile = vp === "iphone";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await browser.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined, acceptDownloads: true } : { viewport: { width: 1280, height: 800 }, acceptDownloads: true });
const page = await ctx.newPage();
await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(900);
await page.click("#emotebtn"); await page.click("#em-input");
const segs = ["Hello there!", " I am so happy.", " But now I am furious!", " Why is this happening?", " Wow, I am so shocked!", " I am so sad and lonely."];
for (const s of segs) { await page.keyboard.type(s, { delay: 25 }); await page.waitForTimeout(700); }
const tl = await page.evaluate(() => window.broskiEmote.timeline().map((e) => ({ t: Math.round(e.t), text: e.text, mood: e.mood })));
// neutral gaps in timeline
const gaps = tl.filter((e) => e.mood === "neutral" || e.mood === "none").length;
console.log("timeline", JSON.stringify({ entries: tl.length, neutralEntries: gaps, moods: [...new Set(tl.map((e) => e.mood))] }));
await page.evaluate(() => {
  window.__log = [];
  const tick = () => { window.__log.push([performance.now(), document.getElementById("em-caption").textContent, window.broski.faceState().id]); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});
const dlP = page.waitForEvent("download", { timeout: 30000 }).catch(() => null);
await page.click("#em-save");
await page.waitForTimeout(9000);
const lg = await page.evaluate(() => window.__log);
// triggers: caption first shows a keyword -> face becomes expected axis
const trig = { joy: /hello/i, anger: /furious/i, curious: /why/i, surprise: /wow/i, sad: /sad/i };
const res = [];
for (const ax of Object.keys(trig)) {
  let fi = -1;
  for (let i = 1; i < lg.length; i++) if (lg[i][2] === ax && lg[i - 1][2] !== ax) { fi = i; break; }
  let ci = -1;
  for (let i = 0; i < lg.length; i++) if (lg[i][1] && trig[ax].test(lg[i][1])) { ci = i; break; }
  res.push({ axis: ax, lagMs: fi >= 0 && ci >= 0 ? Math.round(lg[fi][0] - lg[ci][0]) : null, captionAtFace: fi >= 0 ? lg[fi][1] : null });
}
const seq = []; for (const e of tl) if (!seq.length || seq[seq.length - 1].mood !== e.mood) seq.push({ mood: e.mood, text: e.text });
console.log("timelineMoodChanges", JSON.stringify(seq));
console.log("lag", vp, JSON.stringify(res));
const dl = await dlP; if (dl) await dl.saveAs("/tmp/v6-clip-" + vp + ".mp4");
await browser.close();
