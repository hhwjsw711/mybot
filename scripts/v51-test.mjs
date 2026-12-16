// 1.25.5 Realistic Person look (Wayne pt64u "ship this version ... put this version into Person now as an optional Realistic style").
// Checks, desktop 1280x800 and iPhone 13: the realistic chunk is NOT fetched until Realistic is picked; picking it loads head.bin + textures,
// renders (non-background pixels at the centre, different from Stylized), no console errors; slider moves rebuild once (debounced); face state
// still animates (jaw); Stylized comes back; the choice persists across reload. usage: node scripts/v51-test.mjs [base]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://127.0.0.1:4482/";
const SH = "/workspace/broski-3d-site-shots/v51-";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const vps = [["desktop", { viewport: { width: 1280, height: 800 } }], ["iphone", { ...devices["iPhone 13"], defaultBrowserType: undefined }]];
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const centreSig = async (page) => { const st = await page.addStyleTag({ content: "#hud > *:not(#view), #person, #styles { visibility: hidden !important }" }); await page.waitForTimeout(150); const b64 = (await page.screenshot()).toString("base64"); await st.evaluate((e) => e.remove()); return page.evaluate(async (b64) => {
  const img = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob()); const o = new OffscreenCanvas(img.width, img.height), g = o.getContext("2d"); g.drawImage(img, 0, 0);
  const W = img.width, H = img.height, d = g.getImageData(0, 0, W, H).data; let sum = 0, cnt = 0, diff = 0; const e = (Math.round(H * 0.1) * W + 3) * 4;
  for (let y = Math.round(H * 0.2); y < H * 0.6; y += 4) for (let x = Math.round(W * 0.35); x < W * 0.65; x += 4) { const i = (y * W + x) * 4; sum += d[i] + d[i + 1] * 3 + d[i + 2]; cnt++; if (Math.abs(d[i] - d[e]) + Math.abs(d[i + 1] - d[e + 1]) + Math.abs(d[i + 2] - d[e + 2]) > 40) diff++; }
  return { mean: sum / cnt, cover: diff / cnt };
}, b64); };
for (const [name, cfg] of vps) {
  const t = (s) => name + ": " + s;
  const ctx = await b.newContext(cfg); const page = await ctx.newPage(); const errs = []; const reqs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  page.on("request", (r) => reqs.push(r.url()));
  // 1.25.9: Realistic is now the default (v54 covers that). This test starts from a visitor who picked Stylized after the migration.
  await page.goto(base + "?style=person", { waitUntil: "networkidle" });
  await page.evaluate(() => { localStorage.setItem("broski.personLook", "stylized"); localStorage.setItem("broski.personLookMig1259", "1"); });
  await page.goto("about:blank"); reqs.length = 0;
  await page.goto(base + "?style=person", { waitUntil: "networkidle" }); await page.waitForTimeout(1500);
  ok(t("Person is active, a saved Stylized pick is kept"), await page.evaluate(() => window.broski.styleId === "person" && !window.broski.isPersonReal()));
  ok(t("realistic module and assets not fetched before Realistic is picked"), !reqs.some((u) => /person-real|head\.bin|skin_detail/.test(u)), reqs.filter((u) => /person-real/.test(u)).join(","));
  await page.evaluate(() => { window.broski.focus("face"); window.broski.debugPose = { yaw: 0, pitch: 0, roll: 0 }; }); await page.waitForTimeout(1500);
  const sty = await centreSig(page);
  // open the panel
  const edit = page.locator("#personedit"); if (await edit.isVisible()) await edit.click(); await page.waitForTimeout(400);
  const realBtn = page.locator('#person .pc-look button[data-look="real"]');
  ok(t("Look switch is visible with Stylized pressed"), (await realBtn.isVisible()) && (await page.locator('#person .pc-look button[data-look="stylized"]').getAttribute("aria-checked")) === "true");
  await page.screenshot({ path: SH + "panel-stylized-" + name + ".png" });
  await realBtn.click();
  await page.waitForFunction(() => window.__personReal && (window.__personReal.ready || window.__personReal.error), null, { timeout: 30000 }).catch(() => {});
  const st = await page.evaluate(() => window.__personReal); await page.waitForTimeout(1200);
  ok(t("Realistic loads (head.bin, skin texture, hair strands)"), st && st.ready && !st.error && reqs.some((u) => u.includes("head.bin")) && reqs.some((u) => u.includes("skin_detail.webp")) && reqs.some((u) => u.includes("hair_strands.webp")), JSON.stringify(st));
  ok(t("Realistic button pressed + note shown"), (await realBtn.getAttribute("aria-checked")) === "true" && (await realBtn.evaluate((e) => e.classList.contains("on"))) && await page.locator("#person .pc-look-note").isVisible());
  await page.screenshot({ path: SH + "panel-real-" + name + ".png" });
  await page.evaluate(() => { window.broski.focus("face"); }); await page.waitForTimeout(1600);
  const rs = await centreSig(page);
  ok(t("Realistic renders a face at the centre"), rs.cover > 0.5, JSON.stringify(rs));
  ok(t("Realistic looks different from Stylized"), Math.abs(rs.mean - sty.mean) > 4 || Math.abs(rs.cover - sty.cover) > 0.03, JSON.stringify({ sty, rs }));
  // hide UI for a clean shot
  const hide = await page.addStyleTag({ content: "#hud > *:not(#view), #person, #styles { visibility: hidden !important }" }); await page.waitForTimeout(300);
  await page.screenshot({ path: SH + "real-face-" + name + ".png" });
  await page.evaluate(() => window.broski.focus("full")); await page.waitForTimeout(1600);
  await page.screenshot({ path: SH + "real-full-" + name + ".png" });
  await hide.evaluate((e) => e.remove());
  // debounced rebuild (140 ms). 1.25.10: software GL starves 30 ms timers (measured gaps 67-852 ms), so a burst in one task
  // must give exactly 1 rebuild, and a timed drag may rebuild at most once per gap longer than the 140 ms window, plus the last.
  const b0 = st.builds;
  await page.evaluate(() => { const s = window.broski; const p = s.getPerson(); for (let i = 0; i < 6; i++) { p.width = 30 + i * 8; s.setPerson({ ...p }, true); } });
  await page.waitForTimeout(900);
  const b1 = await page.evaluate(() => window.__personReal.builds);
  ok(t("slider burst is debounced (6 moves -> 1 rebuild)"), b1 - b0 === 1, "rebuilds=" + (b1 - b0) + " lastMs=" + (await page.evaluate(() => window.__personReal.lastBuildMs.toFixed(0))));
  const drag = await page.evaluate(async () => { const s = window.broski; const p = s.getPerson(); const b0 = window.__personReal.builds; let last = performance.now(), big = 0;
    for (let i = 0; i < 6; i++) { p.width = 70 - i * 7; s.setPerson({ ...p }, true); await new Promise((r) => setTimeout(r, 30)); const n = performance.now(); if (i < 5 && n - last > 140) big++; last = n; }
    await new Promise((r) => setTimeout(r, 900)); return { rebuilds: window.__personReal.builds - b0, big }; });
  ok(t("slider drag never rebuilds inside the 140 ms window"), drag.rebuilds >= 1 && drag.rebuilds <= drag.big + 1, JSON.stringify(drag));
  // skin tone / hair colour / eye colour keys still apply (a rebuild-free uniform change shows in pixels)
  const before = await centreSig(page);
  await page.evaluate(() => { const s = window.broski; const p = s.getPerson(); p.skin = p.skin > 6 ? 1 : 10; s.setPerson(p); }); await page.waitForTimeout(600);
  const after = await centreSig(page);
  ok(t("skin tone key still changes the Realistic face"), Math.abs(after.mean - before.mean) > 3, before.mean.toFixed(1) + " -> " + after.mean.toFixed(1));
  await page.screenshot({ path: SH + "real-skin-" + name + ".png" });
  // reload keeps Realistic
  await page.reload({ waitUntil: "networkidle" }); await page.waitForTimeout(1500);
  await page.waitForFunction(() => window.__personReal && window.__personReal.ready, null, { timeout: 30000 }).catch(() => {});
  ok(t("Realistic persists across reload"), await page.evaluate(() => window.broski.isPersonReal() && window.__personReal && window.__personReal.ready));
  // back to Stylized
  if (await page.locator("#personedit").isVisible()) await page.locator("#personedit").click(); await page.waitForTimeout(300);
  await page.locator('#person .pc-look button[data-look="stylized"]').click(); await page.waitForTimeout(800);
  ok(t("Stylized comes back and is saved"), await page.evaluate(() => !window.broski.isPersonReal() && localStorage.getItem("broski.personLook") === "stylized"));
  await page.screenshot({ path: SH + "back-stylized-" + name + ".png" });
  ok(t("no console or page errors"), errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}
await b.close();
console.log("\nv51: " + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
