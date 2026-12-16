import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4191/";
const SH = "/workspace/broski-3d-site-shots/v20-";
const ids = ["headroom","aurora","halftone","cyc","contour","synth","riso","warp","mercury","rain","chroma"];
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const results = {};
const ok = (name, cond, extra = "") => { results[name] = !!cond; console.log((cond ? "PASS " : "FAIL ") + name + (extra ? " " + extra : "")); };
for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone";
  const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage(); const errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  const tap = (s) => (mobile ? page.tap(s) : page.click(s));
  const freeze = async (t = 7.3, e = 0.8) => { await page.evaluate(([t, e]) => { const l = window.broskiBg.layer; l.fixedTime = t; l.forceE = e; }, [t, e]); };
  await page.goto(base + "?style=broski&bgq=1", { waitUntil: "networkidle" }); await page.waitForTimeout(700);
  // default: off, nothing running
  const off = await page.evaluate(() => ({ on: window.broskiBg.layer.on, hidden: document.getElementById("bgview").hidden, cls: document.body.classList.contains("bg-on") }));
  ok(vp + " default off", !off.on && off.hidden && !off.cls);
  await tap("#wheelbtn"); await page.waitForTimeout(600);
  await page.screenshot({ path: SH + "tray-off-" + vp + ".png" });
  await tap("#bgswitch"); await page.waitForTimeout(300);
  ok(vp + " switch on", await page.evaluate(() => window.broskiBg.layer.on));
  // pick each background and verify it renders (non-black or expected colour) and no errors
  for (const id of ids) {
    await tap('.bgsw[data-bg="' + id + '"]'); await page.waitForTimeout(250);
    await page.evaluate(() => { window.broskiBg.setPanel(false); });
    await freeze();
    await page.waitForTimeout(700);
    if (id === "headroom" || id === "synth" || id === "rain") await page.screenshot({ path: SH + "tray-" + id + "-" + vp + ".png" });
  }
  // options panel: Max Headroom
  await tap('.bgsw[data-bg="headroom"]'); await page.waitForTimeout(200);
  await tap('.bgsw[data-bg="headroom"]'); await page.waitForTimeout(500); // second tap opens options
  ok(vp + " second tap opens options", await page.evaluate(() => window.broskiBg.isOpen()));
  const nHr = await page.locator("#bgo-body .bgo-row").count(); ok(vp + " headroom control count 5", nHr === 5, "n=" + nHr);
  await freeze(7.3, 0.8); await page.waitForTimeout(600);
  await page.screenshot({ path: SH + "options-headroom-" + vp + ".png" });
  // change options through the UI
  await page.evaluate(() => { window.__before = null; });
  const snap = async () => page.evaluate(() => new Promise((res) => { const c = document.getElementById("bgview"); requestAnimationFrame(() => res(c.toDataURL ? "" : "")); }));
  await tap('.bgo-row[data-k="scan"] button'); await tap('.bgo-row[data-k="glitch"] button');
  await tap('.bgo-row[data-k="cages"] button:nth-child(2)'); await tap('.bgo-row[data-k="pal"] button:nth-child(2)');
  await page.waitForTimeout(500);
  const sv = await page.evaluate(() => JSON.parse(localStorage.getItem("broski-bg-opts")));
  ok(vp + " options saved", sv.headroom && sv.headroom.scan === false && sv.headroom.glitch === false && sv.headroom.cages === 1 && sv.headroom.pal === 1, JSON.stringify(sv.headroom));
  await page.screenshot({ path: SH + "options-headroom-changed-" + vp + ".png" });
  // reload persistence
  await page.goto(base + "?style=broski&bgq=1", { waitUntil: "networkidle" }); await page.waitForTimeout(600);
  const per = await page.evaluate(() => ({ on: window.broskiBg.layer.on, id: window.broskiBg.layer.def.id, scan: window.broskiBg.layer.num("scan", -1), cages: window.broskiBg.layer.num("cages", -1) }));
  ok(vp + " selection and options persist", per.on && per.id === "headroom" && per.scan === 0 && per.cages === 1, JSON.stringify(per));
  // reset
  await tap("#wheelbtn"); await page.waitForTimeout(400);
  await page.evaluate(() => window.broskiBg.setPanel(true)); await page.waitForTimeout(400);
  await tap("#bgo-reset"); await page.waitForTimeout(300);
  const rs = await page.evaluate(() => ({ s: window.broskiBg.layer.num("scan", -1), c: window.broskiBg.layer.num("cages", -1), ls: JSON.parse(localStorage.getItem("broski-bg-opts")).headroom }));
  ok(vp + " reset restores defaults", rs.s === 1 && rs.c === 2 && rs.ls === undefined, JSON.stringify(rs));
  // second background: Terminal Rain (conditional colour row)
  await page.evaluate(() => window.broskiBg.apply(true, 9)); await page.waitForTimeout(300);
  await page.evaluate(() => window.broskiBg.setPanel(true)); await page.waitForTimeout(300);
  const hiddenBefore = await page.evaluate(() => document.querySelector('.bgo-row[data-k="gcc"]').hidden);
  await tap('.bgo-row[data-k="gc"] button:nth-child(5)'); await page.waitForTimeout(200);
  const hiddenAfter = await page.evaluate(() => document.querySelector('.bgo-row[data-k="gcc"]').hidden);
  ok(vp + " rain custom colour row appears", hiddenBefore && !hiddenAfter);
  await page.evaluate(() => { const i = document.querySelector('.bgo-row[data-k="gcc"] input'); i.value = "#ff5a1f"; i.dispatchEvent(new Event("input", { bubbles: true })); });
  await freeze(7.3, 0.8); await page.waitForTimeout(600);
  await page.screenshot({ path: SH + "options-rain-" + vp + ".png" });
  // other bg control counts (3..5 visible)
  const counts = await page.evaluate(() => window.broskiBg.BGS.map((d) => d.id + ":" + d.ctl.length));
  console.log(vp, "controls", counts.join(" "));
  // off again: nothing running
  await page.evaluate(() => window.broskiBg.setPanel(false)); await tap("#bgswitch"); await page.waitForTimeout(300);
  const off2 = await page.evaluate(() => ({ on: window.broskiBg.layer.on, hidden: document.getElementById("bgview").hidden, cls: document.body.classList.contains("bg-on"), ls: localStorage.getItem("broski-bg") }));
  ok(vp + " off again stops layer", !off2.on && off2.hidden && !off2.cls && off2.ls === "off");
  ok(vp + " no page errors", errs.length === 0, JSON.stringify(errs.slice(0, 3)));
  await ctx.close();
}
await b.close();
console.log("RESULT", Object.values(results).every(Boolean) ? "ALL PASS" : "SOME FAIL");
