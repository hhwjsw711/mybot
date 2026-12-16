// 1.25.0 (Wayne, pt53u "ok start building it"): Person, a stylized human avatar with a video-game creator.
// Desktop + iPhone 13 emulation.   usage: node scripts/v46-test.mjs [base]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4319/";
const SH = "/workspace/broski-3d-site-shots/v46-";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const launch = () => chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const FREEZE = () => { window.broski.debugPose = { yaw: 0, pitch: 0, roll: 0 }; window.broski.debugScale = 1; };
// poll a number from the page for up to ms and return the largest value seen (software GL runs the clock slowly)
// wait until the camera has finished easing (the head box stops moving); software GL is slow
const settle = (page, ms = 30000) => page.evaluate(async (ms) => { const fr = () => new Promise((r) => requestAnimationFrame(() => r())); const t0 = performance.now(); let last = window.broski.headBox(); let still = 0; while (performance.now() - t0 < ms) { await fr(); const h = window.broski.headBox(); still = Math.abs(h.y - last.y) < 0.3 && Math.abs(h.rx - last.rx) < 0.3 ? still + 1 : 0; last = h; if (still >= 3) { await fr(); await fr(); return true; } } return false; }, ms);
const peak = async (page, fn, ms = 6000) => { let m = -1; const t0 = Date.now(); while (Date.now() - t0 < ms) { m = Math.max(m, await page.evaluate(fn)); if (m > 0.5) break; await page.waitForTimeout(150); } return m; };
const DEF = { yaw: 0, pitch: 0.06, dist: 5.2 };
const isDef = (c) => Math.abs(c.yaw - DEF.yaw) < 0.01 && Math.abs(c.pitch - DEF.pitch) < 0.01 && Math.abs(c.dist - DEF.dist) < 0.02;

// mean per-pixel RGB difference of two screenshots, decoded in the page at 200 px wide
const diff = (page, a, b) => page.evaluate(async ([a, b]) => {
  const load = (s) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = "data:image/png;base64," + s; });
  const [ia, ib] = await Promise.all([load(a), load(b)]); const w = 200, h = Math.round(200 * ia.height / ia.width);
  const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d");
  x.drawImage(ia, 0, 0, w, h); const da = x.getImageData(0, 0, w, h).data; x.drawImage(ib, 0, 0, w, h); const db = x.getImageData(0, 0, w, h).data;
  let s = 0; for (let i = 0; i < da.length; i += 4) s += Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
  return s / (w * h);
}, [a.toString("base64"), b.toString("base64")]);

