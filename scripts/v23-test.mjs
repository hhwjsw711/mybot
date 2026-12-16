// 1.17.0: controls hover faces Broski forward (no emote on hover, clicks still fire and play out, tracking resumes over
// the canvas, drag orbit still works), and the neck stays attached with no slit or seam at extreme poses in every style.
// usage: node scripts/v23-test.mjs [base]
import { chromium, devices } from "playwright-core";
import { POSES, CAMS, neckProbe, release, closeup } from "./_neck.mjs";
const base = process.argv[2] ?? "http://localhost:4198/";
const SH = "/workspace/broski-3d-site-shots/v23-";
let fails = 0, n = 0;
const ok = (name, cond, info = "") => { n++; if (!cond) fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const launch = () => chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const url = (q) => base + (base.includes("?") ? "&" : "?") + q;
const DEG = 180 / Math.PI;
const STYLES = ["broski", "glow", "orb", "clay", "feelings", "joystick"]; // 1.18.1: ASCII removed
const b = await launch();

for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone"; const tag = (s) => vp + ": " + s;
  const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  const st = () => page.evaluate(() => ({ ui: window.broski.uiFaceState(), pose: window.broski.poseState(), g: window.broski.activeGestures(), assist: window.broski.assist, emote: document.body.classList.contains("emote-on"), cam: window.broski.cameraState() }));
  const center = async (sel) => { const r = await page.locator(sel).first().boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  await page.goto(url("style=feelings"), { waitUntil: "networkidle" }); await page.waitForTimeout(1200);
  const style0 = await page.evaluate(() => window.broski.styleId);
  ok(tag("Feelings is still the default style"), style0 === "feelings", style0);
  const vb = await page.locator("#view").boundingBox();
  const head = await page.evaluate(() => window.broski.headBox());
  const trackAt = [vb.x + head.x + head.rx * 3.2, vb.y + head.y - head.ry * 0.3];

  if (!mobile) {
    // ---------- tracking on the canvas ----------
    await page.mouse.move(trackAt[0] - 40, trackAt[1]); await page.mouse.move(trackAt[0], trackAt[1], { steps: 6 }); await page.waitForTimeout(900);
    const t0 = await st();
    ok(tag("cursor tracking works over the canvas (head turns toward the cursor)"), t0.pose.yaw * DEG > 8 && !t0.ui.on, "yaw " + (t0.pose.yaw * DEG).toFixed(1));
    // ---------- hover on each control group: face forward, nothing starts ----------
    const groups = [["right-hand emote pad (Smile)", "#actions [data-gesture=smile]"], ["Emotes button", "#wheelbtn"], ["top bar (Emote with me)", "#emotebtn"], ["top bar (gear)", "#gear"], ["left style rail", "#styles button"], ["bottom panel (Thinking state)", "#staterow [data-state=thinking]"], ["joystick", "#joy"]];
    let first = true;
    for (const [name, sel] of groups) {
      if (sel.startsWith("#staterow") && !(await page.locator(sel).first().isVisible())) { await page.click("#wheelbtn"); await page.waitForTimeout(400); }
      if (!(await page.locator(sel).first().isVisible())) { ok(tag("hover " + name + ": control visible"), false, sel); continue; }
      await page.mouse.move(trackAt[0], trackAt[1], { steps: 3 }); await page.waitForTimeout(700);
      const c = await center(sel);
      await page.mouse.move(c[0], c[1], { steps: 4 });
      if (first) {
        const samples = await page.evaluate(async () => { const o = []; const t = performance.now(); while (performance.now() - t < 420) { o.push([performance.now() - t, window.broski.uiFaceState().w]); await new Promise((r) => setTimeout(r, 30)); } return o; });
        const at = (ms) => (samples.find(([t]) => t >= ms) ?? samples[samples.length - 1])[1];
        ok(tag("hover eases forward with an ease-out, settled by about 300 ms"), at(60) > 0.2 && at(60) < 0.95 && at(330) > 0.97, "w@60ms " + at(60).toFixed(2) + ", w@330ms " + at(330).toFixed(2));
        first = false;
      }
      await page.waitForTimeout(900);
      const h = await st();
      ok(tag("hover " + name + ": faces forward, no emote or state starts"), h.ui.on && Math.abs(h.pose.yaw * DEG) < 4 && Math.abs(h.pose.pitch * DEG) < 6 && h.g.filter((g) => !/blink/i.test(g)).length === 0 && h.assist === null && !h.emote, "yaw " + (h.pose.yaw * DEG).toFixed(1) + " pitch " + (h.pose.pitch * DEG).toFixed(1) + " gestures " + JSON.stringify(h.g) + " assist " + h.assist);
      if (name.startsWith("right")) await page.screenshot({ path: SH + "hover-pad-desktop.png" });
    }
    // ---------- a click on the pad fires the emote and it plays out while the pointer stays ----------
    const sc = await center("#actions [data-gesture=smile]");
    await page.mouse.move(sc[0], sc[1]); await page.waitForTimeout(400);
    await page.mouse.down(); await page.mouse.up();
    const play = await page.evaluate(async () => { const o = []; const t = performance.now(); while (performance.now() - t < 3200) { o.push([performance.now() - t, window.broski.activeGestures().includes("smile"), window.broski.uiFaceState().on]); await new Promise((r) => setTimeout(r, 40)); } return o; });
    const onFor = play.filter((x) => x[1]); const dur = onFor.length ? onFor[onFor.length - 1][0] - onFor[0][0] : 0;
    ok(tag("clicking Smile on the pad starts the emote"), onFor.length > 0 && onFor[0][0] < 200, "first seen at " + (onFor[0]?.[0] ?? -1).toFixed(0) + " ms");
    ok(tag("the clicked emote plays fully while the pointer stays over the controls"), dur > 900 && play.every((x) => x[2]), "played " + dur.toFixed(0) + " ms, held forward the whole time");
    // state click
    await page.click("#staterow [data-state=thinking]");
    await page.waitForTimeout(300);
    const s2 = await st();
    ok(tag("clicking a state in the bottom panel starts it (hover did not)"), s2.assist === "thinking", String(s2.assist));
    
    await page.evaluate(() => window.broski.setAssist(null));
    // ---------- back to the canvas: tracking resumes smoothly ----------
    await page.mouse.move(trackAt[0], trackAt[1], { steps: 8 });
    const back = await page.evaluate(async () => { const o = []; const t = performance.now(); while (performance.now() - t < 1000) { o.push(window.broski.poseState().yaw); await new Promise((r) => setTimeout(r, 30)); } return { o, ui: window.broski.uiFaceState() }; });
    const jumps = back.o.slice(1).map((v, i) => Math.abs(v - back.o[i]) * DEG);
    ok(tag("back over the canvas: tracking resumes"), !back.ui.on && back.o[back.o.length - 1] * DEG > 8, "yaw " + (back.o[back.o.length - 1] * DEG).toFixed(1));
    ok(tag("tracking resumes smoothly (no jump over 6 degrees per 30 ms)"), Math.max(...jumps) < 6, "max step " + Math.max(...jumps).toFixed(2));
    // ---------- drag to orbit still works ----------
    const camA = (await st()).cam.yaw;
    await page.mouse.move(vb.x + vb.width * 0.3, vb.y + vb.height * 0.6); await page.mouse.down(); await page.mouse.move(vb.x + vb.width * 0.5, vb.y + vb.height * 0.6, { steps: 8 }); await page.mouse.up();
    const camB = (await st()).cam.yaw;
    ok(tag("drag on the canvas still orbits the camera"), Math.abs(camB - camA) > 0.5, (camA.toFixed(2) + " -> " + camB.toFixed(2)));
    await page.evaluate(() => window.broski.resetView());
    // ---------- reduced motion: snaps ----------
    const rctx = await b.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" }); const rp = await rctx.newPage();
    await rp.goto(url("style=feelings"), { waitUntil: "networkidle" }); await rp.waitForTimeout(800);
    await rp.mouse.move(trackAt[0], trackAt[1], { steps: 4 }); await rp.waitForTimeout(900);
    const rc = await rp.locator("#actions [data-gesture=smile]").boundingBox();
    await rp.mouse.move(rc.x + rc.width / 2, rc.y + rc.height / 2);
    const snap = await rp.evaluate(async () => { await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return { w: window.broski.uiFaceState().w, yaw: window.broski.poseState().yaw }; });
    ok(tag("prefers-reduced-motion: snaps forward instantly"), snap.w === 1 && Math.abs(snap.yaw * DEG) < 2.5, "w " + snap.w + " yaw " + (snap.yaw * DEG).toFixed(2));
    await rctx.close();
  } else {
    // ---------- iPhone: no hover; taps still work ----------
    await page.mouse.move(...(await center("#actions [data-gesture=smile]"))); await page.waitForTimeout(400);
    const h = await st();
    ok(tag("touch device: a hover never engages the forward hold"), !h.ui.on, JSON.stringify(h.ui));
    await page.tap("#actions [data-gesture=smile]"); await page.waitForTimeout(150);
    const t = await st();
    ok(tag("tapping Smile fires the emote"), t.g.includes("smile") && !t.ui.on, JSON.stringify(t.g));
    await page.tap("#view", { position: { x: vb.width * 0.5, y: vb.height * 0.45 } }); await page.waitForTimeout(150);
    ok(tag("tap on the canvas still smiles"), (await st()).g.includes("smile"));
    await page.screenshot({ path: SH + "tap-iphone.png" });
  }

  // ---------- neck: no slit and no seam at extreme poses in every style ----------
  for (const style of STYLES) {
    await page.goto(url("style=" + style), { waitUntil: "networkidle" }); await page.waitForTimeout(700);
    const rows = [];
    for (const [pn, pose] of Object.entries(POSES)) for (const [cn, cam] of Object.entries(CAMS)) {
      if (mobile && cn !== "front" && cn !== "orbit-3q") continue;
      if (cn !== "front" && !["tilt-up", "tilt-down", "three-quarter", "down-left", "turn-max"].includes(pn)) continue;
      rows.push([pn + "/" + cn, await neckProbe(page, pose, cam)]);
      if (pn === "down-left" && cn === "front") await closeup(page, SH + "neck-" + style + "-down-left-" + vp + ".png");
    }
    await release(page);
    // 1.19.2: with the human neck (0.41 of the head) the jaw overhangs it, so at a tilted three-quarter view a 1 to 2 pixel background wedge sits in the concave corner under the jaw (checked in close-ups, not a slit). A slit is more than 2 px.
    const gaps = rows.filter(([, r]) => r.gaps > 2);
    ok(tag(style + ": neck stays attached, no slit under the jaw (" + rows.length + " poses x cameras)"), gaps.length === 0, gaps.map(([k, r]) => k + ":" + r.gaps).join(" "));
    { // 1.18.1: seam check ran for every style except the removed ASCII
      // seam: colour step across the jaw/neck line must be close to the head's own step over the same distance
      // High camera: the crown hides the neck, so that edge is an occlusion (head in front of neck), not a join; it is covered by
      // the slit check and the screenshots instead. Scale: mean step per channel, 0-255.
      const bad = rows.filter(([k, r]) => !k.endsWith("/high") && r.boundary > 20 && r.seam > Math.max(18, r.headRef * 1.6 + 6));
      const mean = rows.reduce((a, [, r]) => a + r.seam, 0) / rows.length;
      ok(tag(style + ": no colour or shading seam where the neck meets the jaw"), bad.length === 0, "mean step " + mean.toFixed(1) + (bad.length ? " bad " + bad.map(([k, r]) => k + ":" + r.seam + "/" + r.headRef).join(" ") : ""));
    }
  }
  ok(tag("no console errors"), errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}
await b.close();
console.log((fails ? fails + " FAILED" : "ALL PASSED") + " of " + n);
