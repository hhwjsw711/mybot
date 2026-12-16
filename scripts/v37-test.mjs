// 1.22.5 Clone hair: the photo's hair and top of the head is feathered onto the dome. Compares the new build with the 1.22.4 build
// (served on :4311 from the backup) on three test photos, in all three looks, desktop and iPhone 13 emulation.
// usage: node scripts/v37-test.mjs [after-base] [before-base]
import { chromium, devices } from "playwright-core";
const after = process.argv[2] ?? "http://localhost:4310/", before = process.argv[3] ?? "http://localhost:4311/";
const SH = "/workspace/broski-3d-site-shots/v37-"; const T = "/workspace/broski-3d-site-test/";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const LOOKS = ["painted", "photo", "toon"];
// dome region = rows between the top of the head and about the forehead, on head pixels only
const domeStats = () => window.broski.capture().then(({ px, w, h }) => {
  const hb = window.broski.headBox(); const dpr = w / window.broski.canvas.clientWidth;
  const at = (x, y) => { const i = ((h - 1 - y) * w + x) * 4; return [px[i], px[i + 1], px[i + 2]]; };
  const bg = at(2, 2); const out = []; const lums = [];
  const y0 = Math.round((hb.y - hb.ry * 0.99) * dpr), y1 = Math.round((hb.y - hb.ry * 0.6) * dpr), x0 = Math.round((hb.x - hb.rx * 0.6) * dpr), x1 = Math.round((hb.x + hb.rx * 0.6) * dpr);
  let n = 0, tot = 0, R = 0, G = 0, B = 0;
  for (let y = Math.max(0, y0); y < Math.min(h, y1); y += 2) for (let x = Math.max(0, x0); x < Math.min(w, x1); x += 2) {
    tot++; const c = at(x, y); if (Math.abs(c[0] - bg[0]) + Math.abs(c[1] - bg[1]) + Math.abs(c[2] - bg[2]) < 40) continue;
    n++; R += c[0]; G += c[1]; B += c[2]; lums.push(0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]);
  }
  // coarse colour grid, hard-edge measure on a centre strip, and the share of wall-like pixels (light and grey)
  const GX = 6, GY = 4, cells = Array.from({ length: GX * GY }, () => [0, 0, 0, 0]); let wallish = 0;
  for (let y = Math.max(0, y0); y < Math.min(h, y1); y += 2) for (let x = Math.max(0, x0); x < Math.min(w, x1); x += 2) {
    const c = at(x, y); if (Math.abs(c[0] - bg[0]) + Math.abs(c[1] - bg[1]) + Math.abs(c[2] - bg[2]) < 40) continue;
    const gx = Math.min(GX - 1, Math.floor((x - x0) / (x1 - x0) * GX)), gy = Math.min(GY - 1, Math.floor((y - y0) / (y1 - y0) * GY)); const k = cells[gy * GX + gx];
    k[0] += c[0]; k[1] += c[1]; k[2] += c[2]; k[3]++;
    if (Math.min(...c) > 165 && Math.max(...c) - Math.min(...c) < 45) wallish++;
  }
  const grid = cells.map((k) => (k[3] > 6 ? [k[0] / k[3], k[1] / k[3], k[2] / k[3]] : null));
  const rowsL = []; const ys0 = y0, ys1 = Math.round((hb.y - hb.ry * 0.35) * dpr);
  for (let y = Math.max(0, ys0); y < Math.min(h, ys1); y += 2) { let sum = 0, k = 0, tot2 = 0; for (let x = Math.round((hb.x - hb.rx * 0.25) * dpr); x < Math.round((hb.x + hb.rx * 0.25) * dpr); x += 2) { const c = at(x, y); tot2++; if (Math.abs(c[0] - bg[0]) + Math.abs(c[1] - bg[1]) + Math.abs(c[2] - bg[2]) < 40) continue; sum += 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]; k++; } if (k >= tot2 * 0.95) rowsL.push(sum / k); else if (rowsL.length) rowsL.push(rowsL[rowsL.length - 1]); }
  let maxStep = 0; for (let i = 2; i < rowsL.length; i++) maxStep = Math.max(maxStep, Math.abs(rowsL[i] - rowsL[i - 2]));
  const L = lums.length ? lums.reduce((a, b) => a + b, 0) / lums.length : 0; const sd = lums.length ? Math.sqrt(lums.reduce((a, b) => a + (b - L) ** 2, 0) / lums.length) : 0;
  return { grid, maxStep: +maxStep.toFixed(1), wallFrac: +(wallish / Math.max(1, n)).toFixed(3), head: n, tot, mean: n ? [R / n, G / n, B / n].map(Math.round) : [0, 0, 0], sd: +sd.toFixed(1), clip: { x: Math.max(0, hb.x - hb.rx * 1.7), y: Math.max(0, hb.y - hb.ry * 1.25), width: hb.rx * 3.4, height: hb.ry * 2.6 } };
});
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

