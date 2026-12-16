// 1.19.2: human neck (all six styles) and the Angry button. Desktop + iPhone 13 emulation.
// usage: node scripts/v28-test.mjs [base] [beforeBase]   beforeBase = a build of 1.19.1 (printed side by side, and the new neck must beat it)
import { chromium, devices } from "playwright-core"; import { neckMetrics, neckForward } from "./_neck28.mjs"; import { neckProbe, release } from "./_neck.mjs";
const base = process.argv[2] ?? "http://localhost:4205/", before = process.argv[3] ?? null;
const SH = "/workspace/broski-3d-site-shots/v28-";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const STYLES = ["broski", "glow", "orb", "clay", "feelings", "joystick"];
const launch = () => chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const DEG = Math.PI / 180;
for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone"; const tag = (s) => vp + ": " + s;
  const b = await launch();
  const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage(); page.__base = base; const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  page.on("console", (m) => { const x = m.text(); if (m.type() === "error" && !x.includes("INFO:") && !x.includes("TensorFlow Lite")) errs.push("console: " + x); });
  let bp = null; if (before) { bp = await ctx.newPage(); bp.__base = before; }

  // ---------- neck ----------
  for (const st of STYLES) {
    const a = await neckMetrics(page, st); const f = await neckForward(page, st);
    const o = bp ? await neckMetrics(bp, st) : null;
    console.log("  " + vp + " " + st + " neck/head " + (o ? o.ratio + " -> " : "") + a.ratio + ", flare " + (o ? o.flare + " -> " : "") + a.flare + ", slope " + (o ? o.slopeDeg + " -> " : "") + a.slopeDeg + ", ease " + (o ? o.ease + " -> " : "") + a.ease + ", widen " + a.widen + ", forward " + (f ? f.fwd : "n/a"));
    ok(tag(st + ": neck is 0.35 to 0.45 of the head's width"), a.ratio >= 0.35 && a.ratio <= 0.45, "ratio " + a.ratio);
    ok(tag(st + ": neck widens slightly toward its base (1.0 to 1.4x)"), a.widen >= 1.0 && a.widen <= 1.4, "widen " + a.widen);
    ok(tag(st + ": no sudden flare (steepest growth no worse than before, 2.1 px per px)") , a.flare <= 2.1 && (!o || a.flare < o.flare), "flare " + a.flare);
    ok(tag(st + ": the neck-to-shoulder ease is longer than before (>= 0.14 head heights) and the slope is 18 to 35 degrees"), a.ease >= 0.14 && a.slopeDeg >= 18 && a.slopeDeg <= 35 && (!o || a.ease > o.ease), "ease " + a.ease + ", slope " + a.slopeDeg);
    ok(tag(st + ": neck is centred under the head from the front"), Math.abs(a.offsetX) < 0.02, "offset " + a.offsetX);
    ok(tag(st + ": neck sits forward of the head's centre from the side (0.0 to 0.25 of head depth)"), !!f && f.fwd > 0.0 && f.fwd < 0.25, JSON.stringify(f));
  }
  // seam and follow: BRO-4 probes on poses that turn, tilt and nod the head
  for (const st of ["broski", "feelings", "glow"]) {
    await page.goto(base + "?style=" + st, { waitUntil: "networkidle" }); await page.waitForTimeout(600);
    let gaps = 0, seam = 0, ref = 0, n = 0;
    for (const [pn, pose] of Object.entries({ front: { yaw: 0, pitch: 0, roll: 0 }, turn: { yaw: -50 * DEG, pitch: 6 * DEG, roll: -4 * DEG }, tiltUp: { yaw: 0, pitch: 28 * DEG, roll: 0 }, nod: { yaw: 0, pitch: -28 * DEG, roll: 0 }, roll: { yaw: -6 * DEG, pitch: 3 * DEG, roll: 20 * DEG } })) {
      const r = await neckProbe(page, pose, [0, 0.06, 5.2]); gaps += r.gaps; seam = Math.max(seam, r.seam); ref = Math.max(ref, r.headRef); n++;
    }
    await release(page);
    ok(tag(st + ": head turn, tilt, nod and roll keep the neck attached (no slit under the jaw)"), gaps === 0, "gaps " + gaps);
    ok(tag(st + ": no colour seam where the neck meets the jaw (max step under 20)"), seam < 20, "seam " + seam);
  }

  // ---------- Angry button ----------
  const tap = (s) => (mobile ? page.tap(s) : page.click(s));
  const read = () => page.evaluate(() => ({ style: window.broski.styleId, feeling: window.broski.feeling, saved: localStorage.getItem("broski-style"), rail: [...document.querySelectorAll("#styles button.on")].map((x) => x.dataset.style), sel: document.querySelector('#actions .act[data-gesture="angry"]').classList.contains("sel") }));
  const fresh = async (st, q = "") => { await page.goto(base + "?style=" + st + q, { waitUntil: "networkidle" }); await page.evaluate(() => localStorage.removeItem("broski-style")); await page.reload({ waitUntil: "networkidle" }); await page.waitForTimeout(500); };
  for (const st of ["broski", "glow", "orb", "clay", "joystick"]) {
    await fresh(st); let s = await read();
    ok(tag("start on " + st), s.style === st && s.feeling !== "angry");
    await tap('#actions .act[data-gesture="angry"]'); await page.waitForTimeout(500); s = await read();
    ok(tag("click Angry from " + st + ": style is Feelings, expression is Angry, rail shows Feelings, Angry button lit"), s.style === "feelings" && s.feeling === "angry" && s.rail.join() === "feelings" && s.sel, JSON.stringify(s));
    await page.waitForTimeout(3600); s = await read();
    ok(tag("after the hold (3.6 s) it is still Feelings Angry"), s.style === "feelings" && s.feeling === "angry", JSON.stringify(s));
  }
  // key 3
  await fresh("orb"); await page.keyboard.press("3"); await page.waitForTimeout(500); let s3 = await read();
  ok(tag("key 3 from Orb: Feelings, Angry"), s3.style === "feelings" && s3.feeling === "angry" && s3.rail.join() === "feelings", JSON.stringify(s3));
  await page.keyboard.press("3"); await page.waitForTimeout(300); s3 = await read();
  ok(tag("key 3 again on Feelings: stays Feelings Angry"), s3.style === "feelings" && s3.feeling === "angry", JSON.stringify(s3));
  await fresh("feelings"); await tap('#actions .act[data-gesture="angry"]'); await page.waitForTimeout(400); s3 = await read();
  ok(tag("click Angry already on Feelings: Feelings Angry"), s3.style === "feelings" && s3.feeling === "angry", JSON.stringify(s3));
  // other buttons: no style change, no angry
  for (const g of ["smile", "nod", "winkRight"]) {
    await fresh("clay"); const f0 = (await read()).feeling;
    await tap('#actions .act[data-gesture="' + g + '"]'); await page.waitForTimeout(400); const s = await read();
    ok(tag(g + " button leaves the style alone (Clay stays Clay, not Angry)"), s.style === "clay" && s.feeling !== "angry" && s.saved === null, JSON.stringify(s));
  }
  await fresh("glow"); for (const k of ["1", "2", "4"]) { await page.keyboard.press(k); await page.waitForTimeout(300); }
  const sk = await read(); ok(tag("keys 1, 2 and 4 leave the style alone"), sk.style === "glow" && sk.feeling !== "angry", JSON.stringify(sk));
  await fresh("broski"); await tap("#actions .act[data-gesture=angry]"); await page.waitForTimeout(1700);
  await page.screenshot({ path: SH + "angry-click-from-broski-" + vp + ".png" });
  ok(tag("no console or page errors"), errs.length === 0, errs.slice(0, 3).join(" | "));
  await b.close();
}
console.log("\n" + passes + "/" + (passes + fails) + " passed"); process.exit(fails ? 1 : 0);
