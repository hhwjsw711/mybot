// 1.22.0 Clone mode. Desktop + iPhone 13 emulation with Chrome's fake camera (a still portrait as y4m).
// usage: node scripts/v31-test.mjs [base]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4310/";
const SH = "/workspace/broski-3d-site-shots/v31-"; const T = "/workspace/broski-3d-site-test/";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const launch = (y4m) => chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--use-file-for-fake-video-capture=" + T + y4m] });
const guard = () => {
  const log = (window.__cl = { gum: 0, ls: [], idb: 0, net: [] });
  const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = (c) => { log.gum++; return g(c); };
  { const s = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { log.ls.push([k, String(v).length, /data:image|blob:/.test(String(v))]); return s.call(this, k, v); }; }
  const o = indexedDB.open.bind(indexedDB); indexedDB.open = (...a) => { log.idb++; return o(...a); };
  const f = window.fetch.bind(window); window.fetch = (u, i) => { const b = i && i.body; log.net.push(["fetch", String(u).slice(0, 80), b ? (b.size ?? b.byteLength ?? String(b).length) : 0]); return f(u, i); };
  const xs = XMLHttpRequest.prototype.send; XMLHttpRequest.prototype.send = function (b) { log.net.push(["xhr", "", b ? (b.size ?? b.byteLength ?? String(b).length) : 0]); return xs.call(this, b); };
  const sb = navigator.sendBeacon?.bind(navigator); if (sb) navigator.sendBeacon = (u, d) => { log.net.push(["beacon", String(u), d ? (d.size ?? String(d).length) : 0]); return sb(u, d); };
};
const headStats = () => window.broski.capture().then(({ px, w, h }) => {
  const hb = window.broski.headBox(); const dpr = w / window.broski.canvas.clientWidth; const out = [];
  for (let y = Math.round((hb.y - hb.ry) * dpr); y < Math.round((hb.y + hb.ry) * dpr); y += 2) for (let x = Math.round((hb.x - hb.rx) * dpr); x < Math.round((hb.x + hb.rx) * dpr); x += 2) {
    if (x < 0 || y < 0 || x >= w || y >= h) continue; const i = ((h - 1 - y) * w + x) * 4; out.push(px[i], px[i + 1], px[i + 2]); }
  return out; });
const diff = (a, b) => { let n = 0; for (let i = 0; i < Math.min(a.length, b.length); i += 3) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30) n++; return n / (a.length / 3); };

