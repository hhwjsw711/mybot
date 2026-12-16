import { chromium, devices } from "playwright-core";
const base = "http://localhost:4191/"; const SH = "/workspace/broski-3d-site-shots/v20-";
const ids = ["headroom","aurora","halftone","cyc","contour","synth","riso","warp","mercury","rain","chroma"];
const variants = {
  headroom: { pal: 2, cages: 1, scan: false }, aurora: { pal: 2, height: 1.4, stars: false }, halftone: { pal: 2, size: 1.4 },
  cyc: { tone: 1, bl: 1, blc: "#ff5a8a", glow: 1.5, window: false }, contour: { pal: 1, density: 1.5 }, synth: { pal: 1, grid: true, sun: true },
  riso: { pal: 1, scale: 1.3, grain: 0.9 }, warp: { pal: 2, stars: 1.5, trail: 1.8 }, mercury: { metal: 1, blobs: 8, size: 1.1 },
  rain: { gc: 2, size: 1.5 }, chroma: { key: 1, marks: true, fall: 0.6 },
};
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage(); const errs = []; page.on("pageerror", (e) => errs.push(e.message));
let n = 0;
for (const id of ids) {
  n++; const nn = String(n).padStart(2, "0");
  await page.goto(base + "?style=broski&bgq=1&bg=" + id, { waitUntil: "networkidle" }); await page.waitForTimeout(400);
  await page.evaluate(() => { const l = window.broskiBg.layer; l.fixedTime = 7.3; l.forceE = 0.8; window.broski.setAssist("speaking"); });
  await page.waitForTimeout(1400);
  await page.screenshot({ path: SH + "bg-" + nn + "-" + id + "-desktop.png" });
  await page.addStyleTag({ content: "#hud,#railwrap,#statecap{visibility:hidden!important}" });
  await page.waitForTimeout(150);
  await page.screenshot({ path: "/tmp/def-" + nn + "-" + id + ".png" });
  await page.evaluate((v) => { const l = window.broskiBg.layer; for (const [k, x] of Object.entries(v)) l.setOpt(k, x); }, variants[id]);
  await page.waitForTimeout(500);
  await page.screenshot({ path: "/tmp/var-" + nn + "-" + id + ".png" });
}
console.log("errs", JSON.stringify(errs));
await ctx.close();
// compact desktop: tray should keep the face clear
const c2 = await b.newContext({ viewport: { width: 1024, height: 600 } }); const p2 = await c2.newPage();
await p2.goto(base + "?style=broski&bgq=1&bg=aurora", { waitUntil: "networkidle" }); await p2.waitForTimeout(500);
await p2.click("#wheelbtn"); await p2.waitForTimeout(1500);
await p2.screenshot({ path: SH + "tray-compact-1024x600.png" });
const geo = await p2.evaluate(() => { const hb = window.broski.headBox(); const t = document.getElementById("tray").getBoundingClientRect(); return { headBottom: hb.y + hb.ry, trayTop: t.top }; });
console.log("compact", JSON.stringify(geo));
await c2.close();
// 1280x800 desktop: tray vs face
const c3 = await b.newContext({ viewport: { width: 1280, height: 800 } }); const p3 = await c3.newPage();
await p3.goto(base + "?style=broski&bgq=1&bg=headroom", { waitUntil: "networkidle" }); await p3.waitForTimeout(500);
await p3.click("#wheelbtn"); await p3.waitForTimeout(1200);
const g3 = await p3.evaluate(() => { const hb = window.broski.headBox(); const t = document.getElementById("tray").getBoundingClientRect(); return { headBottom: Math.round(hb.y + hb.ry), trayTop: Math.round(t.top) }; });
console.log("desktop", JSON.stringify(g3));
await b.close();
