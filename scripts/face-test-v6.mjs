// Emote with me 1.5.1: face-per-mood + no-emoji verification. Usage: node scripts/face-test.mjs <baseUrl> <desktop|iphone> [prefix]
import { chromium, devices } from "playwright-core";
import { execSync } from "node:child_process";
const base = process.argv[2] ?? "http://localhost:4174/";
const vp = process.argv[3] ?? "desktop";
const pre = process.argv[4] ?? "v6-face";
const out = "/workspace/broski-3d-site-shots/";
const mobile = vp === "iphone";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctxOpts = mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined, acceptDownloads: true } : { viewport: { width: 1280, height: 800 }, acceptDownloads: true };
const ctx = await browser.newContext(ctxOpts);
const page = await ctx.newPage();
const errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(900);
const tap = async (sel) => (mobile ? page.tap(sel) : page.click(sel));
const log = (k, v) => console.log(k, JSON.stringify(v));
const LINES = { happy: "I am so happy, this is amazing!", angry: "I am furious, this is terrible!", sad: "I am so sad and lonely.", question: "Why is this happening?", surprised: "Wow, I am so shocked!", thinking: "Hmm, let me think about this." };
async function emojiScan() {
  return page.evaluate(() => {
    const re = /\p{Extended_Pictographic}/u;
    const hits = [];
    const walk = (el) => {
      if (el.id === "emote" || el.id === "em-caption" || el.id === "emotebtn" || el.closest?.("#emote")) {
        const t = el.childNodes.length ? Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent).join("") : "";
        if (re.test(t)) hits.push(el.id || el.className);
        for (const a of el.attributes ?? []) if (re.test(a.value)) hits.push("attr:" + a.name);
      }
      for (const c of el.children) walk(c);
    };
    walk(document.getElementById("emote"));
    const cap = document.getElementById("em-caption"); if (re.test(cap.textContent)) hits.push("caption");
    const chip = document.getElementById("emotebtn"); if (re.test(chip.textContent)) hits.push("chip");
    return hits;
  });
}
await tap("#emotebtn"); await page.waitForTimeout(500);
const tiles = [];
for (const style of (process.argv[5] ? process.argv[5].split(",") : ["broski", "ascii", "joystick", "glow"])) {
  await page.evaluate((s) => document.querySelector('#styles button[data-style="' + s + '"]').click(), style);
  await page.waitForTimeout(600);
  for (const [mood, line] of Object.entries(LINES)) {
    if (await page.locator("#em-restart").isVisible()) { await tap("#em-restart"); await page.waitForTimeout(150); if (await page.locator("#em-yes").isVisible()) { await tap("#em-yes"); await page.waitForTimeout(150); } }
    await page.click("#em-input"); await page.keyboard.type(line, { delay: 18 }); await page.waitForTimeout(1100);
    const st = await page.evaluate(() => ({ e: window.broskiEmote.state(), f: window.broski.faceState() }));
    const hits = await emojiScan();
    const file = out + pre + "-" + style + "-" + mood + "-" + vp + ".png";
    await page.screenshot({ path: file });
    tiles.push({ style, mood, file });
    log("mood", { style, mood, axis: st.e.axis, face: st.f.id, w: +st.f.w.toFixed(2), smile: +st.f.smile.toFixed(2), brow: +st.f.brow.toFixed(2), lidTop: +st.f.lidTop.toFixed(2), pitchDeg: +(st.f.pitch * 57.3).toFixed(1), rollDeg: +(st.f.roll * 57.3).toFixed(1), emojiDom: hits });
  }
}
// typed emoji must not reach the caption
await page.evaluate(() => document.querySelector('#styles button[data-style="broski"]').click());
if (await page.locator("#em-restart").isVisible()) { await tap("#em-restart"); await page.waitForTimeout(150); if (await page.locator("#em-yes").isVisible()) { await tap("#em-yes"); await page.waitForTimeout(150); } }
await page.click("#em-input"); await page.keyboard.insertText("I am so happy \u{1F604}\u{1F389} yay!");
await page.waitForTimeout(900);
await tap("#em-play");
let capSeen = [];
for (let i = 0; i < 60; i++) { const c = await page.evaluate(() => document.getElementById("em-caption").textContent); if (c && capSeen[capSeen.length-1] !== c) capSeen.push(c); const pl = await page.evaluate(() => window.broskiEmote.state().playing); if (!pl && i > 5) break; await page.waitForTimeout(100); }
const re = /\p{Extended_Pictographic}/u;
log("captionEmoji", { captions: capSeen, anyEmoji: capSeen.some((c) => re.test(c)), input: await page.inputValue("#em-input") });
log("errors", errs);
await browser.close();