for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone"; const tag = (s) => vp + ": " + s;
  const ctxOpts = mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } };
  // ---------- no face / off-centre ----------
  for (const [file, want, re] of [["clone-noface.y4m", "noface", /No face found/], ["clone-off.y4m", "offcenter", /too far to the/]]) {
    const b = await launch(file); const ctx = await b.newContext(ctxOpts); await ctx.grantPermissions(["camera"]); const page = await ctx.newPage();
    await page.goto(base + "?style=clay", { waitUntil: "networkidle" }); await page.waitForTimeout(600);
    await page.click("#clonebtn"); await page.click("#cl-take");
    await page.waitForFunction(() => window.broskiClone.state().phase === "review" && window.broskiClone.state().lastIssue !== "" , null, { timeout: 40000 }).catch(() => {});
    const st = await page.evaluate(() => ({ ...window.broskiClone.state(), msg: document.querySelector(".cl-msg").textContent, useDisabled: document.getElementById("cl-use").disabled }));
    ok(tag(want + ": clear message and Use this is disabled"), st.lastIssue === want && re.test(st.msg) && st.useDisabled, st.lastIssue + " | " + st.msg);
    if (want === "offcenter" && mobile) await page.screenshot({ path: SH + "offcenter-" + vp + ".png" });
    await b.close();
  }
  // ---------- main flow ----------
  const b = await launch("clone-face.y4m"); const ctx = await b.newContext(ctxOpts); await ctx.grantPermissions(["camera"]);
  await ctx.addInitScript(guard);
  const page = await ctx.newPage(); const errs = []; const reqs = [];
  page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (m.type() === "error" && !/TensorFlow|INFO:|GPU stall/.test(m.text())) errs.push(m.text()); });
  page.on("request", (r) => reqs.push({ url: r.url().slice(0, 100), method: r.method(), body: (r.postDataBuffer() || Buffer.alloc(0)).length }));
  const tap = (s) => (mobile ? page.tap(s) : page.click(s));
  const st = () => page.evaluate(() => window.broskiClone.state());
  await page.goto(base + "?style=clay", { waitUntil: "networkidle" }); await page.waitForTimeout(900);
  ok(tag("clone button is in the top bar, with an icon and no emoji"), await page.evaluate(() => { const b = document.getElementById("clonebtn"); return !!b && !!b.querySelector("svg") && !/\p{Extended_Pictographic}/u.test(b.textContent) && b.closest("#topbar") !== null; }));
  await tap("#clonebtn"); await page.waitForTimeout(300);
  const c1 = await page.evaluate(() => ({ vis: !document.getElementById("clonedlg").hidden, text: document.querySelector(".cl-consent p").textContent, take: !!document.getElementById("cl-take"), cancel: !!document.getElementById("cl-cancel"), gum: window.__cl.gum }));
  ok(tag("consent prompt: Take photo and Cancel, says the photo stays on this device for this session"), c1.vis && c1.take && c1.cancel && /this tab.s memory for this session only/.test(c1.text) && /never saved or uploaded/.test(c1.text), c1.text.slice(0, 80));
  ok(tag("no camera request before Take photo"), c1.gum === 0);
  await page.screenshot({ path: SH + "consent-" + vp + ".png" });
  await tap("#cl-cancel"); await page.waitForTimeout(200);
  ok(tag("Cancel closes the prompt without asking for the camera"), (await st()).phase === "off" && (await page.evaluate(() => window.__cl.gum)) === 0);
  const make = async (shot) => {
    await tap("#clonebtn").catch(() => {}); if ((await st()).phase !== "consent") await page.evaluate(() => window.broskiClone.open());
    await tap("#cl-take");
    if (shot) { await page.waitForFunction(() => window.broskiClone.state().phase === "countdown", null, { timeout: 40000 }).catch(() => {}); await page.waitForTimeout(400); await page.screenshot({ path: SH + "capture-" + vp + ".png" }); }
    await page.waitForFunction(() => window.broskiClone.state().phase === "review" && !document.getElementById("cl-use").hidden && (document.getElementById("cl-use").disabled === false || window.broskiClone.state().lastIssue), null, { timeout: 40000 });
  };
  await make(true);
  let s1 = await st();
  ok(tag("countdown, then a review with Retake and Use this; face found"), s1.phase === "review" && s1.lastIssue === "" && await page.evaluate(() => !document.getElementById("cl-retake").hidden && !document.getElementById("cl-use").disabled), JSON.stringify(s1));
  ok(tag("camera tracks stop right after the photo"), s1.tracksLive === 0 && s1.camActive === false, JSON.stringify({ t: s1.tracksLive, a: s1.camActive }));
  ok(tag("exactly one camera request, after Take photo"), s1.gumCalls === 1 && (await page.evaluate(() => window.__cl.gum)) === 1);
  if (mobile) await page.screenshot({ path: SH + "review-" + vp + ".png" });
  await tap("#cl-retake");
  await page.waitForFunction(() => window.broskiClone.state().phase !== "review", null, { timeout: 5000 }).catch(() => {});
  await page.waitForFunction(() => window.broskiClone.state().phase === "review" && document.getElementById("cl-use").disabled === false, null, { timeout: 40000 }).catch(() => {});
  s1 = await st();
  ok(tag("Retake takes a fresh photo"), s1.phase === "review" && s1.gumCalls === 2 && s1.tracksLive === 0, JSON.stringify({ p: s1.phase, g: s1.gumCalls }));
  const before = await page.evaluate(headStats);
  await tap("#cl-use"); await page.waitForTimeout(900);
  s1 = await st();
  ok(tag("Use this turns Clone on: texture on the GPU, photo pixels freed, chip visible"), s1.active && s1.texAlive && s1.stillPx === 0 && s1.phase === "off" && await page.evaluate(() => !document.getElementById("clonechip").hidden), JSON.stringify(s1));
  ok(tag("painted is the default look"), s1.look === "painted" && await page.evaluate(() => document.querySelector('#clonechip [data-look="painted"]').getAttribute("aria-pressed") === "true"));
  await page.evaluate(() => { window.broski.debugPose = { yaw: 0, pitch: 0, roll: 0 }; window.broski.blinkHold = true; }); await page.waitForTimeout(700);
  const looks = {};
  for (const L of ["painted", "photo", "toon"]) {
    await tap('#clonechip [data-look="' + L + '"]'); await page.waitForTimeout(700);
    looks[L] = await page.evaluate(headStats); await page.screenshot({ path: SH + "look-" + L + "-" + vp + ".png" });
  }
  ok(tag("the clone changes the head (vs Clay)"), diff(before, looks.painted) > 0.15, diff(before, looks.painted).toFixed(3));
  ok(tag("the three looks differ from each other"), diff(looks.painted, looks.photo) > 0.1 && diff(looks.photo, looks.toon) > 0.03, [diff(looks.painted, looks.photo).toFixed(3), diff(looks.photo, looks.toon).toFixed(3)].join(" "));
  const pressed = await page.evaluate(() => [...document.querySelectorAll("#clonechip [data-look]")].map((b) => b.dataset.look + ":" + b.getAttribute("aria-pressed")).join(","));
  ok(tag("the chosen look button shows pressed"), pressed === "painted:false,photo:false,toon:true", pressed);
  await tap('#clonechip [data-look="painted"]'); await page.waitForTimeout(600);
  // emotes on the clone
  await page.evaluate(() => { window.broski.debugPose = null; }); await page.waitForTimeout(500);
  const e0 = await page.evaluate(headStats);
  await page.evaluate(() => window.broski.perform("sleep")); await page.waitForTimeout(2000);
  const e1 = await page.evaluate(headStats);
  ok(tag("sleep gesture closes the clone's eyes and moves the head"), diff(e0, e1) > 0.02, diff(e0, e1).toFixed(3));
  await page.evaluate(() => { window.broski.perform("blink"); }); await page.waitForTimeout(1500);
  await page.evaluate(() => { window.broski.debugPose = { yaw: 0, pitch: 0, roll: 0 }; window.broski.setFeeling("calm"); }); await page.waitForTimeout(900);
  const m0 = await page.evaluate(headStats);
  await page.evaluate(() => window.broski.setAssist("speaking"));
  let best = 0; for (let i = 0; i < 12; i++) { await page.waitForTimeout(120); const o = await page.evaluate(() => window.broski.mouthState().open); if (o > best) best = o; if (o > 0.35) break; }
  const m1 = await page.evaluate(headStats); await page.evaluate(() => window.broski.setAssist(null));
  ok(tag("speaking opens the clone's mouth (mouth sync)"), best > 0.2 && diff(m0, m1) > 0.003, best.toFixed(2) + " " + diff(m0, m1).toFixed(4));
  await page.evaluate(() => window.broski.setFeeling("startled")); await page.waitForTimeout(1300);
  const f1 = await page.evaluate(headStats); if (mobile) await page.screenshot({ path: SH + "emote-startled-" + vp + ".png" });
  await page.evaluate(() => window.broski.setFeeling("angry")); await page.waitForTimeout(1300);
  const f2 = await page.evaluate(headStats); await page.evaluate(() => window.broski.setFeeling("calm"));
  ok(tag("feelings (startled, angry) change the clone's face"), diff(f1, f2) > 0.005 && diff(m0, f1) > 0.005, diff(f1, f2).toFixed(4) + " " + diff(m0, f1).toFixed(4));
  await page.screenshot({ path: SH + "chip-" + vp + ".png" });
  // memory only
  const g = await page.evaluate(() => ({ ...window.__cl, lsAll: Object.keys(localStorage).map((k) => [k, localStorage.getItem(k).length, /data:image|blob:/.test(localStorage.getItem(k))]), ssAll: Object.keys(sessionStorage).length }));
  ok(tag("no photo in localStorage or sessionStorage"), g.ls.every(([, n, img]) => !img && n < 4000) && g.lsAll.every(([, n, img]) => !img && n < 4000), JSON.stringify(g.lsAll).slice(0, 200));
  ok(tag("no IndexedDB use"), g.idb === 0, String(g.idb));
  const posts = reqs.filter((r) => r.method !== "GET" || r.body > 0 || /data:image|blob:/.test(r.url));
  ok(tag("no request carries a body or image data (only GETs)"), posts.length === 0 && g.net.every((n) => !n[2]), JSON.stringify(posts.slice(0, 3)) + JSON.stringify(g.net.filter((n) => n[2]).slice(0, 3)));
  // clear: chip
  const chipClear = await page.evaluate(() => { const r = document.getElementById("cc-clear").getBoundingClientRect(); return r.width >= 44 && r.height >= 36 && r.top >= 0 && r.bottom <= innerHeight; });
  ok(tag("Clear on the chip is visible and at least 44x36"), chipClear);
  await tap("#cc-clear"); await page.waitForTimeout(500); s1 = await st();
  ok(tag("Clear (chip) frees the texture and returns to the previous style"), !s1.active && !s1.texAlive && s1.style === "clay" && s1.lastClear === "chip" && await page.evaluate(() => document.getElementById("clonechip").hidden), JSON.stringify(s1));
  // clear: gear
  await make(false); await tap("#cl-use"); await page.waitForTimeout(500);
  await tap("#gear"); await page.waitForTimeout(400);
  await page.evaluate(() => document.getElementById("cloneclear").scrollIntoView({ block: "center" })); await page.waitForTimeout(200);
  if (mobile) await page.screenshot({ path: SH + "gear-" + vp + ".png" });
  await tap("#cloneclear"); await page.waitForTimeout(400); s1 = await st();
  ok(tag("Clear clone in the gear panel works"), !s1.active && !s1.texAlive && s1.style === "clay" && s1.lastClear === "gear", JSON.stringify(s1));
  if (await page.evaluate(() => document.body.classList.contains("panel-open"))) { await tap("#panel .close"); await page.waitForTimeout(300); }
  // clear: Esc
  await make(false); await tap("#cl-use"); await page.waitForTimeout(500);
  await page.keyboard.press("Escape"); await page.waitForTimeout(400); s1 = await st();
  ok(tag("Esc clears the clone"), !s1.active && !s1.texAlive && s1.style === "clay" && s1.lastClear === "esc", JSON.stringify(s1));
  ok(tag("no console or page errors"), errs.length === 0, errs.slice(0, 3).join(" | "));
  // beforeunload
  await make(false); await tap("#cl-use"); await page.waitForTimeout(500);
  let dialogType = ""; page.on("dialog", async (d) => { dialogType = d.type(); await d.accept(); });
  await page.close({ runBeforeUnload: true }); await new Promise((r) => setTimeout(r, 1500));
  ok(tag("a beforeunload warning shows while a clone is on"), dialogType === "beforeunload", dialogType);
  await b.close();
}
console.log("\n" + passes + "/" + (passes + fails) + " passed"); process.exit(fails ? 1 : 0);
