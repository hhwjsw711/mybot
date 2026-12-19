// "Emote with me" verification. Usage: node scripts/emote-test.mjs <baseUrl> <desktop|iphone> [shotPrefix]
import { chromium, devices } from "playwright-core";
import { execSync } from "node:child_process";
import fs from "node:fs";
const base = process.argv[2] ?? "http://localhost:4174/";
const vp = process.argv[3] ?? "desktop";
const pre = process.argv[4] ?? "v4-emote";
const out = "/workspace/broski-3d-site-shots/";
const mobile = vp === "iphone";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctxOpts = mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined, acceptDownloads: true } : { viewport: { width: 1280, height: 800 }, acceptDownloads: true };
const results = {}; const log = (k, v) => { results[k] = v; console.log(k, JSON.stringify(v)); };
const stubs = () => {
  window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; };
  window.__shared = null;
};
const stubShare = () => {
  navigator.canShare = (d) => !!(d && d.files && d.files.length);
  navigator.share = async (d) => { window.__shared = { files: d.files.map((f) => ({ name: f.name, type: f.type, size: f.size })), text: d.text }; };
};
async function newPage(extraInit) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  await page.addInitScript(stubs); if (extraInit) await page.addInitScript(extraInit);
  await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(900);
  return { page, ctx, errs };
}
const state = (page) => page.evaluate(() => window.broskiEmote.state());
const tap = async (page, sel) => (mobile ? page.tap(sel) : page.click(sel));
const setStyle = (page, id) => page.evaluate((s) => document.querySelector('#styles button[data-style="' + s + '"]').click(), id);
async function clearInput(page) { if (await page.locator("#em-restart").isVisible()) { await tap(page, "#em-restart"); await page.waitForTimeout(150); if (await page.locator("#em-yes").isVisible()) { await tap(page, "#em-yes"); await page.waitForTimeout(150); } } }
async function typeLine(page, text) { await page.click("#em-input"); await page.keyboard.type(text, { delay: 22 }); await page.waitForTimeout(650); }
async function shot(page, name) { await page.screenshot({ path: out + pre + "-" + name + "-" + vp + ".png" }); }