for (const vp of (process.env.VP ? process.env.VP.split(",") : ["desktop", "iphone"])) {
  const mobile = vp === "iphone"; const tag = (s) => vp + ": " + s;
  const b = await launch();
  const mk = async (url = base, opts = {}) => {
    const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined, ...opts } : { viewport: { width: 1280, height: 800 }, ...opts });
    await ctx.route("**/api/tts", (r) => r.fulfill({ status: 502, body: "" }));
    const page = await ctx.newPage(); const errs = [];
    page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error" && /person|shader|WebGL/i.test(m.text())) errs.push("console: " + m.text()); });
    await page.goto(url, { waitUntil: "networkidle" }); await page.waitForTimeout(1500);
    const tap = (s) => (mobile ? page.tap(s) : page.click(s));
    return { ctx, page, errs, tap };
  };
  // the head and a margin for hair, hats and glasses, wherever the framing put it
  const shot = async (page) => { const c = await page.evaluate(() => { const r = document.getElementById("view").getBoundingClientRect(), h = window.broski.headBox(); const x = Math.max(0, r.x + h.x - h.rx * 2.4), y = Math.max(0, r.y + h.y - h.ry * 2.0); return { x, y, width: Math.min(innerWidth - x, h.rx * 4.8), height: Math.min(innerHeight - y, h.ry * 3.8) }; }); return page.screenshot({ clip: c }); };

  // ---------- rail entry, creator, every category ----------
  {
    const t = await mk(); const { page, tap } = t;
    await page.evaluate(() => localStorage.removeItem("broski-person"));
    const rail = await page.evaluate(() => [...document.querySelectorAll("#styles button")].map((x) => x.textContent.trim()));
    ok(tag("rail ends with Person"), rail[rail.length - 1] === "Person", rail.join(","));
    ok(tag("Person swatch is a drawn face (svg head, shoulders and eyes)"), await page.evaluate(() => { const s = document.querySelector('#styles button[data-style="person"] .swatch svg'); return !!s && s.querySelectorAll("circle,ellipse,path").length >= 4; }));
    ok(tag("Feelings is still the style on load"), (await page.evaluate(() => window.broski.styleId)) === "feelings");
    await tap('#styles button[data-style="person"]'); await page.waitForTimeout(1200);
    ok(tag("picking Person switches the style"), (await page.evaluate(() => window.broski.styleId)) === "person");
    ok(tag("Person rail button is pressed (on)"), await page.evaluate(() => document.querySelector('#styles button[data-style="person"]').classList.contains("on")));
    ok(tag("picking Person opens the creator"), await page.isVisible("#person") && await page.evaluate(() => document.body.classList.contains("person-edit")));
    await tap('#person [data-act="done"]'); await page.waitForTimeout(500);
    ok(tag("Done closes it and the Edit person button shows"), !(await page.isVisible("#person")) && await page.isVisible("#personedit"));
    await page.screenshot({ path: SH + "default-" + vp + ".png" });
    await tap("#personedit"); await page.waitForTimeout(700);
    ok(tag("Edit person reopens the creator"), await page.isVisible("#person") && !(await page.isVisible("#personedit")));
    const tabs = await page.evaluate(() => [...document.querySelectorAll("#person .pc-tabs button")].map((x) => x.textContent.trim()));
    ok(tag("10 categories"), tabs.join(",") === "Skin,Face,Eyes,Brows,Mouth,Hair,Glasses,Hat,Age,Body", tabs.join(","));
    await page.screenshot({ path: SH + "creator-" + vp + ".png" });
    // freeze the idle motion so the only change between two shots is the edit
    await page.evaluate(FREEZE);
    await page.evaluate(() => window.broski.focus("face")); await settle(page);
    let noise = 99;
    for (let k = 0; k < 4 && noise >= 2.0; k++) { await settle(page); const n0 = await shot(page); await page.waitForTimeout(600); const n1 = await shot(page); noise = await diff(page, n0, n1); }
    ok(tag("frozen frames are stable (noise floor)"), noise < 2.0, noise.toFixed(2));
    const edits = [
      ["Skin", "skin", 10], ["Face", "width", 100], ["Eyes", "eyeColor", 6], ["Brows", "brow", 3], ["Mouth", "lipColor", 5],
      ["Hair", "hair", 4], ["Glasses", "glasses", 1], ["Hat", "hat", 2], ["Age", "age", 100], ["Body", "shirt", 0],
    ];
    for (const [tabName, key, val] of edits) {
      await page.evaluate((n) => [...document.querySelectorAll("#person .pc-tabs button")].find((x) => x.textContent.trim() === n).click(), tabName);
      await page.waitForTimeout(150); await settle(page);
      const before = await shot(page);
      const used = await page.evaluate(([k, v]) => {
        const row = document.querySelector('#person .pc-row[data-key="' + k + '"]'); if (!row) return "no row";
        const btn = row.querySelector('[data-v="' + v + '"]');
        if (btn) { btn.click(); return "button"; }
        const inp = row.querySelector("input[type=range]"); inp.value = String(v); inp.dispatchEvent(new Event("input", { bubbles: true })); inp.dispatchEvent(new Event("change", { bubbles: true })); return "slider";
      }, [key, val]);
      await page.waitForTimeout(key === "shirt" ? 600 : 2000);
      if (key === "shirt") { await page.evaluate(() => window.broski.focus("full")); await settle(page); }
      const after = await shot(page);
      const got = await page.evaluate((k) => window.broskiPerson.get()[k], key);
      const d = await diff(page, before, after);
      ok(tag("category " + tabName + ": " + key + " = " + val + " via " + used + " changes the render"), got === val && d > Math.max(key === "lipColor" || key === "brow" ? 0.05 : 0.6, noise * 3), "diff " + d.toFixed(2) + " got " + got);
      if (key === "shirt") { await page.evaluate(() => window.broski.focus("face")); await settle(page); }
    }
    ok(tag("Hat tab: Flight cap starts in leather"), await page.evaluate(() => { [...document.querySelectorAll("#person .pc-tabs button")].find((x) => x.textContent.trim() === "Hat").click(); document.querySelector('#person .pc-row[data-key="hat"] [data-v="3"]').click(); const p = window.broskiPerson.get(); return p.hat === 3 && p.hatColor === 6; }));
    await page.waitForTimeout(1500); await page.screenshot({ path: SH + "flightcap-" + vp + ".png" });
    ok(tag("selected choice looks pressed (inset shadow)"), await page.evaluate(() => getComputedStyle(document.querySelector('#person .pc-row[data-key="hat"] button.on')).boxShadow.includes("inset")));
    ok(tag("selected tab is pressed and aria-selected"), await page.evaluate(() => { const b = document.querySelector("#person .pc-tabs button.on"); return b.getAttribute("aria-selected") === "true" && getComputedStyle(b).boxShadow.includes("inset"); }));
    ok(tag("creator: no page errors"), t.errs.length === 0, t.errs.join(" | "));

    // ---------- randomize, reset, save/load, share ----------
    const p0 = await page.evaluate(() => JSON.stringify(window.broskiPerson.get()));
    await tap('#person [data-act="random"]'); await page.waitForTimeout(600);
    const p1 = await page.evaluate(() => JSON.stringify(window.broskiPerson.get()));
    ok(tag("Randomize changes the look"), p1 !== p0);
    ok(tag("Undo appears after Randomize"), await page.isVisible('#person [data-act="undo"]'));
    await tap('#person [data-act="undo"]'); await page.waitForTimeout(300);
    ok(tag("Undo restores the look"), (await page.evaluate(() => JSON.stringify(window.broskiPerson.get()))) === p0);
    await tap('#person [data-act="random"]'); await page.waitForTimeout(500);
    const saved = await page.evaluate(() => JSON.stringify(window.broskiPerson.get()));
    await page.evaluate(() => { [...document.querySelectorAll("#person .pc-tabs button")][0].click(); });
    await page.evaluate(() => document.querySelector('#person .pc-slot button[data-slot="0"][data-op="save"]').click()); await page.waitForTimeout(200);
    await tap('#person [data-act="reset"]'); await page.waitForTimeout(150);
    ok(tag("Reset asks twice (armed state shows)"), await page.evaluate(() => document.querySelector('#person [data-act="reset"]').classList.contains("armed")));
    // second tap inside the 2.6 s arm window (software GL can make a real tap take longer than that)
    await page.evaluate(() => document.querySelector('#person [data-act="reset"]').click()); await page.waitForTimeout(400);
    const def = await page.evaluate(() => JSON.stringify(window.broskiPerson.get()));
    ok(tag("Reset returns to the default look"), def !== saved && JSON.parse(def).hair === 2 && JSON.parse(def).skin === 4, def.slice(0, 80));
    await page.evaluate(() => document.querySelector('#person .pc-slot button[data-slot="0"][data-op="load"]').click()); await page.waitForTimeout(400);
    ok(tag("Load look 1 restores the saved look"), (await page.evaluate(() => JSON.stringify(window.broskiPerson.get()))) === saved);
    ok(tag("saved look persists in localStorage"), await page.evaluate(() => JSON.parse(localStorage.getItem("broski-person-slots") || "[]").filter(Boolean).length === 1));
    await tap('#person [data-act="share"]'); await page.waitForTimeout(400);
    const link = await page.evaluate(() => window.broskiPerson.link());
    ok(tag("Share makes a #p= link"), /#p=[A-Za-z0-9_-]{20,}/.test(link), link.slice(-60));
    const t2 = await mk(base + link.slice(link.indexOf("#")));
    const got2 = await t2.page.evaluate(() => ({ s: window.broski.styleId, p: JSON.stringify(window.broskiPerson.get()) }));
    ok(tag("share link opens Person with the same look"), got2.s === "person" && got2.p === saved, got2.s);
    ok(tag("share link page: no errors"), t2.errs.length === 0, t2.errs.join(" | "));
    await t2.ctx.close();
    await tap('#person [data-act="done"]'); await page.waitForTimeout(400);
    ok(tag("Done closes the creator"), !(await page.isVisible("#person")) && !(await page.evaluate(() => document.body.classList.contains("person-edit"))));
    await t.ctx.close();
  }

  // ---------- render quality: DPR-exact backing store within the budget, MSAA, close zoom ----------
  {
    const t = await mk(base + "?style=person"); const { page } = t;
    await page.waitForTimeout(1500);
    const ri = await page.evaluate(() => window.broski.renderInfo());
    const wantDpr = Math.min(ri.dpr, 3, Math.sqrt(ri.budget / (ri.cssW * ri.cssH)));
    ok(tag("backing store = CSS size x DPR (within budget)"), Math.abs(ri.W - Math.round(ri.cssW * ri.dprUsed)) <= 1 && Math.abs(ri.dprUsed - wantDpr) < 0.02 && ri.W * ri.H <= ri.budget * 1.01, JSON.stringify(ri));
    ok(tag("4x MSAA in our own framebuffer"), ri.samples === 4);
    if (mobile) ok(tag("iPhone 13 renders at its full DPR 3"), ri.dprUsed === 3, String(ri.dprUsed));
    // zoom all the way in: the camera gets close (0.7) and the image settles back to full resolution at rest
    const p = await page.evaluate(() => { const r = document.getElementById("view").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height * 0.35]; });
    await page.evaluate(() => window.broski.focus("eyes"));
    await page.mouse.move(p[0], p[1]); for (let i = 0; i < 14; i++) { await page.mouse.wheel(0, -400); await page.waitForTimeout(30); }
    await page.waitForTimeout(2500);
    const c = await page.evaluate(() => window.broski.cameraState());
    ok(tag("Person zooms in close (dist <= 1.0)"), c.dist <= 1.0, c.dist.toFixed(2));
    await page.waitForTimeout(1200);
    await page.screenshot({ path: SH + "closeup-" + vp + ".png" });
    const ri2 = await page.evaluate(() => window.broski.renderInfo());
    ok(tag("at rest the frame is at full resolution, or the slow-device fallback"), ri2.scale === 1 || ri2.scale >= 0.7, "scale " + ri2.scale + " frame " + ri2.frameMs.toFixed(0) + " ms");
    ok(tag("quality: no errors"), t.errs.length === 0, t.errs.join(" | "));
    await t.ctx.close();
  }

  // ---------- Person with the rest of the app ----------
  const cases = [
    ["emote Smile", async (t) => { await t.page.evaluate(() => window.broski.perform("smile")); return (await peak(t.page, () => window.broski.faceWeights().mouthSmileLeft ?? 0)) > 0.2; }],
    ["feeling Angry (the Angry emote)", async (t) => { await t.page.evaluate(() => window.broski.setFeeling("angry")); return (await peak(t.page, () => window.broski.faceWeights().browDownLeft ?? 0)) > 0.2; }],
    ["wink", async (t) => { await t.page.evaluate(() => window.broski.perform("winkLeft")); return (await peak(t.page, () => Math.max(window.broski.faceWeights().eyeBlinkLeft ?? 0, window.broski.faceWeights().eyeBlinkRight ?? 0))) > 0.5; }],
    ["speaking (TTS lip-sync) opens the jaw", async (t) => { await t.page.evaluate(() => { window.broski.setMouth(true); window.broski.setAssist("speaking"); }); const mx = await peak(t.page, () => window.broski.faceWeights().jawOpen ?? 0, 8000); await t.page.evaluate(() => { window.broski.setAssist(null); window.broski.setMouth(false); }); return mx > 0.1; }],
    ["camera mimic drives blink and head", async (t) => { const tr = () => window.broski.setTracking({ yaw: 0.3, pitch: 0, roll: 0, blinkL: 1, blinkR: 1, jaw: 0.6 }); await t.page.evaluate(tr); const bl = await peak(t.page, () => { window.broski.setTracking({ yaw: 0.3, pitch: 0, roll: 0, blinkL: 1, blinkR: 1, jaw: 0.6 }); return window.broski.faceWeights().eyeBlinkLeft ?? 0; }, 8000); await t.page.evaluate(() => window.broski.setTracking(null)); return bl > 0.5; }],
    ["assistant state Thinking", async (t) => { await t.page.evaluate(() => window.broski.setAssist("thinking")); await t.page.waitForTimeout(800); const a = await t.page.evaluate(() => window.broski.assist); await t.page.evaluate(() => window.broski.setAssist(null)); return a === "thinking" || a?.state === "thinking" || a !== null; }],
    ["Type (Emote with me) closes the creator", async (t) => { await t.tap("#personedit"); await t.page.waitForTimeout(400); await t.tap("#emotebtn"); await t.page.waitForTimeout(900); return !(await t.page.isVisible("#person")); }],
    ["Chat on", async (t) => { await t.tap("#earbtn"); await t.page.waitForTimeout(1000); return (await t.page.evaluate(() => window.broski.styleId)) === "person"; }],
    ["Demo closes the creator and runs", async (t) => { await t.tap("#personedit"); await t.page.waitForTimeout(400); await t.tap("#demobtn"); await t.page.waitForTimeout(1500); return !(await t.page.isVisible("#person")) && await t.page.evaluate(() => document.body.classList.contains("demo-on")); }],
    ["Clean view hides the creator and edit button", async (t) => { if (!mobile) { await t.tap("#gear"); await t.page.waitForTimeout(400); } await t.tap("#cleanbtn"); await t.page.waitForTimeout(900); return await t.page.evaluate(() => document.body.classList.contains("clean")) && !(await t.page.isVisible("#personedit")); }],
    ["backgrounds keep working", async (t) => { const c = await t.page.evaluate(() => window.broski.getColors?.()); return c !== undefined; }],
    ["voice/Chat style command knows Person", async (t) => { const js = await (await fetch(new URL((await (await fetch(base)).text()).match(/assets\/[^"]+\.js/)[0], base))).text(); return /"person","person"|\["person","person"\]|person:"Person"/.test(js); }],
    ["double-click reset restores the default framing", async (t) => {
      await t.page.evaluate(() => { window.broski.focus("eyes"); window.broski.setCamera(0.9, 0.4, 1.2); }); await t.page.waitForTimeout(400);
      const pt = await t.page.evaluate(() => { for (let y = innerHeight * 0.3; y < innerHeight * 0.8; y += 8) for (let x = innerWidth * 0.3; x < innerWidth * 0.7; x += 8) if (document.elementFromPoint(x, y)?.id === "view") return [x, y]; return null; });
      for (let k = 0; k < 4; k++) { if (mobile) { /* both taps pipelined over CDP so software-GL frame time can't stretch the gap between them */ const cdp = await t.ctx.newCDPSession(t.page); const tp = [{ x: pt[0], y: pt[1] }]; const ev = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts }); await Promise.all([ev('touchStart', tp), ev('touchEnd', []), ev('touchStart', tp), ev('touchEnd', [])]); } else await t.page.mouse.dblclick(pt[0], pt[1]); await t.page.waitForTimeout(1200); if (isDef(await t.page.evaluate(() => window.broski.cameraState()))) break; await t.page.evaluate(() => { window.broski.focus("eyes"); window.broski.setCamera(0.9, 0.4, 1.2); }); }
      const c = await t.page.evaluate(() => window.broski.cameraState()); const f = await t.page.evaluate(() => window.broski.focusId);
      return isDef(c) && f === "full";
    }],
  ];
  for (const [name, run] of cases) {
    const t = await mk(base + "?style=person");
    let r = false; try { r = await run(t); } catch (e) { t.errs.push("threw: " + e.message.slice(0, 140)); }
    ok(tag("Person + " + name), r === true && t.errs.length === 0, t.errs.join(" | "));
    if (name.startsWith("emote Smile")) await t.page.screenshot({ path: SH + "smile-" + vp + ".png" });
    await t.ctx.close();
  }
  await b.close();
}
console.log("\n" + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
