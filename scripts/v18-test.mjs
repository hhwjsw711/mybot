
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4174/";
const SH = "/workspace/broski-3d-site-shots/v18-";
const T = "/workspace/broski-3d-site-test/";
const launch = (extra = []) => chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required", ...extra] });
const ctxFor = (b, mobile) => b.newContext({ ...(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } }), permissions: ["camera", "microphone"] });
const live = (page) => page.evaluate(() => ({ cam: window.broskiLive.camera(), ear: window.broskiLive.ear(), tracking: window.broski.isTracking(), assist: window.broski.assist, feeling: window.broski.feeling, cap: document.getElementById("livebar").hidden ? null : document.getElementById("livetext").textContent, reply: window.broskiLive.lastReply() }));
const mode = process.argv[3] ?? "all";

if (mode === "all" || mode === "ui") {
  const b = await launch();
  for (const vp of ["desktop", "iphone"]) {
    const mobile = vp === "iphone"; const ctx = await ctxFor(b, mobile); const page = await ctx.newPage();
    const errs = []; page.on("pageerror", (e) => errs.push(e.message));
    const tap = (s) => (mobile ? page.tap(s) : page.click(s));
    await page.goto(base + "?style=orb", { waitUntil: "networkidle" }); await page.waitForTimeout(900);
    const rects = await page.evaluate(() => { const o = {}; for (const id of ["emotebtn", "resetbtn", "gear", "cambtn", "earbtn", "info"]) { const r = document.getElementById(id).getBoundingClientRect(); o[id] = [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; } o.vw = innerWidth; return o; });
    console.log(vp, "topbar", JSON.stringify(rects));
    await page.screenshot({ path: SH + "topbar-" + vp + ".png", clip: { x: 0, y: 0, width: mobile ? 390 : 1280, height: 70 } });
    await tap("#cambtn");
    let s; for (let i = 0; i < 40; i++) { await page.waitForTimeout(500); s = await live(page); if (s.cam === "on") break; }
    await page.waitForTimeout(1500);
    s = await live(page); console.log(vp, "camera on (fake pattern)", JSON.stringify(s));
    await page.screenshot({ path: SH + "camera-on-" + vp + ".png" });
    await tap("#camhide"); await page.waitForTimeout(300);
    const mini = await page.evaluate(() => document.getElementById("campreview").classList.contains("mini"));
    await tap("#camhide"); await page.waitForTimeout(300);
    // tray still usable with camera on
    await tap("#wheelbtn"); await page.waitForTimeout(400);
    await tap('#staterow .st[data-state="thinking"]'); await page.waitForTimeout(300);
    const tray = await page.evaluate(() => ({ open: !document.getElementById("tray").hidden, assist: window.broski.assist }));
    await tap('#staterow .st[data-state="thinking"]'); await tap("#trayclose"); await page.waitForTimeout(300);
    // tab hidden stops camera
    await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" }); document.dispatchEvent(new Event("visibilitychange")); });
    await page.waitForTimeout(300);
    const hidden = await page.evaluate(() => ({ cam: window.broskiLive.camera(), tracks: document.getElementById("camvideo").srcObject }));
    await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" }); });
    console.log(vp, "previewMini", mini, "tray", JSON.stringify(tray), "afterHidden", JSON.stringify({ cam: hidden.cam, stream: hidden.tracks !== null }));
    // camera toggle off stops tracks
    await tap("#cambtn"); for (let i = 0; i < 20; i++) { await page.waitForTimeout(400); if ((await live(page)).cam === "on") break; }
    await tap("#cambtn"); await page.waitForTimeout(300);
    console.log(vp, "toggleOff", JSON.stringify(await page.evaluate(() => ({ cam: window.broskiLive.camera(), stream: document.getElementById("camvideo").srcObject !== null, tracking: window.broski.isTracking() }))));
    // ear with real (headless) recognition: should not crash
    await tap("#earbtn"); await page.waitForTimeout(1500);
    console.log(vp, "ear native", JSON.stringify(await live(page)));
    await page.screenshot({ path: SH + "ear-listening-" + vp + ".png" });
    await tap("#earbtn"); await page.waitForTimeout(300);
    console.log(vp, "errors", JSON.stringify(errs));
    await ctx.close();
  }
  await b.close();
}

if (mode === "all" || mode === "text") {
  const b = await launch();
  for (const vp of ["desktop", "iphone"]) {
    const mobile = vp === "iphone"; const ctx = await ctxFor(b, mobile);
    await ctx.addInitScript(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; Object.defineProperty(window, "webkitSpeechRecognition", { value: undefined }); });
    const page = await ctx.newPage(); const errs = []; page.on("pageerror", (e) => errs.push(e.message));
    const tap = (s) => (mobile ? page.tap(s) : page.click(s));
    await page.goto(base + "?style=feelings", { waitUntil: "networkidle" }); await page.waitForTimeout(900);
    await tap("#earbtn"); await page.waitForTimeout(500);
    console.log(vp, "fallback", JSON.stringify({ ...(await live(page)), box: await page.evaluate(() => !document.getElementById("saybox").hidden) }));
    await page.screenshot({ path: SH + "text-fallback-" + vp + ".png" });
    for (const msg of ["Hello Broski!", "tell me a joke", "I'm so sad today", "you are stupid", "what can you do?", "my name is Wayne"]) {
      await page.fill("#sayin", msg); await page.press("#sayin", "Enter");
      await page.waitForTimeout(250); const th = await live(page);
      let sp = null, shot = false;
      for (let i = 0; i < 60; i++) { await page.waitForTimeout(150); const s = await live(page); if (s.assist === "speaking" && !sp) { sp = s; await page.waitForTimeout(350); if (msg === "Hello Broski!" || msg === "tell me a joke") { await page.screenshot({ path: SH + "reply-" + (msg === "tell me a joke" ? "joke" : "hello") + "-" + vp + ".png" }); } } if (sp && s.assist === "listening") break; }
      const after = await live(page);
      console.log(vp, JSON.stringify(msg), "-> thinking:", th.assist, "| speaking feeling:", sp && sp.feeling, "| reply:", JSON.stringify(after.reply), "| back to:", after.assist);
    }
    await tap("#sayclose"); await page.waitForTimeout(300);
    console.log(vp, "closed", JSON.stringify(await live(page)), "errors", JSON.stringify(errs));
    await ctx.close();
  }
  await b.close();
}

