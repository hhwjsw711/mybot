// 1.19.1 conversation loop on phones: listen -> thinking -> speaking (mouth in sync) -> listening, without hearing himself.
// usage: node scripts/v27-test.mjs [base]   Desktop + iPhone 13 emulation. /api/tts is mocked with a real Jessica MP3 (no credits).
// A fake SpeechRecognition stands in for the mic; it can send final results (Chrome) or only interim ones (iOS continuous mode).
import { chromium, devices } from "playwright-core"; import fs from "fs"; import { execSync } from "child_process";
import { initScript, analyseTurn } from "./_convo.mjs";
const base = process.argv[2] ?? "http://localhost:4205/";
const SH = "/workspace/broski-3d-site-shots/v27-";
const MP3 = fs.readFileSync("/workspace/broski-3d-site-test/v27-jessica.mp3");
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
// Reference loudness of the MP3 (20 ms steps), to measure how far the mouth is from the sound.
const raw = execSync("ffmpeg -v error -i /workspace/broski-3d-site-test/v27-jessica.mp3 -f f32le -ac 1 -ar 44100 -", { maxBuffer: 1 << 26 });
const pcm = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
const REF = []; for (let i = 0; i + 882 < pcm.length; i += 882) { let s = 0; for (let j = i; j < i + 1323 && j < pcm.length; j++) s += pcm[j] * pcm[j]; REF.push(Math.sqrt(s / 1323)); }
const pearson = (a, b) => { const n = a.length; if (n < 8) return 0; const ma = a.reduce((x, y) => x + y, 0) / n, mb = b.reduce((x, y) => x + y, 0) / n; let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; } return saa && sbb ? sab / Math.sqrt(saa * sbb) : 0; };
function lagOf(frames, a0, a1) {
  const fr = frames.filter((f) => f[0] >= a0 && f[0] <= a1);
  let best = { lag: 0, r: -2 };
  // The sound's position is the element's currentTime (f[5]); a positive lag means the mouth trails the sound.
  for (let L = -250; L <= 350; L += 10) {
    const xs = [], ys = [];
    for (const f of fr) { if (f[5] < 0) continue; const i = Math.round((f[5] * 1000 - L) / 20); if (i >= 0 && i < REF.length) { xs.push(f[1]); ys.push(REF[i]); } }
    const r = pearson(xs, ys); if (r > best.r) best = { lag: L, r: +r.toFixed(2) };
  }
  return { ...best, n: fr.length };
}
const launch = () => chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });

