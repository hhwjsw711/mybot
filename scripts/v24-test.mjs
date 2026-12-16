// 1.18.0 Interview Scope mode. Chrome's fake camera (Steve Jobs 1995 interview, y4m) and fake mic (same clip, wav).
// Desktop keeps the browser's speech recogniser; the iPhone context removes it to check the clean fallback.
import { chromium, devices } from "playwright-core"; import fs from "fs";
const base = process.argv[2] ?? "http://localhost:4201/";
const SH = "/workspace/broski-3d-site-shots/v24-";
const Y4M = "/workspace/broski-3d-site-test/scope/jobs.y4m", WAV = "/workspace/broski-3d-site-test/scope/jobs.wav";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const BANNED = /\b(lie|lies|liar|lying|tell|tells|caught)\b/i;
const init = (noSR) => {
  window.__gum = []; window.__streams = [];
  const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async (c) => { window.__gum.push({ video: !!c.video, audio: !!c.audio }); const s = await orig(c); window.__streams.push(s); return s; };
  if (noSR) { try { delete window.webkitSpeechRecognition; delete window.SpeechRecognition; } catch {} window.webkitSpeechRecognition = undefined; window.SpeechRecognition = undefined; }
};
const launch = () => chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--use-file-for-fake-video-capture=" + Y4M, "--use-file-for-fake-audio-capture=" + WAV] });
const until = async (page, fn, arg, ms, step = 250) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await page.evaluate(fn, arg); if (v) return v; await page.waitForTimeout(step); } return v; };