async function run(vp, imgName, base, tag2) {
  const mobile = vp === "iphone";
  const ctxOpts = mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } };
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--use-file-for-fake-video-capture=" + T + "clone-" + imgName + ".y4m"] });
  const ctx = await b.newContext(ctxOpts); await ctx.grantPermissions(["camera"]);
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (m.type() === "error" && !/TensorFlow|INFO:|GPU stall/.test(m.text())) errs.push(m.text()); });
  const tap = (s) => (mobile ? page.tap(s) : page.click(s));
  await page.goto(base + "?style=clay", { waitUntil: "networkidle" }); await page.waitForTimeout(900);
  await tap("#clonebtn"); await page.waitForTimeout(300); await tap("#cl-take");
  await page.waitForFunction(() => window.broskiClone.state().phase === "review" && !document.getElementById("cl-use").hidden && document.getElementById("cl-use").disabled === false, null, { timeout: 60000 });
  await tap("#cl-use"); await page.waitForTimeout(900);
  const res = {};
  for (const look of LOOKS) {
    await page.evaluate((l) => window.broskiClone.setLook(l), look); await page.waitForTimeout(700);
    const s = await page.evaluate(domeStats); res[look] = s;
    await page.addStyleTag({ content: '#clonechip,#topbar{visibility:hidden!important}' }).catch(() => {}); await page.screenshot({ path: SH + tag2 + "-" + imgName + "-" + look + "-" + vp + ".png", clip: s.clip });
  }
  res.errs = errs; await b.close(); return res;
}

for (const vp of ["desktop", "iphone"]) {
  for (const img of (process.env.IMGS ?? "hairface,wall,face,hat").split(",")) {
    const B0 = await run(vp, img, before, "before"), A0 = await run(vp, img, after, "after");
    const tag = (s) => vp + " " + img + ": " + s;
    for (const look of LOOKS) {
      const b = B0[look], a = A0[look];
      console.log("  " + vp + " " + img + " " + look + " before " + JSON.stringify([b.mean, b.sd, b.head]) + " after " + JSON.stringify([a.mean, a.sd, a.head]));
    }
    const gdiff = (a, b) => { let t = 0, n = 0; a.forEach((c, i) => { if (c && b[i]) { t += dist(c, b[i]); n++; } }); return n ? t / n : 0; };
    for (const look of LOOKS) {
      const b = B0[look], a = A0[look]; const gd = Math.round(gdiff(a.grid, b.grid));
      if (img === "hairface") {
        ok(tag(look + ": the photo's hair now covers the dome (texture sd " + b.sd + " -> " + a.sd + ", cell colour change " + gd + ")"), a.head > 40 && a.sd > b.sd + 3.5, JSON.stringify({ b: [b.sd, b.maxStep], a: [a.sd, a.maxStep, gd] }));
      } else if (img === "face") {
        ok(tag(look + ": real hair appears (cell colour change " + gd + ", texture " + b.sd + " -> " + a.sd + ")"), a.head > 40 && a.sd > b.sd + 3 && gd > 8, JSON.stringify({ b: [b.sd], a: [a.sd, gd] }));
      } else if (img === "hat") {
        ok(tag(look + ": a cap or hat is kept sensible, no stretching or wall (texture sd " + b.sd + " -> " + a.sd + ")"), a.head > 40 && a.sd < 40, JSON.stringify([b.sd, a.sd]));
      } else {
        ok(tag(look + ": real hair appears (cell colour change " + gd + ", texture " + b.sd + " -> " + a.sd + ")"), a.head > 40 && a.sd > b.sd + 3 && gd > 8, JSON.stringify({ b: [b.sd], a: [a.sd, gd] }));
      }
      if (img !== "hairface") ok(tag(look + ": the plain wall or background clutter is not painted on the head (wall-like pixels " + (a.wallFrac * 100).toFixed(1) + "%)"), a.wallFrac <= b.wallFrac + 0.08, String(a.wallFrac));
    }
    ok(tag("no page errors"), B0.errs.length + A0.errs.length === 0, [...B0.errs, ...A0.errs].slice(0, 2).join(" | "));
  }
}
console.log("\nv37: " + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