for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone"; const tag = (s) => vp + ": " + s;
  const b = await launch();
  const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(initScript);
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  page.on("console", (m) => { const x = m.text(); if (m.type() !== "error") return; if (x.includes("INFO:") || x.includes("TensorFlow Lite")) return; if (/Failed to load resource/.test(x) && /(429|502|ERR_FAILED)/.test(x)) return; errs.push("console: " + x); });
  let delay = 450, mode = "ok"; const reqs = [];
  await page.route("**/api/tts", async (r) => { reqs.push(JSON.parse(r.request().postData() || "{}").text); await new Promise((z) => setTimeout(z, delay)); if (mode === "502") return r.fulfill({ status: 502, contentType: "application/json", body: '{"error":"upstream"}' }); r.fulfill({ status: 200, contentType: "audio/mpeg", body: MP3 }); });
  const tap = (s) => (mobile ? page.tap(s) : page.click(s));
  const P = () => page.evaluate(() => ({ phase: window.broskiLive.phase(), label: document.getElementById("livephase").textContent, stop: !document.getElementById("livestop").hidden, sr: window.__sr.running, assist: window.broski.assist, open: window.broski.mouthState().open, audio: window.__audio.on, bar: !document.getElementById("livebar").hidden, cap: document.getElementById("livetext").textContent }));
  const now = () => page.evaluate(() => performance.now());
  const waitFor = async (fn, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { const s = await P(); if (fn(s)) return s; await page.waitForTimeout(30); } return null; };
  const data = () => page.evaluate(() => [window.__log, window.__frames]);

  await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
  ok(tag("Feelings is the default style and nothing is requested on load"), (await page.evaluate(() => window.broski.styleId)) === "feelings" && reqs.length === 0);

  // ---- 1. start listening ----
  await tap("#earbtn"); await page.waitForTimeout(400);
  let s = await P();
  ok(tag("ear tap: phase Listening shown, recogniser running, no Stop button"), s.phase === "listening" && s.label === "Listening" && s.sr && !s.stop && s.bar && s.assist === "listening", JSON.stringify(s));
  ok(tag("ear tap unlocks the audio element"), (await page.evaluate(() => window.broskiLive.voice.state().ctx)) === "running");
  await page.screenshot({ path: SH + "listening-" + vp + ".png" });

  // ---- 2. a normal turn (final result), 450 ms server ----
  let t0 = await now();
  await page.evaluate(() => { window.__say("hello there"); });
  s = await waitFor((x) => x.phase === "thinking", 4000);
  ok(tag("after you stop: Thinking shown, recogniser off, Stop available"), !!s && s.label === "Thinking" && !s.sr && s.stop, JSON.stringify(s));
  if (s) await page.screenshot({ path: SH + "thinking-" + vp + ".png" });
  s = await waitFor((x) => x.phase === "speaking" && x.audio === 1, 5000);
  ok(tag("speaking: state, caption and audio together"), !!s && s.label === "Speaking" && s.assist === "speaking" && /Hey|Hi|Hello/.test(s.cap), JSON.stringify(s));
  await page.waitForTimeout(500);
  await page.screenshot({ path: SH + "speaking-" + vp + ".png" });
  s = await waitFor((x) => x.phase === "listening" && x.sr, 6000);
  ok(tag("back to Listening by itself after the reply"), !!s, JSON.stringify(await P()));
  let [log, frames] = await data(); let a = analyseTurn(log, frames, t0);
  ok(tag("reply audio starts under 1.2 s after you stop (450 ms server)"), a.endToAudioMs !== null && a.endToAudioMs < 1200, "endToAudio " + a.endToAudioMs + " ms");
  ok(tag("recogniser never runs while Broski talks (no self-hearing) and never restarts while he thinks"), a.echoFrames === 0 && a.srStartsDuringThinking === 0, JSON.stringify(a));
  ok(tag("no lip flap before the sound starts"), a.preAudioFlapFrames === 0, "frames " + a.preAudioFlapFrames);
  ok(tag("listening resumes 0.2 to 0.8 s after he stops (tail gap)"), a.relistenAfterAudioMs !== null && a.relistenAfterAudioMs >= 200 && a.relistenAfterAudioMs <= 800, a.relistenAfterAudioMs + " ms");
  const aS = log.find((x) => x[0] === "audio-start" && x[1] >= t0)[1], aE = log.find((x) => x[0] === "audio-end" && x[1] >= aS)[1];
  const lg = lagOf(frames, aS, aE);
  ok(tag("mouth follows the real audio loudness (corr > 0.55, lag within -60..+100 ms of the media clock at headless frame rates)"), lg.r > 0.55 && lg.lag >= -60 && lg.lag <= 100, JSON.stringify(lg));
  const peak = Math.max(...frames.filter((f) => f[0] >= aS && f[0] <= aE).map((f) => f[1]));
  ok(tag("mouth opens wide on loud syllables (peak > 0.7)"), peak > 0.7, "peak " + peak.toFixed(2));
  console.log("  timings", JSON.stringify(await page.evaluate(() => window.broskiLive.timings())));

  // ---- 3. iOS-style recogniser: interim results only, no final ----
  await page.evaluate(() => { window.__sr.finalMode = "interim"; });
  t0 = await now();
  await page.evaluate(() => { window.__say("how are you"); });
  s = await waitFor((x) => x.phase === "speaking", 5000);
  [log, frames] = await data(); a = analyseTurn(log, frames, t0);
  ok(tag("iOS-style (no final result): Broski still answers after a short pause"), !!s && a.endToAudioMs !== null && a.endToAudioMs < 1700, "endToAudio " + a.endToAudioMs + " ms");
  await waitFor((x) => x.phase === "listening" && x.sr, 7000);

  // ---- 4. slow network: thinking holds, mouth stays shut until sound ----
  delay = 1600; t0 = await now();
  await page.evaluate(() => { window.__say("tell me a joke"); });
  await waitFor((x) => x.phase === "thinking", 4000);
  await page.waitForTimeout(900);
  s = await P();
  ok(tag("slow voice: still Thinking (not Speaking) while the audio loads, mouth shut"), s.phase === "thinking" && s.assist === "thinking" && s.open < 0.15 && s.audio === 0, JSON.stringify(s));
  s = await waitFor((x) => x.phase === "speaking" && x.audio === 1, 5000);
  [log, frames] = await data(); a = analyseTurn(log, frames, t0);
  ok(tag("slow voice: no lip flap before the sound"), !!s && a.preAudioFlapFrames === 0, JSON.stringify(a));

  // ---- 5. barge-in with Stop ----
  await page.waitForTimeout(400);
  const tStop = await now();
  await tap("#livestop");
  s = await waitFor((x) => x.audio === 0 && x.phase === "listening" && x.sr, 1500);
  const tBack = await now();
  ok(tag("Stop cuts him off and listens again right away"), !!s && tBack - tStop < 900, Math.round(tBack - tStop) + " ms " + JSON.stringify(s));
  await page.waitForTimeout(3000);
  [log] = await data();
  ok(tag("no stale reply plays after Stop"), !log.some((x) => x[0] === "audio-start" && x[1] > tStop), "");
  delay = 450;

  // ---- 6. Stop while still thinking cancels the reply ----
  delay = 2000;
  await page.evaluate(() => { window.__say("what is your name"); });
  await waitFor((x) => x.phase === "thinking", 4000);
  const tS2 = await now(); await tap("#livestop");
  await page.waitForTimeout(2800);
  [log] = await data(); s = await P();
  ok(tag("Stop while thinking: no audio arrives later, back to Listening"), !log.some((x) => x[0] === "audio-start" && x[1] > tS2) && s.phase === "listening", JSON.stringify(s));
  delay = 450;

  // ---- 7. ElevenLabs fails: device voice, mouth only once it starts ----
  mode = "502"; t0 = await now();
  await page.evaluate(() => { window.__say("i feel happy"); });
  s = await waitFor((x) => x.phase === "speaking", 6000);
  [log, frames] = await data();
  const sp = log.find((x) => x[0] === "synth-speak" && x[1] >= t0);
  const firstSpeak = frames.find((f) => f[0] >= t0 && f[2] === "speaking");
  const flapBefore = frames.filter((f) => f[0] >= t0 && firstSpeak && f[0] < firstSpeak[0] && f[1] > 0.45).length;
  ok(tag("502: falls back to the device voice"), !!s && !!sp && (await page.evaluate(() => window.broskiLive.voice.state().last)) === "device");
  ok(tag("device voice: mouth does not flap before it starts"), flapBefore === 0, "frames " + flapBefore);
  s = await waitFor((x) => x.phase === "listening" && x.sr, 9000);
  ok(tag("device voice: back to Listening afterwards"), !!s);
  mode = "ok";

  // ---- 8. ear off: everything stops ----
  await tap("#earbtn"); await page.waitForTimeout(300); s = await P();
  ok(tag("ear off: recogniser off, phase cleared"), !s.sr && s.phase === "off" && !s.stop, JSON.stringify(s));

  // ---- 9. Hear Broski outside the ear (cooldown from the 502 is cleared by choosing ElevenLabs again) ----
  if (!(await page.evaluate(() => document.body.classList.contains("panel-open")))) { await tap("#gear"); await page.waitForTimeout(300); }
  await tap("#voice-eleven"); await page.waitForTimeout(100);
  const n0 = reqs.length; await tap("#voicetest");
  s = await waitFor((x) => x.audio === 1, 5000);
  ok(tag("Hear Broski plays the ElevenLabs voice and offers Stop"), !!s && s.stop && reqs.length === n0 + 1, JSON.stringify(s));
  await tap("#voicetest"); await page.waitForTimeout(300); s = await P();
  ok(tag("tapping Hear Broski again stops it"), s.audio === 0, JSON.stringify(s));

  ok(tag("no console or page errors"), errs.length === 0, errs.slice(0, 3).join(" | "));
  console.log("  tts requests", reqs.length);
  await b.close();
}
console.log("\n" + passes + "/" + (passes + fails) + " passed");
process.exit(fails ? 1 : 0);
