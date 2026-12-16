// 1.22.8 (Wayne, pt37u): the first Feelings click / first Angry gives Feelings + Angry + Contour Field + mouth on; Orb sits last in the rail and gets its own
// first-pick look (charcoal and flamingo-pink dither look, Pink Dither background, delighted); saved choices are never overridden; the demo puts the saved values back exactly.
// usage: node scripts/v41-test.mjs [base]   (desktop + iPhone 13 emulation)
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4310/";
const SH = "/workspace/broski-3d-site-shots/v41-";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const KEYS = ["broski-style", "broski-bg", "broski-bg-opts", "broski-mouth", "broski-first-view", "broski-first-orb"];
const hue = (hex) => { const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return 0; const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return Math.round(((h * 60) + 360) % 360); };
const launch = () => chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone"; const tag = (s) => vp + ": " + s;
  const b = await launch();
  async function open(saved = {}) {
    const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript((sv) => { if (!sessionStorage.getItem("__init")) { sessionStorage.setItem("__init", "1"); for (const [k, v] of Object.entries(sv)) localStorage.setItem(k, v); } }, saved);
    const page = await ctx.newPage(); const errs = [];
    page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { const x = m.text(); if (m.type() === "error" && !/INFO:|TensorFlow Lite|Failed to load resource/.test(x)) errs.push(x); });
    await page.route("**/api/tts", (r) => r.fulfill({ status: 502, contentType: "application/json", body: "{}" }));
    await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(900);
    const tap = (s) => (mobile ? page.tap(s) : page.click(s));
    const st = () => page.evaluate((keys) => ({ style: window.broski.styleId, feeling: window.broski.feeling, mouth: window.broski.mouthOn, assist: window.broski.assist, bg: document.getElementById("bgname").textContent, bgOn: document.getElementById("bgswitch").getAttribute("aria-pressed"), ls: Object.fromEntries(keys.map((k) => [k, localStorage.getItem(k)])), mouthBtn: document.getElementById("mouthtoggle").getAttribute("aria-pressed") }), KEYS);
    const chip = (id) => '#styles button[data-style="' + id + '"]';
    return { ctx, page, tap, st, chip, errs };
  }
  // ---- rail order ----
  let t = await open();
  const names = await t.page.evaluate(() => [...document.querySelectorAll("#styles button")].map((x) => x.textContent.trim()));
  ok(tag("rail order: Broski 3D, Blue glow, Clay, Feelings, Joystick, Orb, Person (1.25.0)"), names.join(",") === "Broski 3D,Blue glow,Clay,Feelings,Joystick,Orb,Person", names.join(","));
  await t.page.evaluate(() => { const r = document.getElementById("styles"); r.scrollTop = r.scrollHeight; }); await t.page.waitForTimeout(300);
  await t.page.screenshot({ path: SH + "rail-" + vp + ".png" });
  let s = await t.st();
  ok(tag("first load: Feelings, calm, background off, nothing saved"), s.style === "feelings" && s.feeling === "calm" && s.bgOn === "false" && KEYS.every((k) => s.ls[k] === null), JSON.stringify(s));
  const orbBox = await t.page.evaluate(() => { const r = document.querySelector('#styles button[data-style="orb"]'); const sw = r.querySelector("[class*=sw-]"); return { cls: sw ? sw.className : null, bg: sw ? getComputedStyle(sw).backgroundImage : "" }; });
  ok(tag("Orb chip swatch is charcoal and pink, not blue"), /238, 125, 151|ee7d97/i.test(orbBox.bg), JSON.stringify(orbBox).slice(0, 200));
  // ---- first Feelings click ----
  await t.tap(t.chip("feelings")); await t.page.waitForTimeout(700);
  s = await t.st();
  ok(tag("first click on Feelings: Angry, Contour Field on, mouth on, Idle"), s.style === "feelings" && s.feeling === "angry" && s.bg === "Contour Field" && s.bgOn === "true" && s.mouth && s.mouthBtn === "true" && s.assist === null, JSON.stringify(s));
  ok(tag("it is remembered: background saved as contour, style as feelings"), s.ls["broski-bg"] === "contour" && s.ls["broski-style"] === "feelings" && s.ls["broski-first-view"] === "1", JSON.stringify(s.ls));
  const tok = await t.page.evaluate(() => { const tr = document.getElementById("tray"); const a = document.querySelector('[data-feeling="angry"]'); return { tray: tr && !tr.hidden, angry: a ? a.className + "|" + a.getAttribute("aria-pressed") + "|" + a.getAttribute("aria-checked") : null }; });
  ok(tag("the feelings bar is open with the Angry chip selected"), tok.tray && /sel|on|true/.test(tok.angry || ""), JSON.stringify(tok));
  await t.page.screenshot({ path: SH + "feelings-first-" + vp + ".png" });
  // a later click is not overridden
  await t.page.evaluate(() => { window.broski.setFeeling("calm"); document.querySelector('.bgsw[data-bg="aurora"]').click(); });
  await t.tap(t.chip("joystick")); await t.tap(t.chip("feelings")); await t.page.waitForTimeout(500);
  s = await t.st();
  ok(tag("a later click on Feelings changes nothing (Aurora and Calm stay)"), s.bg === "Aurora" && s.feeling === "calm", JSON.stringify([s.bg, s.feeling]));
  await t.page.reload({ waitUntil: "networkidle" }); await t.page.waitForTimeout(800); await t.tap(t.chip("clay")); await t.tap(t.chip("feelings")); await t.page.waitForTimeout(400);
  s = await t.st();
  ok(tag("after a reload (returning visitor) the saved Aurora stays; Feelings click does not touch it"), s.bg === "Aurora" && s.feeling !== "angry", JSON.stringify([s.bg, s.feeling]));
  // ---- demo gives back exactly what is saved (first-view state) ----
  await t.page.evaluate(() => { window.broski.setFeeling("angry"); document.querySelector('.bgsw[data-bg="contour"]').click(); });
  const before = await t.st(); const snapB = await t.page.evaluate(() => window.__x = JSON.stringify({ c: window.broski.getColors(), f: window.broski.feeling }));
  await t.tap("#demobtn"); await t.page.waitForTimeout(8500); await t.tap("#demo-stop"); await t.page.waitForTimeout(500);
  const after = await t.st();
  ok(tag("Demo then Stop: style, background, feeling, mouth and every saved key are exactly as before"), JSON.stringify(after) === JSON.stringify(before), JSON.stringify({ before, after }).slice(0, 300));
  await t.ctx.close();
  // ---- first Angry (key 3 / Angry button) ----
  t = await open(); await t.page.keyboard.press("3"); await t.page.waitForTimeout(700); s = await t.st();
  ok(tag("first Angry (key 3): Feelings, Angry, Contour Field on, mouth on"), s.style === "feelings" && s.feeling === "angry" && s.bg === "Contour Field" && s.bgOn === "true" && s.mouth, JSON.stringify(s));
  await t.ctx.close();
  t = await open(); await t.tap('.act[data-gesture="angry"]'); await t.page.waitForTimeout(700); s = await t.st();
  ok(tag("first tap on the Angry button does the same"), s.feeling === "angry" && s.bg === "Contour Field" && s.mouth, JSON.stringify([s.feeling, s.bg]));
  await t.ctx.close();
  // ---- returning visitors are left alone ----
  t = await open({ "broski-style": "clay" }); await t.tap(t.chip("feelings")); await t.page.waitForTimeout(500); s = await t.st();
  ok(tag("returning visitor (saved style): Feelings click does not add Angry or Contour"), s.feeling === "calm" && s.bgOn === "false", JSON.stringify([s.feeling, s.bg, s.bgOn]));
  await t.ctx.close();
  t = await open({ "broski-bg": "riso" }); await t.tap(t.chip("feelings")); await t.page.waitForTimeout(500); s = await t.st();
  ok(tag("returning visitor (saved background Riso Paper): kept"), s.bg === "Riso Paper" && s.feeling === "calm", JSON.stringify([s.feeling, s.bg]));
  await t.ctx.close();
  t = await open({ "broski-mouth": "off" }); await t.tap(t.chip("feelings")); await t.page.waitForTimeout(500); s = await t.st();
  ok(tag("returning visitor (mouth saved off): kept off, no Contour"), !s.mouth && s.bgOn === "false", JSON.stringify([s.mouth, s.bg]));
  await t.ctx.close();
  // ---- Orb ----
  t = await open(); const glowC = await t.page.evaluate(() => { window.broski.setStyle("glow"); return window.broski.getColors(); });
  await t.tap(t.chip("orb")); await t.page.waitForTimeout(900); s = await t.st();
  const oc = await t.page.evaluate(() => window.broski.getColors());
  ok(tag("first pick of Orb: Pink Dither background on, delighted face, mouth on"), s.style === "orb" && s.bg === "Pink Dither" && s.bgOn === "true" && s.feeling === "delighted" && s.mouth, JSON.stringify([s.style, s.bg, s.feeling]));
  const px = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  ok(tag("Orb palette is charcoal with pink highlights: " + [oc.headStart, oc.headMid, oc.headEnd, oc.body].join(" ")), px(oc.headStart)[0] > 200 && px(oc.headStart)[0] > px(oc.headStart)[2] + 20 && [oc.headEnd, oc.body].every((h) => Math.max(...px(h)) < 70), JSON.stringify(oc));
  ok(tag("Orb palette differs from Blue glow"), JSON.stringify(oc) !== JSON.stringify(glowC));
  await t.page.screenshot({ path: SH + "orb-first-" + vp + ".png" });
  await t.page.evaluate(() => document.querySelector('.bgsw[data-bg="aurora"]').click());
  await t.tap(t.chip("clay")); await t.tap(t.chip("orb")); await t.page.waitForTimeout(500); s = await t.st();
  ok(tag("second pick of Orb leaves the background alone (Aurora)"), s.bg === "Aurora", s.bg);
  await t.ctx.close();
  t = await open({ "broski-style": "orb", "broski-bg": "riso" }); s = await t.st();
  ok(tag("returning Orb visitor keeps Riso Paper and Orb"), s.style === "orb" && s.bg === "Riso Paper", JSON.stringify([s.style, s.bg]));
  // keyboard order: Feelings -> Joystick -> Orb -> wraps to Broski 3D
  await t.tap(t.chip("feelings")); await t.page.focus(t.chip("feelings"));
  const seq = []; for (let i = 0; i < 3; i++) { await t.page.keyboard.press("ArrowDown"); await t.page.waitForTimeout(150); seq.push(await t.page.evaluate(() => window.broski.styleId)); }
  ok(tag("arrow keys follow the new order: Joystick, Orb, then wrap to Broski 3D"), seq.join(",") === "joystick,orb,broski", seq.join(","));
  await t.page.keyboard.press("End"); await t.page.waitForTimeout(150); const endS = await t.page.evaluate(() => window.broski.styleId);
  await t.page.keyboard.press("Home"); await t.page.waitForTimeout(150); const homeS = await t.page.evaluate(() => window.broski.styleId);
  ok(tag("End jumps to Orb, Home to Broski 3D"), endS === "orb" && homeS === "broski", endS + "," + homeS);
  ok(tag("no page errors"), t.errs.length === 0, t.errs.slice(0, 2).join(" | "));
  await t.ctx.close(); await b.close();
}
console.log("\n" + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
