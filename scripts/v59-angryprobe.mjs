// probe: Emotes Angry button on iPhone emulation, what the click hits and what the weights do
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4520/"; const dev = process.argv[3] ?? "iphone";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await b.newContext(dev === "iphone" ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 960, height: 640 } });
const page = await ctx.newPage(); const errs = []; page.on("pageerror", (e) => errs.push(e.message));
await page.goto(base + "?style=person", { waitUntil: "networkidle" }); await page.waitForFunction(() => window.__personReal && (window.__personReal.ready || window.__personReal.error), null, { timeout: 40000 }).catch(() => {}); await page.waitForTimeout(800);
const adv = async (sec) => { await page.evaluate((s) => window.broski.debugAdvance(s), sec); await page.waitForTimeout(450); };
const reset = async () => { await page.evaluate(() => { const s = window.broski; s.clips = []; s.angryHoldUntil = -1; s.setFeelingMix(null); s.setFeeling("calm"); s.setFace(null); s.setAssist(null); s.setTracking(null); s.setVoiceLevel(null); s.holdLook(null); s.setEyesClosed(false); if (s.isAsleep()) s.perform("sleep"); s.clips = []; s.blinkHold = true; s.debugStill = true; }); await adv(4); };
await page.evaluate(() => window.broski.focus("face")); await page.waitForTimeout(2500);
await page.evaluate(() => { window.broski.debugFreeze = true; window.broski.debugStill = true; });
await reset();
const w = () => page.evaluate(() => ({ ang: window.__realAngry && window.__realAngry.map((v) => +v.toPrecision(3)), ex: window.__realExpr && window.__realExpr.map((v) => +v.toFixed(2)), style: window.broski.styleId, feeling: window.broski.feeling, face: window.broski.faceId }));
const paths = [
  ["chip", () => { const t = document.querySelector('[data-feeling="angry"]'); if (t) t.click(); else window.broski.setFeeling("angry"); }],
  ["emotes", () => { const t = document.querySelector('#actions button[data-gesture="angry"], [data-gesture="angry"]'); if (t) t.click(); else window.broski.perform("angry"); }],
  ["perform", () => window.broski.perform("angry")],
];
for (const [label, fn] of paths) {
  await reset(); await page.evaluate(() => { window.broski.debugFreeze = true; window.broski.debugStill = true; });
  await page.evaluate(fn); if (label !== "chip") await page.evaluate(() => window.broski.holdAngry(60));
  const trace = [];
  for (let k = 0; k < 8; k++) { await page.evaluate(() => window.broski.debugAdvance(0.4)); await page.waitForTimeout(150); trace.push(JSON.stringify((await w()).ang)); }
  console.log(label, trace.join(" "), JSON.stringify(await w()));
}
console.log("errors", errs.join(" | "));
await b.close();
