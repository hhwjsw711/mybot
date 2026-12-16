// 1.6.0 composer step flow. Usage: node scripts/v7-flow.mjs <baseUrl> <desktop|iphone> [prefix]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4174/";
const vp = process.argv[3] ?? "desktop";
const pre = process.argv[4] ?? "v7";
const out = "/workspace/broski-3d-site-shots/";
const mobile = vp === "iphone";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await browser.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined, acceptDownloads: true } : { viewport: { width: 1280, height: 800 }, acceptDownloads: true });
await ctx.addInitScript(() => { window.__opened = []; window.open = (u) => { window.__opened.push(String(u).slice(0, 40)); return null; }; });
const page = await ctx.newPage();
const errs = []; page.on("pageerror", (e) => errs.push(e.message));
await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
const tap = (sel) => (mobile ? page.tap(sel) : page.click(sel));
const log = (k, v) => console.log(k, JSON.stringify(v));
await tap("#emotebtn"); await page.waitForTimeout(500);
const st = () => page.evaluate(() => {
  const box = document.getElementById("emote").getBoundingClientRect();
  const g = (id) => { const e = document.getElementById(id); if (e.hidden) return "-"; return (e.classList.contains("primary") ? "PRIMARY " : "") + (e.disabled ? "disabled " : "") + e.textContent.trim().replace(/s+/g, " "); };
  const ad = (id) => document.getElementById(id).getAttribute("aria-disabled");
  const vis = [...document.querySelectorAll("#emote button")].filter((b) => !b.hidden && b.getBoundingClientRect().height > 0);
  return {
    step: [...document.querySelectorAll(".em-steps li")].findIndex((l) => l.classList.contains("cur")) + 1,
    rec: document.getElementById("em-rec").hidden ? "" : document.getElementById("em-rec").textContent.replace(/s+/g, " ").trim(),
    mood: document.getElementById("em-mood").textContent.trim(), count: document.getElementById("em-count").textContent,
    done: g("em-done"), play: g("em-play"), save: g("em-save"), share: g("em-share"), restart: g("em-restart"),
    confirm: document.getElementById("em-confirm").hidden ? "" : document.getElementById("em-confirm").textContent.replace(/s+/g, " ").trim(),
    readOnly: document.getElementById("em-input").readOnly, text: document.getElementById("em-input").value,
    status: document.getElementById("em-status").textContent.replace(/\u00a0/g, "_"),
    ariaDis: "save=" + ad("em-save") + " share=" + ad("em-share"), hint: document.getElementById("em-hint").hidden ? "" : document.getElementById("em-hint").textContent,
    scrollY: Math.round(scrollY),
    primaries: vis.filter((b) => b.classList.contains("primary")).length,
    minTarget: Math.min(...vis.map((b) => Math.round(b.getBoundingClientRect().height))),
    actionRows: new Set([...document.querySelectorAll(".em-actions button")].filter((b) => !b.hidden).map((b) => Math.round(b.getBoundingClientRect().top))).size,
    boxTop: Math.round(box.top),
  };
});
const shot = (n) => page.screenshot({ path: out + pre + "-flow-" + n + "-" + vp + ".png" });
log("initial", await st()); await shot("initial");
await tap("#em-input");
await page.keyboard.type("I am so angry right now!", { delay: 50 });
await page.waitForTimeout(1400);
log("record", await st()); await shot("record");
const dlEarly = []; page.on("download", (d) => dlEarly.push(d.suggestedFilename()));
await page.dispatchEvent("#em-save", "click"); await page.dispatchEvent("#em-share", "click"); await page.waitForTimeout(800);
log("clickDisabledInRecord", { downloads: dlEarly.length, opened: await page.evaluate(() => window.__opened), recording: await page.evaluate(() => window.broskiEmote.state().recording), status: (await st()).status });
// Enter ends the take
await page.keyboard.press("Enter"); await page.waitForTimeout(300);
log("enterDone", await st());
await shot("preview");
await page.dispatchEvent("#em-share", "click"); await page.waitForTimeout(500);
log("clickShareDisabledInPreview", { opened: await page.evaluate(() => window.__opened), status: (await st()).status });
await tap("#em-play");
await page.waitForFunction(() => document.getElementById("em-status").textContent.startsWith("Preview done"), null, { timeout: 40000 });
log("previewed", await st()); await shot("previewed");
// Start over with unsaved take -> inline confirm, No keeps it
await tap("#em-restart"); await page.waitForTimeout(250);
log("restartAsk", await st()); await shot("confirm");
await tap("#em-no"); await page.waitForTimeout(200);
log("restartNo", { text: (await st()).text, confirm: (await st()).confirm });
const dl = page.waitForEvent("download", { timeout: 40000 }).catch(() => null);
await tap("#em-save"); await page.waitForTimeout(1200);
log("saving", await st()); await shot("saving");
await dl; await page.waitForTimeout(800);
log("saved", await st()); await shot("saved");
await tap("#em-share"); await page.waitForTimeout(300);
log("shareOpened", await page.evaluate(() => window.__opened));
// Start over after saved: no confirm, back to step 1
await tap("#em-restart"); await page.waitForTimeout(300);
log("restartAfterSaved", await st()); await shot("restarted");
// 250 char limit ends the take
await tap("#em-input");
await page.keyboard.insertText("wow ".repeat(70)); await page.waitForTimeout(400);
log("limit250", await st());
// confirm Yes discards
await tap("#em-restart"); await page.waitForTimeout(200);
await tap("#em-yes"); await page.waitForTimeout(300);
log("confirmYes", await st());
log("errors", errs);
await browser.close();
