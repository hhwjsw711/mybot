// 1.16.0 seeded backgrounds: same seed = same background on reload, different seeds differ, ?seed= on load, the gear
// Seed field updates the URL, Random, Clear restores the default, the seed works on every coloured background, colour ease, no console errors.
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4195/";
const SH = "/workspace/broski-3d-site-shots/v22-";
const ids = ["headroom", "aurora", "halftone", "cyc", "contour", "synth", "riso", "warp", "mercury", "rain"];
const results = []; let fails = 0;
const ok = (name, cond, info = "") => { results.push([cond, name]); if (!cond) fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const launch = () => chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const url = (q) => base + (base.includes("?") ? "&" : "?") + q;
// frozen background frame, settled reactions, pixels read straight back from the background canvas
const sample = (page) => page.evaluate(async () => { const l = window.broskiBg.layer; l.fixedTime = 7.3; l.forceE = 0.3; await new Promise((r) => setTimeout(r, 3800)); return { px: l.pixels(32, 20), st: l.seedState(), on: l.on, id: l.def.id }; });
const diff = (a, b) => { let n = 0; for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) n++; return n; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone";
  const b = await launch();
  const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  const tap = (s) => (mobile ? page.tap(s) : page.click(s));
  const panelOpen = () => page.evaluate(() => document.body.classList.contains("panel-open"));
  const tag = (s) => vp + ": " + s;
  const search = () => page.evaluate(() => location.search);

  // ---------- ?seed= on load ----------
  // the caption lives 2.2 s; record every caption the page shows from before its scripts run, so a slow machine cannot miss it between polls
  await page.addInitScript(() => { window.__caps = []; const rec = () => { const bar = document.getElementById("livebar"), t = document.getElementById("livetext"); if (bar && t && !bar.hidden && t.textContent) { const c = window.__caps; if (c[c.length - 1] !== t.textContent) c.push(t.textContent); } }; new MutationObserver(rec).observe(document, { subtree: true, childList: true, attributes: true, characterData: true }); });
  await page.goto(url("seed=wayne&bgq=1"), { waitUntil: "networkidle" }); await page.waitForTimeout(800);
  const seenCap = await page.evaluate(() => window.__caps.find((c) => c.startsWith("Background:")) ?? null);
  const load = await page.evaluate(() => ({ st: window.broskiBg.layer.seedState(), on: window.broskiBg.layer.on, style: window.broski.styleId, field: document.getElementById("bgseed").value, stat: document.getElementById("seedstat").textContent, cap: document.getElementById("livebar").hidden ? null : document.getElementById("livetext").textContent }));
  ok(tag("?seed=wayne on load applies the seed"), load.st.seed === "wayne" && load.st.k === 1, JSON.stringify({ seed: load.st.seed, k: load.st.k, harmony: load.st.harmony }));
  ok(tag("?seed= turns the background on (it is off by default) and keeps Feelings as the default style"), load.on && load.style === "feelings", JSON.stringify({ on: load.on, style: load.style }));
  ok(tag("the settings field and status show the seed"), load.field === "wayne" && load.stat === "Background: wayne", JSON.stringify({ field: load.field, stat: load.stat }));
  ok(tag("caption confirms the seed: Background: wayne"), seenCap === "Background: wayne", String(seenCap));
  const w1 = await sample(page);
  await page.screenshot({ path: SH + "seed-wayne-" + vp + ".png" });

  // ---------- same seed across reloads ----------
  await page.reload({ waitUntil: "networkidle" }); await page.waitForTimeout(800);
  const w2 = await sample(page);
  await page.reload({ waitUntil: "networkidle" }); await page.waitForTimeout(800);
  const w3 = await sample(page);
  ok(tag("same seed: uniform values identical across two reloads"), same(w1.st.cols, w2.st.cols) && same(w2.st.cols, w3.st.cols) && same(w1.st.layout, w3.st.layout), JSON.stringify(w1.st.cols.map((v) => +v.toFixed(3))));
  ok(tag("same seed: background pixels identical across two reloads"), diff(w1.px, w2.px) === 0 && diff(w2.px, w3.px) === 0, "diffs " + diff(w1.px, w2.px) + ", " + diff(w2.px, w3.px) + " of " + w1.px.length);

  // ---------- different seeds ----------
  await page.goto(url("seed=andrea&bgq=1"), { waitUntil: "networkidle" }); await page.waitForTimeout(800);
  const a1 = await sample(page);
  await page.screenshot({ path: SH + "seed-andrea-" + vp + ".png" });
  ok(tag("different seed (andrea): different palette and layout uniforms"), !same(a1.st.cols, w1.st.cols) && !same(a1.st.layout, w1.st.layout) && a1.st.hash !== w1.st.hash, JSON.stringify({ wayne: w1.st.harmony, andrea: a1.st.harmony }));
  ok(tag("different seed (andrea): different background pixels"), diff(a1.px, w1.px) > w1.px.length * 0.2, diff(a1.px, w1.px) + " of " + w1.px.length + " differ");
  await page.goto(url("seed=" + encodeURIComponent("Wayne ") + "&bgq=1"), { waitUntil: "networkidle" }); await page.waitForTimeout(600);
  const trimmed = await page.evaluate(() => window.broskiBg.layer.seedState());
  ok(tag("seed is trimmed; 'Wayne ' and 'wayne' are different seeds (case matters)"), trimmed.seed === "Wayne" && trimmed.hash !== w1.st.hash);

  // ---------- field in the gear updates the URL ----------
  await page.goto(url("bg=synth&bgq=1&style=glow"), { waitUntil: "networkidle" }); await page.waitForTimeout(800);
  const d0 = await sample(page);
  ok(tag("no seed: default background (seed mix 0)"), d0.st.seed === "" && d0.st.k === 0 && d0.id === "synth");
  if (!(await panelOpen())) { await tap("#gear"); await page.waitForTimeout(400); }
  await page.locator("#bgseed").scrollIntoViewIfNeeded();
  await tap("#bgseed"); await page.keyboard.type("Broski fan", { delay: 30 }); await page.waitForTimeout(900);
  const typed = await page.evaluate(() => ({ st: window.broskiBg.layer.seedState(), stat: document.getElementById("seedstat").textContent, clearDis: document.getElementById("bgseedclear").disabled }));
  const s1 = await search();
  ok(tag("typing a seed in the gear field applies it"), typed.st.seed === "Broski fan" && typed.stat === "Background: Broski fan" && !typed.clearDis, JSON.stringify(typed.stat));
  ok(tag("typing a seed updates the URL with ?seed= (other params kept)"), new URLSearchParams(s1).get("seed") === "Broski fan" && new URLSearchParams(s1).get("bg") === "synth" && new URLSearchParams(s1).get("style") === "glow", s1);
  await page.screenshot({ path: SH + "seed-field-" + vp + ".png" });
  await page.waitForTimeout(600);
  const typedPx = await sample(page);
  await page.goto(url("bg=synth&bgq=1&style=glow&seed=Broski%20fan"), { waitUntil: "networkidle" }); await page.waitForTimeout(800);
  const linkPx = await sample(page);
  ok(tag("the shared link reproduces the same background pixels"), diff(typedPx.px, linkPx.px) === 0 && same(typedPx.st.cols, linkPx.st.cols), "diff " + diff(typedPx.px, linkPx.px));

  // colour ease on seed change (motion allowed)
  const ease = await page.evaluate(async () => { const l = window.broskiBg.layer; const from = l.seedState().cols.slice(); window.broskiBg.applySeed("sunset", { caption: false }); const to = l.seedState().target.slice(1, 13); const mid = []; const t0 = performance.now(); while (performance.now() - t0 < 600) { mid.push(l.seedState().cols.slice()); await new Promise((r) => setTimeout(r, 16)); } const between = mid.filter((c) => JSON.stringify(c) !== JSON.stringify(from) && JSON.stringify(c) !== JSON.stringify(to)).length; return { between, end: l.seedState(), moved: JSON.stringify(from) !== JSON.stringify(to) }; });
  ok(tag("changing the seed eases the colours (intermediate values, done within ~300 ms + frames)"), ease.moved && ease.between >= 2 && !ease.end.lerping && ease.end.seed === "sunset", "in-between colour samples " + ease.between);

  // Random
  if (!(await panelOpen())) { await tap("#gear"); await page.waitForTimeout(400); }
  const beforeR = await page.evaluate(() => window.broskiBg.layer.seed);
  await tap("#bgseedrand"); await page.waitForTimeout(500);
  const rnd = await page.evaluate(() => ({ seed: window.broskiBg.layer.seed, field: document.getElementById("bgseed").value }));
  ok(tag("Random picks a new seed, fills the field and the URL"), rnd.seed !== "" && rnd.seed !== beforeR && rnd.field === rnd.seed && new URLSearchParams(await search()).get("seed") === rnd.seed, JSON.stringify(rnd));

  // Clear restores the default
  await tap("#bgseedclear"); await page.waitForTimeout(900);
  const cl = await page.evaluate(() => ({ st: window.broskiBg.layer.seedState(), field: document.getElementById("bgseed").value, stat: document.getElementById("seedstat").textContent, dis: document.getElementById("bgseedclear").disabled, cap: document.getElementById("livebar").hidden ? null : document.getElementById("livetext").textContent }));
  const s2 = await search();
  ok(tag("Clear removes the seed (mix back to 0), empties the field, disables itself"), cl.st.seed === "" && cl.st.k === 0 && cl.field === "" && cl.dis && cl.stat === "No seed. Default background.", JSON.stringify({ seed: cl.st.seed, k: cl.st.k, stat: cl.stat }));
  ok(tag("Clear removes ?seed= from the URL and keeps the other params"), !new URLSearchParams(s2).has("seed") && new URLSearchParams(s2).get("bg") === "synth", s2);
  if (!(await panelOpen())) { await tap("#gear"); await page.waitForTimeout(300); }
  const d1 = await sample(page);
  ok(tag("Clear restores the default background pixels"), diff(d0.px, d1.px) === 0, "diff " + diff(d0.px, d1.px));

  // emptying the field also clears
  if (!(await panelOpen())) { await tap("#gear"); await page.waitForTimeout(300); } await tap("#bgseed"); await page.keyboard.type("maple", { delay: 30 }); await page.keyboard.press("Enter"); await page.waitForTimeout(500);
  const ent = await page.evaluate(() => window.broskiBg.layer.seed);
  if (!(await panelOpen())) { await tap("#gear"); await page.waitForTimeout(300); } await tap("#bgseed"); await page.keyboard.press(mobile ? "Backspace" : "Control+A"); if (!mobile) await page.keyboard.press("Backspace"); for (let i = 0; i < 6; i++) await page.keyboard.press("Backspace"); await page.keyboard.press("Enter"); await page.waitForTimeout(700);
  const emp = await page.evaluate(() => window.broskiBg.layer.seed);
  ok(tag("Enter applies a typed seed; emptying the field clears it"), ent === "maple" && emp === "", JSON.stringify({ ent, emp }));
  if (!(await panelOpen())) { await tap("#gear"); await page.waitForTimeout(300); }

  // ---------- every coloured background changes with the seed; Chroma Key stays a clean key ----------
  for (const id of ids) {
    await page.goto(url("bg=" + id + "&bgq=1"), { waitUntil: "networkidle" }); await page.waitForTimeout(700);
    const off = await sample(page);
    await page.goto(url("bg=" + id + "&bgq=1&seed=wayne"), { waitUntil: "networkidle" }); await page.waitForTimeout(700);
    const on = await sample(page);
    ok(tag("seed changes " + id), diff(off.px, on.px) > off.px.length * 0.1, diff(off.px, on.px) + " of " + off.px.length + " differ");
    if (vp === "desktop") await page.screenshot({ path: SH + "bg-" + id + "-wayne-desktop.png" });
  }
  await page.goto(url("bg=chroma&bgq=1"), { waitUntil: "networkidle" }); await page.waitForTimeout(700); const ch0 = await sample(page);
  await page.goto(url("bg=chroma&bgq=1&seed=wayne"), { waitUntil: "networkidle" }); await page.waitForTimeout(700); const ch1 = await sample(page);
  const stat = await page.evaluate(() => document.getElementById("seedstat").textContent);
  ok(tag("Chroma Key keeps its exact key colour with a seed, and the status says so"), diff(ch0.px, ch1.px) === 0 && /Chroma Key keeps its key colour/.test(stat), JSON.stringify(stat));

  // ---------- reduced motion: no ease ----------
  const ctx2 = await b.newContext({ ...(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } }), reducedMotion: "reduce" });
  const p2 = await ctx2.newPage(); p2.on("pageerror", (e) => errs.push(e.message));
  await p2.goto(url("bg=aurora&bgq=1"), { waitUntil: "networkidle" }); await p2.waitForTimeout(700);
  const rm = await p2.evaluate(() => { window.broskiBg.applySeed("wayne", { caption: false }); const s = window.broskiBg.layer.seedState(); return { k: s.k, lerping: s.lerping }; });
  ok(tag("prefers-reduced-motion: the seed applies instantly, no ease"), rm.k === 1 && !rm.lerping, JSON.stringify(rm));
  await ctx2.close();

  ok(tag("no console or page errors"), errs.length === 0, JSON.stringify(errs.slice(0, 4)));
  await ctx.close(); await b.close();
}
console.log("\n" + (fails ? fails + " FAILED" : "ALL PASSED") + " of " + results.length);
process.exit(fails ? 1 : 0);