if (mode === "all" || mode === "face") {
  for (const [file, label] of [["face0.y4m", "upright"], ["face18.y4m", "rolled18ccw"]]) {
    const b = await launch(["--use-file-for-fake-video-capture=" + T + file]);
    const ctx = await ctxFor(b, false); const page = await ctx.newPage(); const errs = []; page.on("pageerror", (e) => errs.push(e.message));
    await page.goto(base + "?style=orb", { waitUntil: "networkidle" }); await page.waitForTimeout(800);
    await page.click("#cambtn");
    for (let i = 0; i < 40; i++) { await page.waitForTimeout(500); if ((await live(page)).tracking) break; }
    await page.waitForTimeout(2500);
    const st = await page.evaluate(() => ({ live: { cam: window.broskiLive.camera(), tracking: window.broski.isTracking(), feeling: window.broski.feeling }, pose: window.broski.poseState(), mouth: window.broski.mouthState() }));
    const roll = await page.evaluate(() => window.broski["pose"].roll);
    console.log("face", label, JSON.stringify(st), "roll(deg)", (roll * 180 / Math.PI).toFixed(1), "errors", JSON.stringify(errs));
    if (label === "upright") { await page.click("#camhide"); await page.waitForTimeout(300); await page.screenshot({ path: SH + "mimic-smile-desktop.png" }); }
    await b.close();
  }
}