for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone";
  const b = await launch();
  const ctx = await b.newContext({ ...(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } }), permissions: ["camera", "microphone"], acceptDownloads: true });
  await ctx.addInitScript(init, mobile);
  await ctx.addInitScript(() => { try { localStorage.setItem("broski-voice", "device"); } catch {} });   // 1.19.0: keep this test on the device voice so it makes no /api/tts call (the preview server has none)
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  // MediaPipe's wasm prints its own INFO/W0000 log lines through console.error; those are library logs, not errors.
  page.on("console", (m) => { const x = m.text(); if (m.type() === "error" && !x.includes("INFO:") && !x.includes("TensorFlow Lite")) errs.push("console: " + x); });
  const tap = (s) => (mobile ? page.tap(s) : page.click(s));
  const tag = (s) => vp + ": " + s;
  const S = () => page.evaluate(() => ({ phase: window.broskiScope.phase(), m: window.broskiScope.metrics(), n: window.broskiScope.moments().length }));
  await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
  ok(tag("Feelings is still the default style"), await page.evaluate(() => window.broski.styleId === "feelings"));
  const off0 = await page.evaluate(() => ({ hidden: document.getElementById("scope").hidden, pressed: document.getElementById("scopebtn").getAttribute("aria-pressed"), gum: window.__gum.length, frames: window.broskiLive.hub.frames, cls: document.body.classList.contains("scope-on") }));
  ok(tag("off: panel hidden, button not pressed, no camera or mic requested"), off0.hidden && off0.pressed === "false" && off0.gum === 0 && off0.frames === 0 && !off0.cls, JSON.stringify(off0));
  const btnOff = await page.$eval("#scopebtn", (e) => getComputedStyle(e).backgroundColor);

  // ---- turn on ----
  await tap("#scopebtn");
  const on = await until(page, () => window.broskiScope.phase() === "on", null, 30000);
  ok(tag("toggle turns scope on"), !!on);
  const st = await page.evaluate(() => { const b = document.getElementById("scopebtn"); return { pressed: b.getAttribute("aria-pressed"), live: b.classList.contains("live"), bg: getComputedStyle(b).backgroundColor, panel: !document.getElementById("scope").hidden, priv: document.querySelector(".sc-priv").textContent, verdict: document.querySelector(".sc-verdict").textContent }; });
  ok(tag("on state is obvious: pressed, live dot, filled button"), st.pressed === "true" && st.live && st.bg !== btnOff, JSON.stringify({ ...st, btnOff }));
  ok(tag("panel shows with the on-device line and the Inconclusive verdict"), st.panel && /Runs on this device\. Video and audio are not uploaded\./.test(st.priv) && /Inconclusive/.test(st.verdict));
  const gum1 = await page.evaluate(() => window.__gum);
  ok(tag("one camera request and one mic request"), gum1.filter((g) => g.video).length === 1 && gum1.filter((g) => g.audio).length === 1, JSON.stringify(gum1));
  const face = await until(page, () => { const m = window.broskiScope.metrics(); return m.faceOn && m.baseReady ? m : null; }, null, 40000);
  ok(tag("face detected and baseline built"), !!face, face ? "faceSeenFor " + face.faceSeenFor + " frames " + face.frames : JSON.stringify((await S()).m));
  const rd = () => page.evaluate(() => Object.fromEntries(["brow", "blink", "gaze", "tilt", "turn", "lip", "level", "pause"].map((k) => [k, document.getElementById("r-" + k).textContent])));
  const r1 = await rd(); await page.waitForTimeout(2500); const r2 = await rd();
  ok(tag("face readouts are live and update"), r1.tilt !== "–" && r1.brow !== "not visible" && (r1.brow !== r2.brow || r1.tilt !== r2.tilt || r1.turn !== r2.turn), JSON.stringify({ r1, r2 }));
  ok(tag("level readout shows dBFS"), /dBFS/.test(r2.level) || /dBFS/.test(r1.level), r2.level);
  const hzs = new Set(); let pb = null;
  for (let i = 0; i < 40 && (hzs.size < 4 || !pb); i++) { const m = (await S()).m; if (m.hz) hzs.add(m.hz); pb = m.pitchBase; await page.waitForTimeout(200); }
  ok(tag("pitch gauge moves and a pitch baseline forms"), hzs.size >= 4 && !!pb, "hz " + [...hzs].slice(0, 8).join(",") + " base " + pb);
  const mom = await until(page, () => window.broskiScope.moments().filter((m) => m.channel !== "words").length >= 2 ? window.broskiScope.moments() : null, null, 40000, 500);
  ok(tag("face and voice moments get flagged"), !!mom, mom ? mom.map((m) => m.n + ":" + m.kind + "@" + m.t).join(" ") : "none");
  const tlDom = await page.evaluate(() => ({ items: document.querySelectorAll("#sc-moments li").length, cue: document.getElementById("sc-cue-t").textContent }));
  ok(tag("recent moments list and latest moment card fill in"), tlDom.items >= 1 && tlDom.cue !== "None yet", JSON.stringify(tlDom));
  await page.evaluate(() => window.broskiScope.feedWords("um so I I think you know it works", 3));
  const wk = await page.evaluate(() => window.broskiScope.moments().filter((m) => m.channel === "words").map((m) => m.kind));
  ok(tag("word rules flag fillers and repeats"), wk.includes("filler") && wk.includes("repeat"), wk.join(","));
  const words = await page.evaluate(() => ({ btnHidden: document.getElementById("sc-words").hidden, rowShown: getComputedStyle(document.querySelector(".sc-read .sc-w")).display !== "none" }));
  if (mobile) ok(tag("no speech recognition: Words button and word rows are hidden"), words.btnHidden && !words.rowShown, JSON.stringify(words));
  else ok(tag("speech recognition present: Words is opt-in and rows stay hidden until on"), !words.btnHidden && !words.rowShown, JSON.stringify(words));
  await page.waitForTimeout(600);
  await page.screenshot({ path: SH + "scope-on-" + vp + ".png" });
  if (mobile) {
    await tap("#sc-grab"); await page.waitForTimeout(400);
    const open = await page.evaluate(() => ({ open: document.getElementById("scope").classList.contains("open"), h: document.getElementById("scope").getBoundingClientRect().height }));
    ok(tag("bottom sheet expands"), open.open && open.h > 300, JSON.stringify(open));
    await page.screenshot({ path: SH + "scope-sheet-open-" + vp + ".png" });
    await tap("#sc-grab"); await page.waitForTimeout(400);
    const col = await page.evaluate(() => document.getElementById("scope").getBoundingClientRect().height);
    ok(tag("bottom sheet collapses"), col < 200, String(col));
  } else {
    const box = await page.evaluate(() => { const r = document.getElementById("scope").getBoundingClientRect(); const a = document.getElementById("actions").getBoundingClientRect(); return { right: Math.round(window.innerWidth - r.right), w: Math.round(r.width), bottom: Math.round(r.bottom), actTop: Math.round(a.top) }; });
    ok(tag("compact right-hand panel clear of the emote pad"), box.w <= 320 && box.right <= 20 && box.bottom <= box.actTop, JSON.stringify(box));
  }

  // ---- camera mimic alongside (shared stream) ----
  const f0 = await page.evaluate(() => window.broskiLive.hub.frames);
  await tap("#cambtn");
  const mim = await until(page, () => window.broskiLive.camera() === "on" ? true : null, null, 20000);
  await page.waitForTimeout(2500);
  const share = await page.evaluate(() => ({ gumVideo: window.__gum.filter((g) => g.video).length, users: window.broskiLive.hub.userList, tracking: window.broski.isTracking(), frames: window.broskiLive.hub.frames, phase: window.broskiScope.phase() }));
  ok(tag("camera mimic turns on while scope runs"), !!mim && share.phase === "on");
  ok(tag("mimic and scope share one camera stream"), share.gumVideo === 1 && share.users.includes("mimic") && share.users.includes("scope"), JSON.stringify(share));
  ok(tag("Broski mirrors the face while scope keeps analysing"), share.tracking && share.frames > f0, JSON.stringify({ f0, f1: share.frames, tracking: share.tracking }));
  await page.screenshot({ path: SH + "scope-mimic-" + vp + ".png" });
  await tap("#cambtn"); await page.waitForTimeout(800);
  const after = await page.evaluate(() => ({ cam: window.broskiLive.camera(), active: window.broskiLive.hub.active, live: window.__streams.flatMap((s) => s.getVideoTracks()).filter((t) => t.readyState === "live").length, phase: window.broskiScope.phase() }));
  ok(tag("mimic off keeps the scope camera running"), after.cam === "off" && after.active && after.live === 1 && after.phase === "on", JSON.stringify(after));

  // ---- the ear alongside ----
  await tap("#earbtn"); await page.waitForTimeout(800);
  if (mobile) {
    const vis = await page.evaluate(() => !document.getElementById("saybox").hidden);
    if (vis) { await page.fill("#sayin", "hello broski"); await page.press("#sayin", "Enter"); }
    const rep = await until(page, () => window.broskiLive.lastReply() || null, null, 8000);
    ok(tag("ear replies (typed fallback) while scope runs"), vis && !!rep && (await S()).phase === "on", String(rep));
  } else {
    const ear = await page.evaluate(() => ({ ear: window.broskiLive.ear(), note: document.getElementById("sc-words-note").textContent, words: window.broskiScope.metrics().wordsActive, phase: window.broskiScope.phase() }));
    ok(tag("ear turns on while scope runs, and scope takes its words from the ear"), ear.ear !== "off" && ear.phase === "on" && /ear/.test(ear.note) && ear.words, JSON.stringify(ear));
  }
  await tap(mobile ? "#sayclose" : "#earbtn").catch(() => {}); await page.waitForTimeout(500);
  ok(tag("ear off again, scope still on"), (await page.evaluate(() => window.broskiLive.ear())) === "off" && (await S()).phase === "on");

  // ---- wording ----
  const text1 = await page.evaluate(() => { const p = document.getElementById("scope"); const b = document.getElementById("scopebtn"); return [p.innerText, b.title, b.getAttribute("aria-label"), ...[...p.querySelectorAll("[aria-label],[title]")].map((e) => (e.getAttribute("aria-label") || "") + " " + (e.getAttribute("title") || ""))].join(" \n "); });
  ok(tag("live panel avoids lie/liar/tell/caught wording"), !BANNED.test(text1), (text1.match(BANNED) || [""])[0]);

  // ---- stop: summary ----
  await tap("#sc-stop"); await page.waitForTimeout(700);
  const sum = await page.evaluate(() => ({ phase: window.broskiScope.phase(), text: document.getElementById("sc-sum").innerText, shown: !document.getElementById("sc-sum").hidden, items: document.querySelectorAll(".sc-top li").length, pressed: document.getElementById("scopebtn").getAttribute("aria-pressed") }));
  ok(tag("stop shows the session summary"), sum.phase === "summary" && sum.shown && sum.pressed === "false");
  ok(tag("summary ends on Inconclusive with the disclaimer and top moments"), /Verdict\s*Inconclusive/.test(sum.text) && /behavioural signals/.test(sum.text) && sum.items >= 1, sum.text.slice(0, 160).replace(/\n/g, " | "));
  ok(tag("summary avoids lie/liar/tell/caught wording"), !BANNED.test(sum.text), (sum.text.match(BANNED) || [""])[0]);
  await page.screenshot({ path: SH + "summary-" + vp + ".png" });
  if (!mobile) {
    const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 8000 }), page.click("#sc-download")]);
    const p = await dl.path(); const j = JSON.parse(fs.readFileSync(p, "utf8"));
    ok(tag("report downloads as JSON with verdict Inconclusive"), j.verdict === "Inconclusive" && Array.isArray(j.moments) && j.moments.length > 0 && /not a judgement/.test(j.note), dl.suggestedFilename() + " moments " + j.moments.length);
  }
  const tracks = await page.evaluate(() => window.__streams.flatMap((s) => s.getTracks()).map((t) => t.kind + ":" + t.readyState));
  ok(tag("no camera or mic tracks left live after stop"), tracks.length >= 2 && tracks.every((t) => t.endsWith("ended")), tracks.join(","));
  const fA = await page.evaluate(() => window.broskiLive.hub.frames); await page.waitForTimeout(1200); const fB = await page.evaluate(() => window.broskiLive.hub.frames);
  ok(tag("no face tracking work after stop"), fA === fB, fA + " -> " + fB);
  await tap("#sc-stop"); await page.waitForTimeout(400);
  const closed = await page.evaluate(() => ({ hidden: document.getElementById("scope").hidden, phase: window.broskiScope.phase(), cls: document.body.classList.contains("scope-on") }));
  ok(tag("Close hides the panel and returns to off"), closed.hidden && closed.phase === "off" && !closed.cls, JSON.stringify(closed));

  // ---- toggle off directly from the top bar, mimic left running, then all off ----
  await tap("#cambtn"); await until(page, () => window.broskiLive.camera() === "on" ? true : null, null, 15000);
  await tap("#scopebtn"); await until(page, () => window.broskiScope.phase() === "on" ? true : null, null, 20000);
  ok(tag("scope starts while mimic is already on, reusing its stream"), (await page.evaluate(() => window.__gum.filter((g) => g.video).length)) === 2, "video requests " + (await page.evaluate(() => window.__gum.filter((g) => g.video).length)) + " (1 for the first session, 1 for this one)");
  await page.waitForTimeout(1500);
  await tap("#scopebtn"); await page.waitForTimeout(500);
  const t2 = await page.evaluate(() => ({ phase: window.broskiScope.phase(), cam: window.broskiLive.camera(), vlive: window.__streams.flatMap((s) => s.getVideoTracks()).filter((t) => t.readyState === "live").length, alive: window.__streams.flatMap((s) => s.getAudioTracks()).filter((t) => t.readyState === "live").length }));
  ok(tag("top-bar toggle stops scope; mimic keeps its camera; mic released"), t2.phase === "summary" && t2.cam === "on" && t2.vlive === 1 && t2.alive === 0, JSON.stringify(t2));
  await tap("#cambtn"); await page.waitForTimeout(600);
  const allOff = await page.evaluate(() => window.__streams.flatMap((s) => s.getTracks()).filter((t) => t.readyState === "live").length);
  ok(tag("everything off: zero live tracks"), allOff === 0, String(allOff));
  ok(tag("no console errors"), errs.length === 0, errs.slice(0, 4).join(" || "));
  await b.close();
}
console.log("\n" + passes + "/" + (passes + fails) + " passed");
process.exit(fails ? 1 : 0);
