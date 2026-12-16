// 1.25.9 (Wayne pt72u: "a lot of these settings are not working in realistic? and make realistic the default for person").
// Desktop 1280x800 and iPhone 13. Checks: a fresh visitor gets Realistic; the one-time migration flips a saved "stylized" to Realistic once;
// an explicit Stylized pick after that persists; a share link carries its look (&l=s / &l=r). Then every visible, enabled control in every
// Person tab is changed while Realistic is on and the avatar pixels must change (no dead controls); disabled controls must carry a note.
// usage: node scripts/v54-test.mjs [base]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://127.0.0.1:4482/";
const SH = "/workspace/broski-3d-site-shots/v54-";
const only = process.env.ONLY;
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const vps = [["desktop", { viewport: { width: 1280, height: 800 } }], ["iphone", { ...devices["iPhone 13"], defaultBrowserType: undefined }]].filter(([n]) => !only || n === only);
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ready = (page) => page.waitForFunction(() => window.__personReal && (window.__personReal.ready || window.__personReal.error), null, { timeout: 40000 }).catch(() => {});
async function grab(page, name) {
  // avatar area only: left 62% on desktop, top 44% on a phone (the sheet covers the rest)
  const vp = page.viewportSize(); const clip = vp.width >= 700 ? { x: 80, y: 60, width: Math.round(vp.width * 0.62) - 80, height: vp.height - 120 } : { x: 0, y: 150, width: vp.width, height: Math.round(vp.height * 0.44) - 150 };
  const buf = await page.screenshot({ clip }); const b64 = buf.toString("base64");
  return page.evaluate(async (b64) => { const img = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob()); const c = new OffscreenCanvas(img.width, img.height); const g = c.getContext("2d"); g.drawImage(img, 0, 0); return Array.from(g.getImageData(0, 0, img.width, img.height).data.filter((_, i) => i % 4 !== 3 && i % 8 === 0)); }, b64);
}
const diff = (a, c) => { let n = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - c[i]) > 6) n++; return n; };
const settle = (page) => page.waitForTimeout(1400);
for (const [name, cfg] of vps) {
  const t = (s) => name + ": " + s;
  const ctx = await b.newContext(cfg); const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await page.goto(base + "?style=person", { waitUntil: "networkidle" }); await ready(page); await page.waitForTimeout(800);
  ok(t("fresh visitor: Realistic is the Person default"), await page.evaluate(() => window.broski.isPersonReal() && window.__personReal.ready), JSON.stringify(await page.evaluate(() => window.__personReal)));
  ok(t("fresh visitor: migration key written"), await page.evaluate(() => localStorage.getItem("broski.personLookMig1259") === "1" && localStorage.getItem("broski.personLook") === "real"));
  // migration: an old saved "stylized" without the migration key flips once
  await page.evaluate(() => { localStorage.setItem("broski.personLook", "stylized"); localStorage.removeItem("broski.personLookMig1259"); });
  await page.reload({ waitUntil: "networkidle" }); await page.waitForTimeout(800);
  ok(t("migration: saved stylized (old default) becomes Realistic once"), await page.evaluate(() => window.broski.isPersonReal() && localStorage.getItem("broski.personLook") === "real"));
  const edit = page.locator("#personedit"); if (await edit.isVisible()) await edit.click(); await page.waitForTimeout(400);
  await page.locator('#person .pc-look button[data-look="stylized"]').click(); await page.waitForTimeout(400);
  await page.reload({ waitUntil: "networkidle" }); await page.waitForTimeout(800);
  ok(t("explicit Stylized pick after migration persists"), await page.evaluate(() => !window.broski.isPersonReal() && localStorage.getItem("broski.personLook") === "stylized"));
  // share links carry the look
  await page.goto(base + "?style=person#p=AQQjI0YyMjIyLTI3PAABMjIyLTIyADICAAAAAAAAIzIHAA&l=r", { waitUntil: "networkidle" }); await page.reload({ waitUntil: "networkidle" }); await page.waitForTimeout(600);
  ok(t("share link with &l=r opens Realistic"), await page.evaluate(() => window.broski.isPersonReal()));
  await page.goto(base + "?style=person"); await page.waitForTimeout(300);
  await page.goto(base + "?style=person#p=AQQjI0YyMjIyLTI3PAABMjIyLTIyADICAAAAAAAAIzIHAA&l=s", { waitUntil: "networkidle" }); await page.reload({ waitUntil: "networkidle" }); await page.waitForTimeout(600);
  ok(t("share link with &l=s opens Stylized"), await page.evaluate(() => !window.broski.isPersonReal()));
  // back to Realistic for the control sweep
  await page.goto(base + "?style=person", { waitUntil: "networkidle" }); await page.waitForTimeout(500);
  if (await edit.isVisible()) await edit.click(); await page.waitForTimeout(300);
  await page.locator('#person .pc-look button[data-look="real"]').click(); await ready(page); await page.waitForTimeout(1200);
  await page.locator('#person [data-act="share"]').click(); await page.waitForTimeout(300);
  ok(t("share link includes the look (&l=r)"), /&l=r$/.test(await page.$eval("#person .pc-link", (e) => e.value)), await page.$eval("#person .pc-link", (e) => e.value));
  await page.screenshot({ path: SH + "panel-" + name + ".png" });
  const tabs = await page.$$eval("#person .pc-tabs button", (bs) => bs.map((x) => x.textContent));
  const dead = [];
  for (const tab of tabs) {
    await page.locator("#person .pc-tabs button", { hasText: new RegExp("^" + tab + "$") }).click(); await page.waitForTimeout(250);
    const fr = tab === "Body" ? "Full" : tab === "Eyes" || tab === "Brows" ? "Eyes" : "Face";
    await page.locator("#person .pc-focus:not(.pc-look) button", { hasText: fr }).click(); await page.waitForTimeout(1600);
    // context so dependent controls are visible: glasses on for frame/tint, cap on for direction
    if (tab === "Glasses") { await page.locator('#person .pc-row[data-key="glasses"] button[data-v="1"]').click(); await settle(page); }
    if (tab === "Hat") { ok(t("Hat tab in Realistic shows the Stylized-only note and no dead rows"), (await page.locator("#person .pc-pane .pc-real-only").count()) === 1 && (await page.locator("#person .pc-pane .pc-row").count()) === 0); }
    const rows = await page.$$eval("#person .pc-pane .pc-row", (rs) => rs.map((r) => ({ k: r.dataset.key, t: r.className })));
    for (const row of rows) {
      const sel = '#person .pc-row[data-key="' + row.k + '"]';
      if (row.t.includes("slider")) {
        const set = async (v) => { await page.$eval(sel + " input[type=range]", (el, v) => { el.value = String(v); el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); }, v); await settle(page); };
        await set(5); const a = await grab(page); await set(95); const c = await grab(page); const d = diff(a, c);
        ok(t(tab + " / " + row.k + " slider changes Realistic"), d > 40, "changed=" + d); if (d <= 40) dead.push(row.k);
        await set(50);
      } else {
        const btns = await page.$$eval(sel + " button[data-v]", (bs) => bs.map((x) => ({ v: x.dataset.v, dis: x.disabled })));
        const en = btns.filter((x) => !x.dis);
        if (btns.some((x) => x.dis)) ok(t(tab + " / " + row.k + ": disabled choices carry a note"), await page.locator(sel + " .pc-real-note").count() > 0);
        const picks = row.t.includes("swatch") ? [en[0], en[Math.min(en.length - 1, 3)]] : en;
        let prev = null; let minD = 1e9;
        for (const p of picks) { await page.locator(sel + ' button[data-v="' + p.v + '"]').click(); await settle(page); const g = await grab(page); if (prev) minD = Math.min(minD, diff(prev, g)); prev = g; }
        ok(t(tab + " / " + row.k + " (" + picks.length + " options) each option changes Realistic"), minD > 40, "min changed=" + minD); if (minD <= 40) dead.push(row.k);
      }
    }
    await page.screenshot({ path: SH + "tab-" + tab.toLowerCase() + "-" + name + ".png" });
    if (tab === "Glasses") { await page.locator('#person .pc-row[data-key="glasses"] button[data-v="0"]').click(); await settle(page); }
  }
  console.log(name, "dead controls:", dead.join(", ") || "none");
  ok(t("no console or page errors"), errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}
await b.close();
console.log("\nv54: " + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
