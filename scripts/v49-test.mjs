// 1.25.3 (Wayne pt60u: "on people update the from the shoulder down to be general like avatar, we don't want woman vs man types"): one neutral bust.
// Checks: no errors, the silhouette is a short bust (bottom of the avatar's pixels sits well above the viewport bottom), Size slider min and max both render
// and stay inside a neutral width range, Randomize x10, an old share link (any Shoulders value) loads, focus framings show the head, the slider is labelled Size.
// usage: node scripts/v49-test.mjs [base]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://127.0.0.1:4482/";
const SH = "/workspace/broski-3d-site-shots/v49-";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const vps = [["desktop", { viewport: { width: 1280, height: 800 } }], ["iphone", { ...devices["iPhone 13"], defaultBrowserType: undefined }]];
const HIDE = "* { visibility: hidden !important } #view { visibility: visible !important }";
// decode a screenshot in the page and measure the avatar's non-background pixels
const measure = (page, b64) => page.evaluate(async (b64) => {
  const img = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob());
  const c = new OffscreenCanvas(img.width, img.height), g = c.getContext("2d"); g.drawImage(img, 0, 0);
  const W = img.width, H = img.height, d = g.getImageData(0, 0, W, H).data;
  let top = -1, bottom = -1, maxW = 0, headW = 0; const rows = [];
  for (let y = 0; y < H; y++) {
    const e = (y * W + 3) * 4, br = d[e], bg = d[e + 1], bb = d[e + 2]; let l = -1, r = -1;
    for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (Math.abs(d[i] - br) + Math.abs(d[i + 1] - bg) + Math.abs(d[i + 2] - bb) > 40) { if (l < 0) l = x; r = x; } }
    const w = l < 0 ? 0 : r - l; rows.push(w);
    if (w > 4) { if (top < 0) top = y; bottom = y; }
  }
  const mid = Math.round((top + bottom) / 2); for (let y = top; y < mid; y++) headW = Math.max(headW, rows[y]);
  for (let y = mid; y <= bottom; y++) maxW = Math.max(maxW, rows[y]);
  const ci = (Math.round(H / 2) * W + Math.round(W / 2)) * 4, ce = (Math.round(H / 2) * W + 3) * 4;
  const centerDiff = Math.abs(d[ci] - d[ce]) + Math.abs(d[ci + 1] - d[ce + 1]) + Math.abs(d[ci + 2] - d[ce + 2]);
  return { W, H, top, bottom, maxW, headW, centerDiff, centre: [d[ci], d[ci + 1], d[ci + 2]] };
}, b64);
const shot = async (page, path) => {
  const buf = await page.screenshot({ path }); return buf.toString("base64");
};
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const [name, cfg] of vps) {
  const t = (s) => name + ": " + s;
  const ctx = await b.newContext(cfg); const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await page.goto(base + "?style=person", { waitUntil: "networkidle" }); await page.waitForTimeout(1500);
  ok(t("Person is the active style"), await page.evaluate(() => window.broski.styleId) === "person");
  // 1) full framing, UI shown, for the Page screenshot; then UI hidden for the pixel measure
  await page.evaluate(() => { window.broski.focus("full"); window.broski.debugPose = { yaw: 0, pitch: 0, roll: 0 }; });
  await page.waitForTimeout(2200);
  await shot(page, SH + "body-" + name + ".png");
  const sty = await page.addStyleTag({ content: HIDE }); await page.waitForTimeout(200);
  const full = await measure(page, await shot(page, SH + "body-clean-" + name + ".png"));
  console.log(name, "full", JSON.stringify(full));
  ok(t("Full: the bust ends well above the bottom of the screen (rounded base, not a column off-screen)"), full.bottom > 0 && full.bottom < full.H * 0.92, "bottom=" + full.bottom + " of " + full.H);
  ok(t("Full: hair/head top has breathing room and the whole bust fits"), full.top >= 8 && full.bottom <= full.H - 20, "top=" + full.top);
  ok(t("Full: the bust is not taller than ~75% of the screen height (short bust)"), (full.bottom - full.top) <= full.H * 0.8, ((full.bottom - full.top) / full.H).toFixed(2));
  // the bottom row of the bust is narrower than the widest row (rounded base)
  const ratioDefault = full.maxW / full.headW;
  ok(t("Full: shoulders sit in a neutral range next to the head (1.15 to 1.9 x head width)"), ratioDefault > 1.15 && ratioDefault < 1.9, ratioDefault.toFixed(2));
  // 2) Size slider min and max, and values far outside the slider range (old links)
  const widths = {};
  for (const v of [0, 20, 50, 80, 100]) {
    await page.evaluate((v) => window.broskiPerson.set({ shoulders: v }), v); await page.waitForTimeout(900);
    const m = await measure(page, await shot(page, v === 20 ? SH + "size-min-" + name + ".png" : v === 80 ? SH + "size-max-" + name + ".png" : "/tmp/v49-tmp.png"));
    widths[v] = m.maxW / m.headW;
    ok(t("Size " + v + " renders (bust visible, bottom above screen edge)"), m.bottom > 0 && m.bottom < m.H - 10 && m.maxW > m.headW, JSON.stringify({ b: m.bottom, w: widths[v].toFixed(2) }));
  }
  ok(t("Size max is wider than min"), widths[80] > widths[20] + 0.03, widths[20].toFixed(2) + " < " + widths[80].toFixed(2));
  ok(t("Size stays in a neutral range at every value (0..100 all within 1.0 to 2.1 x head width, spread under 0.5)"), Object.values(widths).every((x) => x > 1.0 && x < 2.1) && widths[100] - widths[0] < 0.5, JSON.stringify(widths));
  await page.evaluate(() => window.broskiPerson.set({ shoulders: 50 }));
  // 3) focus framings still show the head (centre of the screen is the avatar, not background)
  for (const f of ["face", "eyes", "mouth", "full"]) {
    await page.evaluate((f) => window.broski.focus(f), f); await page.waitForTimeout(2200);
    const m = await measure(page, await shot(page, f === "face" ? SH + "body-face-" + name + ".png" : "/tmp/v49-tmp.png"));
    ok(t("focus " + f + ": the middle of the screen is skin (the face), not background"), m.centre[0] - m.centre[2] > 40, "diff=" + m.centerDiff + " centre=" + m.centre.join(","));
    if (f === "face") ok(t("focus face: the face fills most of the width"), m.maxW > m.W * 0.3 || m.headW > m.W * 0.3, "headW=" + m.headW + " W=" + m.W);
  }
  await sty.evaluate((e) => e.remove());
  // 4) UI label, Randomize x10
  await page.evaluate(() => window.broskiPerson.open()); await page.waitForTimeout(500);
  await page.evaluate(() => window.broskiPerson.tab("body")); await page.waitForTimeout(300);
  const labels = await page.evaluate(() => [...document.querySelectorAll("#person .pc-row")].map((r) => r.textContent.replace(/\s+/g, " ").trim().slice(0, 30)));
  ok(t("Body tab: the slider is labelled Size and Shirt colors remain"), labels.some((l) => l.startsWith("Size")) && !labels.some((l) => l.startsWith("Shoulders")) && labels.some((l) => l.startsWith("Shirt")), labels.join(" | "));
  const before = errs.length;
  for (let i = 0; i < 10; i++) { await page.evaluate(() => document.querySelector('#person [data-act="random"]').click()); await page.waitForTimeout(700); }
  const st = await page.evaluate(() => ({ p: window.broskiPerson.get(), tris: window.broski.personStats() }));
  ok(t("Randomize x10: no errors and the mesh rebuilt"), errs.length === before && st.tris && st.tris.builds > 3, errs.slice(0, 3).join(" | "));
  await page.evaluate(() => window.broskiPerson.close()); const hs = await page.addStyleTag({ content: HIDE }); await page.waitForTimeout(1500);
  const rp = await measure(page, await shot(page, "/tmp/v49-rand.png")); await hs.evaluate((e) => e.remove());
  ok(t("Randomized look still draws an avatar with a short bust"), rp.bottom > 0 && rp.bottom < rp.H * 0.97, JSON.stringify({ b: rp.bottom }));
  // 5) shirts still render in the chosen colour
  await page.evaluate(() => { window.broskiPerson.set({ shirt: 4 }); }); await page.waitForTimeout(500);
  ok(t("Shirt colour can still be set"), await page.evaluate(() => window.broskiPerson.get().shirt === 4));
  ok(t("no page or console errors in this session"), errs.length === 0, errs.slice(0, 4).join(" | "));
  await ctx.close();
  // 6) old share links: any Shoulders value (even outside the slider range) loads
  for (const sh of [0, 5, 50, 95, 100]) {
    const c2 = await b.newContext(cfg); const p2 = await c2.newPage(); const e2 = [];
    p2.on("pageerror", (e) => e2.push(e.message)); p2.on("console", (m) => { if (m.type() === "error") e2.push(m.text()); });
    await p2.goto(base, { waitUntil: "networkidle" }); await p2.waitForTimeout(800);
    const link = await p2.evaluate((sh) => { window.broski.setStyle("person"); window.broskiPerson.set({ shoulders: sh, hair: 3, hat: 1, frame: 1 }); return window.broskiPerson.link(); }, sh);
    await p2.waitForTimeout(400); await c2.close();
    const c3 = await b.newContext(cfg); const p3 = await c3.newPage(); const e3 = [];
    p3.on("pageerror", (e) => e3.push(e.message)); p3.on("console", (m) => { if (m.type() === "error") e3.push(m.text()); });
    await p3.goto(base + link.slice(link.indexOf("#")), { waitUntil: "networkidle" }); await p3.waitForTimeout(1800);
    const got = await p3.evaluate(() => ({ s: window.broski.styleId, p: window.broskiPerson.get() }));
    ok(t("old share link with Shoulders " + sh + " opens Person, same look, no errors"), got.s === "person" && got.p.hair === 3 && got.p.hat === 1 && e3.length === 0 && e2.length === 0, "shoulders=" + got.p.shoulders + " " + e3.join("|"));
    await c3.close();
  }
}
await b.close();
console.log("\nv49: " + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
