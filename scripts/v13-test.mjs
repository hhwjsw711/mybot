
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4174/";
const vp = process.argv[3] ?? "desktop";
const mobile = vp === "iphone";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await browser.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errs = []; page.on("pageerror", (e) => errs.push(e.message));
await page.goto(base + "?style=clay", { waitUntil: "networkidle" }); await page.waitForTimeout(1200);
const box = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e || e.hidden || getComputedStyle(e).display === "none" || getComputedStyle(e).visibility === "hidden") return null; const r = e.getBoundingClientRect(); if (r.width === 0) return null; return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }; }, sel);
const hit = (a, b) => a && b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
const railState = () => page.evaluate(() => ({ collapsed: document.getElementById("railwrap").classList.contains("collapsed"), expanded: document.getElementById("railtab").getAttribute("aria-expanded"), saved: localStorage.getItem("broski-rail"), label: document.getElementById("railtab").getAttribute("aria-label") }));
async function overlaps(tag) {
  const els = {}; for (const s of ["#styles", "#railtab", "#topbtns", "#joywrap", "#actions", "#tray", "#actrow", "#wheelstrip"]) els[s] = await box(s);
  const pairs = [["#styles", "#joywrap"], ["#styles", "#topbtns"], ["#styles", "#actions"], ["#styles", "#tray"], ["#railtab", "#joywrap"], ["#railtab", "#topbtns"], ["#railtab", "#tray"], ["#tray", "#actions"], ["#tray", "#joywrap"], ["#tray", "#topbtns"]];
  const out = {};
  for (const [a, b] of pairs) out[a + "/" + b] = !els[a] || !els[b] ? "-" : hit(els[a], els[b]) ? "OVERLAP" : "ok";
  console.log(vp, tag, JSON.stringify(els), JSON.stringify(out));
}
const shot = (n) => page.screenshot({ path: "/workspace/broski-3d-site-shots/" + n + ".png" });
const swipe = async (sel, dx) => { const b = await box(sel); const x = Math.max(2, Math.min(b.r - 4, (b.l + b.r) / 2)), y = (b.t + b.b) / 2; await page.mouse.move(x, y); await page.mouse.down(); for (let i = 1; i <= 6; i++) await page.mouse.move(x + (dx * i) / 6, y); await page.mouse.up(); await page.waitForTimeout(400); };
// rail
await overlaps("initial");
await page.click("#railtab"); await page.waitForTimeout(400);
console.log(vp, "tab click hide", JSON.stringify(await railState()), "rail", JSON.stringify(await box("#styles")), "tab", JSON.stringify(await box("#railtab")));
await shot("v13-rail-hidden-" + vp);
await page.reload({ waitUntil: "networkidle" }); await page.waitForTimeout(900);
console.log(vp, "after reload", JSON.stringify(await railState()));
if (mobile) { await page.tap("#railtab"); } else { await page.click("#railtab"); } await page.waitForTimeout(400);
console.log(vp, "tab click show", JSON.stringify(await railState()), "rail", JSON.stringify(await box("#styles")));
await swipe("#styles", -80);
console.log(vp, "swipe left on rail", JSON.stringify(await railState()), "activeStyle", await page.evaluate(() => document.querySelector("#styles button.on")?.textContent.trim()));
await swipe("#railtab", 80);
console.log(vp, "swipe right on tab", JSON.stringify(await railState()));
// tray
const tap = (s) => (mobile ? page.tap(s) : page.click(s));
await tap("#wheelbtn"); await page.waitForTimeout(700);
console.log(vp, "tray", await page.evaluate(() => JSON.stringify({ trayHidden: document.getElementById("tray").hidden, ringPills: [...document.querySelectorAll("#wheel .wi")].length, wheelHidden: document.getElementById("wheel").hidden, acts: document.querySelectorAll("#actrow .wi").length, toks: document.querySelectorAll("#wheelstrip .wi").length, railOpacity: getComputedStyle(document.getElementById("styles")).opacity })));
await overlaps("tray-open");
// face visibility: head bounds from canvas? use approximate head region: center column
await shot("v13-tray-" + vp);
// swipe rows
const hswipe = async (sel) => { const b = await box(sel); const y = (b.t + b.b) / 2; const x = b.r - 20; await page.mouse.move(x, y); await page.mouse.down(); for (let i = 1; i <= 8; i++) await page.mouse.move(x - (160 * i) / 8, y); await page.mouse.up(); await page.waitForTimeout(500); return page.evaluate((s) => Math.round(document.querySelector(s).scrollLeft), sel); };
console.log(vp, "actrow scrollLeft after swipe", await hswipe("#actrow"));
console.log(vp, "feelings scrollLeft after swipe", await hswipe("#wheelstrip"));
await page.evaluate(() => { document.getElementById("actrow").scrollLeft = 0; document.getElementById("wheelstrip").scrollLeft = 0; });
// tap action and feeling
const before = await page.evaluate(() => scene => 0);
await page.evaluate(() => document.querySelector('#actrow .wi[data-gesture]').click());
console.log(vp, "action tapped", await page.evaluate(() => document.querySelector('#actrow .wi').dataset.gesture), "trayHidden", await page.evaluate(() => document.getElementById("tray").hidden));
await tap("#wheelbtn"); await page.waitForTimeout(600);
await page.evaluate(() => document.querySelector('#wheelstrip .wi[data-feeling="angry"]').click()); await page.waitForTimeout(500);
console.log(vp, "feeling angry", await page.evaluate(() => JSON.stringify({ feeling: window.broski.feeling, face: window.broski.faceState().id, sel: document.querySelector("#wheelstrip .wi.sel")?.dataset.feeling, style: document.querySelector("#styles button.on")?.textContent.trim() })));
await shot("v13-tray-angry-" + vp);
// typing view hides tray (mobile)
if (mobile) {
  await tap("#emotebtn"); await page.waitForTimeout(800);
  console.log(vp, "composer", await page.evaluate(() => JSON.stringify({ cls: document.body.className, tray: getComputedStyle(document.getElementById("tray")).display, rail: getComputedStyle(document.getElementById("railwrap")).display })));
}
console.log(vp, "errors", JSON.stringify(errs));
await browser.close();