{
  const { page, errs } = await newPage();
  // chip + composer
  const chip = await page.locator("#emotebtn").boundingBox();
  log("chip", { w: Math.round(chip.width), h: Math.round(chip.height), label: await page.locator("#emotebtn").innerText() });
  await shot(page, "chip");
  await tap(page, "#emotebtn"); await page.waitForTimeout(400);
  const boxes = {};
  for (const id of ["em-play", "em-restart", "em-save", "em-share", "em-close"]) { const b = await page.locator("#" + id).boundingBox(); boxes[id] = [Math.round(b.width), Math.round(b.height)]; }
  log("hitTargets", boxes);
  log("composerVisible", await page.locator("#emote").isVisible());

  // happy / angry / question across styles
  const lines = [["happy", "I am so happy today!", "joy"], ["angry", "THIS IS SO ANNOYING!!!", "anger"], ["question", "Why does it do that?", "curious"]];
  const reacts = {};
  for (const [name, text, axis] of lines) {
    await clearInput(page);
    await typeLine(page, text);
    const s = await state(page);
    reacts[name] = { axis: s.axis, feeling: s.feeling, ok: s.axis === axis, particles: s.particles };
    await shot(page, name);
  }
  log("reactions", reacts);

  // counter
  await clearInput(page);
  await page.click("#em-input"); await page.keyboard.insertText("x".repeat(300)); await page.waitForTimeout(150);
  const afterPaste = await page.evaluate(() => [document.getElementById("em-input").value.length, document.getElementById("em-count").textContent]);
  await page.keyboard.type("abc", { delay: 15 });
  const afterType = await page.evaluate(() => [document.getElementById("em-input").value.length, document.getElementById("em-count").textContent, document.getElementById("em-count").className]);
  await page.evaluate(() => { const i = document.getElementById("em-input"); i.value = "y".repeat(400); i.dispatchEvent(new Event("input", { bubbles: true })); });
  const afterProg = await page.evaluate(() => document.getElementById("em-input").value.length);
  log("counter", { afterPaste, afterType, afterProg, status: await page.locator("#em-status").innerText() });
  await shot(page, "counter");

  // shortcuts must not fire while typing
  await clearInput(page);
  const x0 = await page.evaluate(() => window.broski.poseState().x);
  await page.click("#em-input"); await page.keyboard.type("wasd1234q dddd", { delay: 40 }); await page.waitForTimeout(500);
  const sh = await page.evaluate(() => ({ x: window.broski.poseState().x, wheelHidden: document.getElementById("wheel").hidden, value: document.getElementById("em-input").value, gestures: window.broski.activeGestures() }));
  log("shortcutsBlocked", { x0, ...sh, axis: (await state(page)).axis });

  // timeline + idle-gap compression + playback captions
  await clearInput(page);
  await typeLine(page, "Hello there!");
  await page.waitForTimeout(500);
  await page.keyboard.type(" I am so happy.", { delay: 22 });
  await page.waitForTimeout(2400);                                   // long idle gap
  await page.keyboard.type(" But now I am furious!", { delay: 22 }); await page.waitForTimeout(500);
  const tl = await page.evaluate(() => window.broskiEmote.timeline().map((e) => ({ t: Math.round(e.t), text: e.text, mood: e.mood, fire: e.fire, expr: e.expression && { g: e.expression.gesture, f: e.expression.feeling } })));
  const real = tl[tl.length - 1].t;
  log("timelineSummary", { entries: tl.length, realMs: real, fires: tl.filter((e) => e.fire).map((e) => e.mood + ":" + e.expr.g) , sample: tl.slice(-3) });
  await page.evaluate(() => window.__capLog = []);
  if (mobile) { // emulate the on-screen keyboard (visual viewport 336px shorter) while the playback runs, worst case
    await page.evaluate(() => { const vv = window.visualViewport; Object.defineProperty(vv, "height", { configurable: true, get: () => window.innerHeight - 336 }); vv.dispatchEvent(new Event("resize")); });
    await page.waitForTimeout(150);
    await page.waitForTimeout(500);
    log("keyboardGeometry", await page.evaluate(() => { const e = document.getElementById("emote").getBoundingClientRect(), hb = window.broski.headBox(); return { composerTop: Math.round(e.top), composerBottom: Math.round(e.bottom), vvh: Math.round(window.visualViewport.height), headTop: Math.round(hb.y - hb.ry), headBottom: Math.round(hb.y + hb.ry), headClear: hb.y + hb.ry <= e.top + 2 && hb.y - hb.ry >= 0 }; }));
    await shot(page, "keyboard-open");
    await page.evaluate(() => { delete window.visualViewport.height; window.visualViewport.dispatchEvent(new Event("resize")); }); // keyboard closes when Play blurs the field
  }
  await tap(page, "#em-play");
  const t0 = Date.now(); const seen = []; let shotDone = false; let lastMood = [];
  while (Date.now() - t0 < 12000) {
    const s = await state(page);
    if (s.caption && seen[seen.length - 1] !== s.caption) seen.push(s.caption);
    if (s.caption && /happy/.test(s.caption) && !shotDone) {
      await page.waitForTimeout(250); shotDone = true;
      const geo = await page.evaluate(() => { const c = document.getElementById("em-caption").getBoundingClientRect(), e = document.getElementById("emote").getBoundingClientRect(), hb = window.broski.headBox(), top = document.getElementById("topbar").getBoundingClientRect();
        return { caption: [c.left, c.top, c.right, c.bottom].map(Math.round), composerTop: Math.round(e.top), headBottom: Math.round(hb.y + hb.ry), headCenter: Math.round(hb.y), topbarBottom: Math.round(top.bottom), vh: window.innerHeight, vvh: window.visualViewport.height }; });
      log("captionGeometry", geo);
      await shot(page, "caption");
    }
    if (!s.playing && Date.now() - t0 > 600) break;
    await page.waitForTimeout(60);
  }
  const playedMs = Date.now() - t0;
  log("playback", { captionsSeen: seen, playedMs, realMs: real, compressed: playedMs < real + 1500 - 1200 });
  if (mobile) await page.evaluate(() => { delete window.visualViewport.height; window.visualViewport.dispatchEvent(new Event("resize")); });
  log("replayLabel", await page.locator("#em-play").innerText());

  // clip (mp4 preferred)
  const dlP = page.waitForEvent("download", { timeout: 40000 });
  await tap(page, "#em-save");
  const recState = await page.waitForFunction(() => window.broskiEmote.state().recording, null, { timeout: 5000 }).then(() => true).catch(() => false);
  const dl = await dlP;
  const file = "/tmp/clip-" + vp + "-" + dl.suggestedFilename();
  await dl.saveAs(file);
  const ext = file.split(".").pop();
  const probe = execSync("ffprobe -v error -show_entries stream=codec_name,width,height,avg_frame_rate -of json " + file).toString();
  const size = fs.statSync(file).size;
  const dur = execSync("ffmpeg -i " + file + " -f null - 2>&1 | grep -o 'time=[0-9:.]*' | tail -1 || true").toString().trim();
  log("clip", { name: dl.suggestedFilename(), size, recordingSeen: recState, probe: JSON.parse(probe).streams[0], decodedTo: dur, state: await state(page) });
  // frame where the last caption is on screen: playback offset of the "furious" entry (+0.45s)
  const at = await page.evaluate(() => { const e = window.broskiEmote.timeline(); let acc = 0, at = 0; for (let i = 0; i < e.length; i++) { if (i > 0) { const g = e[i].t - e[i - 1].t; acc += g > 1500 ? 450 : g; } if (/furious!$/.test(e[i].text)) { at = acc; break; } } return at / 1000; });
  const frameName = mobile ? "v5-clip-frame-mobile.png" : "v5-clip-frame.png";
  execSync("ffmpeg -y -v error -ss " + (at + 1.0).toFixed(2) + " -i " + file + " -frames:v 1 " + out + frameName);
  log("clipFrame", { at: at + 1.0, file: frameName });

  // share on X
  await tap(page, "#em-share"); await page.waitForTimeout(300);
  const sh1 = await page.evaluate(() => ({ opened: window.__opened, shared: window.__shared }));
  log("shareDefault", { ...sh1, status: await page.locator("#em-status").innerText() });
  if (mobile) {
    await page.evaluate(stubShare); await page.evaluate(() => { window.__opened = []; });
    await tap(page, "#em-share"); await page.waitForTimeout(400);
    log("shareMobileFile", await page.evaluate(() => ({ opened: window.__opened, shared: window.__shared })));
    await page.evaluate(() => { navigator.canShare = () => false; window.__shared = null; });
    await tap(page, "#em-share"); await page.waitForTimeout(300);
    log("shareMobileFallback", await page.evaluate(() => ({ opened: window.__opened, shared: window.__shared })));
  }

  // all styles: mode works in every style (screenshots for the tricky ones)
  const styles = await page.$$eval("#styles button", (bs) => bs.map((b) => b.dataset.style));
  const perStyle = {};
  for (const st of styles) {
    await setStyle(page, st); await page.waitForTimeout(500);
    await clearInput(page); await typeLine(page, "I am so happy today!");
    const s = await state(page);
    perStyle[st] = { axis: s.axis, feeling: s.feeling, ok: s.axis === "joy" };
    if (["ascii", "joystick", "feelings", "glow"].includes(st)) await shot(page, "style-" + st);
  }
  log("perStyle", perStyle);
  await setStyle(page, "ascii"); await clearInput(page); await typeLine(page, "I love this, thank you so much!");
  await tap(page, "#em-play");
  await page.waitForFunction(() => /love/.test(window.broskiEmote.state().caption), null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(200); await shot(page, "caption-ascii");
  await tap(page, "#em-play"); await page.waitForTimeout(200);

  // Esc exits
  await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  log("escExit", { composerHidden: await page.locator("#emote").isHidden(), bodyClass: await page.evaluate(() => document.body.classList.contains("emote-on")), active: (await state(page)).active });
  log("errors", errs);
  await page.close();
}

// existing controls still work (fresh page, never opened the mode, then opened and closed)
{
  const { page, errs } = await newPage();
  await tap(page, "#emotebtn"); await page.waitForTimeout(300); await tap(page, "#em-close"); await page.waitForTimeout(300);
  const r = {};
  await setStyle(page, "glow"); r.style = await page.evaluate(() => window.broski.styleId);
  await setStyle(page, "broski");
  await tap(page, '.act[data-gesture="smile"]'); await page.waitForTimeout(150); r.smile = await page.evaluate(() => window.broski.activeGestures().includes("smile"));
  await tap(page, "#wheelbtn"); await page.waitForTimeout(250); r.wheelOpen = await page.locator("#wheel").isVisible(); await page.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
  await tap(page, "#gear"); await page.waitForTimeout(200); r.panel = await page.evaluate(() => document.body.classList.contains("panel-open")); await tap(page, "#gear");
  const kb = await page.locator("#knob").boundingBox(); const cx = kb.x + kb.width / 2, cy = kb.y + kb.height / 2;
  if (mobile) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: cx, y: cy, id: 1 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: cx + 40, y: cy, id: 1 }] }); await page.waitForTimeout(700);
    r.joystickX = await page.evaluate(() => window.broski.poseState().x);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } else {
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 40, cy, { steps: 4 }); await page.waitForTimeout(700);
    r.joystickX = await page.evaluate(() => window.broski.poseState().x); await page.mouse.up();
    await page.keyboard.down("d"); await page.waitForTimeout(700); r.keyD = await page.evaluate(() => window.broski.poseState().x); await page.keyboard.up("d");
    await page.keyboard.press("1"); await page.waitForTimeout(150); r.key1 = await page.evaluate(() => window.broski.activeGestures().includes("smile"));
  }
  r.infoOpensGuide = await (async () => { await tap(page, "#info"); await page.waitForTimeout(400); return page.evaluate(() => { const d = document.getElementById("about"); const open = d.open; d.close(); return open; }); })();
  log("existingControls", r); log("errors2", errs);
  await page.close();
}

// WebM path (MP4 reported unsupported)
{
  const { page, errs } = await newPage(() => { const o = MediaRecorder.isTypeSupported.bind(MediaRecorder); MediaRecorder.isTypeSupported = (t) => (/mp4/.test(t) ? false : o(t)); });
  await tap(page, "#emotebtn"); await page.waitForTimeout(300);
  await page.click("#em-input"); await page.keyboard.type("This is wonderful!", { delay: 22 }); await page.waitForTimeout(500);
  const dlP = page.waitForEvent("download", { timeout: 40000 });
  await tap(page, "#em-save"); const dl = await dlP;
  const file = "/tmp/clip-" + vp + "-" + dl.suggestedFilename(); await dl.saveAs(file);
  execSync("ffmpeg -y -v error -ss 1.3 -i " + file + " -frames:v 1 " + out + (mobile ? "v4-clip-frame-webm-mobile.png" : "v4-clip-frame-webm.png"));
  log("webmClip", { name: dl.suggestedFilename(), size: fs.statSync(file).size, type: (await state(page)).clipType, errs });
  await page.close();
}
await browser.close();
