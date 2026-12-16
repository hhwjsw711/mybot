// 1.18.1: the ASCII style is removed. Desktop + iPhone 13 emulation.
// usage: node scripts/v25-test.mjs [base]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4203/";
const SH = "/workspace/broski-3d-site-shots/v25-";
const STYLES = ["broski", "glow", "orb", "clay", "feelings", "joystick"];
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const launch = () => chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const url = (q) => base + (q ? (base.includes("?") ? "&" : "?") + q : "");

for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone";
  const b = await launch();
  const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  page.on("console", (m) => { const x = m.text(); if (m.type() === "error" && !x.includes("INFO:") && !x.includes("TensorFlow Lite")) errs.push("console: " + x); });
  const tap = (s) => (mobile ? page.tap(s) : page.click(s));
  const tag = (s) => vp + ": " + s;
  const state = () => page.evaluate(() => ({ style: window.broski.styleId, rail: [...document.querySelectorAll("#styles button")].map((b) => b.dataset.style), asciiEls: document.querySelectorAll('#ascii, [id^="ascii"], [data-style="ascii"], .sw-ascii').length, asciiText: /ascii/i.test(document.body.innerText), gear: document.getElementById("panel").innerText }));

  await page.goto(url(""), { waitUntil: "networkidle" }); await page.waitForTimeout(1000);
  let s = await state();
  ok(tag("Feelings is still the default style"), s.style === "feelings", s.style);
  ok(tag("style rail has the other 6 styles and no ASCII"), JSON.stringify(s.rail) === JSON.stringify(STYLES), s.rail.join(","));
  ok(tag("no ASCII control or text anywhere on the page"), s.asciiEls === 0 && !s.asciiText && !/ascii/i.test(s.gear));
  await page.screenshot({ path: SH + "rail-" + vp + ".png" });

  await page.goto(url("style=ascii"), { waitUntil: "networkidle" }); await page.waitForTimeout(1000);
  s = await state();
  const sel = await page.evaluate(() => document.querySelector('#styles button[aria-checked="true"]')?.dataset.style);
  ok(tag("?style=ascii falls back to Feelings"), s.style === "feelings" && sel === "feelings", s.style + " selected " + sel);
  await page.screenshot({ path: SH + "style-ascii-fallback-" + vp + ".png" });

  await page.evaluate(() => localStorage.setItem("broski-style", "ascii"));
  await page.goto(url(""), { waitUntil: "networkidle" }); await page.waitForTimeout(1000);
  s = await state();
  ok(tag("saved ASCII preference falls back to Feelings"), s.style === "feelings", s.style);

  // other styles still switch from the rail and are remembered
  const switched = [];
  for (const id of STYLES) {
    await tap('#styles button[data-style="' + id + '"]'); await page.waitForTimeout(500);
    switched.push(await page.evaluate(() => window.broski.styleId));
  }
  ok(tag("every remaining style switches from the rail"), JSON.stringify(switched) === JSON.stringify(STYLES), switched.join(","));
  await page.goto(url(""), { waitUntil: "networkidle" }); await page.waitForTimeout(800);
  ok(tag("saved style choice is still remembered"), (await state()).style === "joystick");
  await page.goto(url("style=glow"), { waitUntil: "networkidle" }); await page.waitForTimeout(800);
  ok(tag("?style=glow still opens Blue glow"), (await state()).style === "glow");

  // backgrounds still render (uDim kept at 1)
  await page.goto(url("style=feelings&bg=aurora&bgq=1"), { waitUntil: "networkidle" }); await page.waitForTimeout(1200);
  const buf = await page.screenshot();
  const bg = await page.evaluate(async (b64) => { const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode(); const c = document.createElement("canvas"); c.width = 64; c.height = 64; const g = c.getContext("2d"); g.drawImage(img, 0, 0, 64, 64); const d = g.getImageData(0, 0, 64, 64).data; const bgOn = !document.getElementById("bgview").hidden; const lum = (k) => d[k] * 0.3 + d[k + 1] * 0.5 + d[k + 2] * 0.2; let dark = 0, n = 0; for (let y = 2; y < 24; y++) for (let x = 40; x < 62; x++) { n++; if (lum((y * 64 + x) * 4) < 70) dark++; } return { bgOn, darkFrac: +(dark / n).toFixed(2) }; }, buf.toString("base64"));
  ok(tag("backgrounds still render at full brightness"), bg.bgOn && bg.darkFrac > 0.5, JSON.stringify(bg));
  await page.screenshot({ path: SH + "background-" + vp + ".png" });
  ok(tag("no console errors"), errs.length === 0, errs.slice(0, 4).join(" || "));
  await b.close();
}
console.log("\n" + passes + "/" + (passes + fails) + " passed");
process.exit(fails ? 1 : 0);
