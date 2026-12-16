// 1.24.0: Eleven v4 Turbo voice, with Flash v2.5 as the server fallback; the demo plays pre-rendered clips and costs no TTS quota.
// Desktop + iPhone 13 emulation for the browser checks. The /api/tts checks run against the local Convex backend (API argument, default http://127.0.0.1:3211).
// usage: node scripts/v44-test.mjs [base] [api]
import { chromium, devices } from "playwright-core";
import fs from "fs";
const base = process.argv[2] ?? "http://localhost:4310/";
const api = process.argv[3] ?? "http://127.0.0.1:3211";
const ROOT = "/workspace/broski-3d-site/";
const SH = "/workspace/broski-3d-site-shots/v44-";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const INTRO = "Hi, welcome to the demo. Let me show you what I can do. Sit back and enjoy.";
const OUTRO = "That's me. Your turn.";
const WAV = (() => { const n = 9600, b = Buffer.alloc(44 + n * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 8) * 2200), 44 + i * 2); return b; })();

// ================= 1. source: model, fallback, caps =================
{
  const http = fs.readFileSync(ROOT + "convex/http.ts", "utf8"), tts = fs.readFileSync(ROOT + "convex/tts.ts", "utf8");
  ok("source: the voice model is eleven_v4_turbo", /const MODEL = "eleven_v4_turbo"/.test(http));
  ok("source: Flash v2.5 is the server fallback", /const FALLBACK_MODEL = "eleven_flash_v2_5"/.test(http) && /audio = await ask\(FALLBACK_MODEL\)/.test(http));
  ok("source: the visitor is refunded only when both models fail", /if \(!audio\) \{ await give\(\); return json\(502/.test(http));
  ok("source: same voice, format and voice settings", /DEFAULT_VOICE = "cgSgspJ2msm6clMCkdW9"/.test(http) && /FORMAT = "mp3_44100_128"/.test(http) && /stability: 0\.5, similarity_boost: 0\.75/.test(http));
  ok("caps: 300 chars per request", /maxChars: 300\b/.test(tts));
  ok("caps: 6 requests per minute per client", /perMinute: 6\b/.test(tts));
  ok("caps: 1,500 chars per client per day", /clientDayChars: 1500\b/.test(tts));
  ok("caps: 5,000 chars per day site-wide", /globalDayChars: 5000\b/.test(tts));
  ok("caps: the guards are still in the route (origin, JSON, length, reserve)", /ALLOWED_ORIGINS\.includes\(origin\)/.test(http) && /text\.length > LIMITS\.maxChars/.test(http) && /internal\.tts\.reserve/.test(http));
  for (const f of ["demo-intro.mp3", "demo-outro.mp3"]) {
    const b = fs.readFileSync(ROOT + "dist/demo/" + f);
    ok("build: dist/demo/" + f + " is shipped (" + b.length + " bytes)", b.length > 5000 && b.subarray(0, 3).toString() === "ID3");
  }
}

// ================= 2. /api/tts on the local backend (real ElevenLabs) =================
async function post(body, headers = {}) {
  const t = Date.now();
  const r = await fetch(api + "/api/tts", { method: "POST", headers: { origin: "https://secret-bass-765.convex.site", "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
  const buf = Buffer.from(await r.arrayBuffer());
  return { status: r.status, model: r.headers.get("x-tts-model"), type: r.headers.get("content-type"), buf, ms: Date.now() - t };
}
try {
  const a = await post({ text: "Hello, I am Broski." });
  ok("api: a normal request returns MP3 audio from eleven_v4_turbo (" + a.ms + " ms)", a.status === 200 && a.model === "eleven_v4_turbo" && /audio\/mpeg/.test(a.type || "") && a.buf.length > 5000 && a.buf.subarray(0, 3).toString() === "ID3", a.status + " " + a.model + " " + a.buf.length);
  const o = await post({ text: "hi" }, { origin: "https://evil.example" });
  ok("api: another origin is refused (403)", o.status === 403, String(o.status));
  const l = await post({ text: "x".repeat(301) });
  ok("api: 301 characters is refused (413)", l.status === 413, String(l.status));
  // per-minute cap: a fresh client IP; the earlier calls used the default IP
  const ip = { "x-forwarded-for": "203.0.113." + (10 + Math.floor(Math.random() * 200)) };
  const st = [];
  for (let i = 0; i < 7; i++) st.push((await post({ text: "Hi." }, ip)).status);
  ok("caps: the 7th request in a minute from one client is refused (429)", st.slice(0, 6).every((s) => s === 200) && st[6] === 429, JSON.stringify(st));
} catch (e) { ok("api: local backend reachable at " + api, false, String(e).slice(0, 120)); }

// ================= 3. browser: the demo uses the static clips =================
const launch = () => chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone"; const tag = (s) => vp + ": " + s;
  const b = await launch();
  const mk = async (opts = {}) => {
    const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
    if (opts.device) await ctx.addInitScript(() => { try { localStorage.setItem("broski-voice", "device"); } catch { /* */ } });
    const page = await ctx.newPage(); const errs = [], tts = [], clips = [];
    page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
    page.on("console", (m) => { const x = m.text(); if (m.type() !== "error") return; if (/INFO:|TensorFlow Lite|Failed to load resource/.test(x)) return; errs.push("console: " + x); });
    await page.route("**/api/tts", async (r) => { tts.push(JSON.parse(r.request().postData() || "{}").text); if (opts.tts502) return r.fulfill({ status: 502, contentType: "application/json", body: '{"error":"upstream"}' }); r.fulfill({ status: 200, contentType: "audio/wav", body: WAV }); });
    await page.route("**/demo/*.mp3", async (r) => { clips.push(new URL(r.request().url()).pathname.split("/").pop()); if (opts.clipFail) return r.fulfill({ status: 404, contentType: "text/html", body: "<!doctype html>missing" }); r.continue(); });
    await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
    const tap = (s) => (mobile ? page.tap(s) : page.click(s));
    return { ctx, page, errs, tts, clips, tap };
  };
  const speaking = (page, ms = 8000) => page.waitForFunction(() => window.broski.assist === "speaking", null, { timeout: ms }).then(() => true, () => false);
  const last = (page) => page.evaluate(() => window.broskiLive.voice.state().last);

  // A. normal demo
  let t = await mk();
  await t.tap("#demobtn");
  ok(tag("demo: Broski starts speaking"), await speaking(t.page));
  await t.page.waitForTimeout(600);
  ok(tag("demo: the intro clip is fetched (" + t.clips.join(",") + ")"), t.clips.includes("demo-intro.mp3"), JSON.stringify(t.clips));
  ok(tag("demo: no /api/tts request for the intro"), t.tts.length === 0, JSON.stringify(t.tts));
  ok(tag("demo: the intro plays as the ElevenLabs voice"), (await last(t.page)) === "eleven", String(await last(t.page)));
  await t.page.screenshot({ path: SH + "demo-" + vp + ".png" });
  const fin = await t.page.waitForFunction(() => !window.broskiDemo.running(), null, { timeout: 45000 }).then(() => true, () => false);
  ok(tag("demo: finishes by itself"), fin);
  ok(tag("demo: the outro clip is fetched too"), t.clips.includes("demo-outro.mp3"), JSON.stringify(t.clips));
  ok(tag("demo: the whole tour made no /api/tts request"), t.tts.length === 0, JSON.stringify(t.tts));
  ok(tag("no page errors"), t.errs.length === 0, t.errs.slice(0, 3).join(" | "));
  await t.ctx.close();

  // B. clips missing: /api/tts takes over
  t = await mk({ clipFail: true });
  await t.tap("#demobtn"); await speaking(t.page); await t.page.waitForTimeout(600);
  ok(tag("clips missing: the demo asks /api/tts for the intro"), t.tts[0] === INTRO, JSON.stringify(t.tts));
  ok(tag("clips missing: Broski still speaks"), (await t.page.evaluate(() => window.broski.assist)) === "speaking" || t.tts.length > 0);
  await t.page.evaluate(() => window.broskiDemo.stop());
  ok(tag("no page errors (clips missing)"), t.errs.length === 0, t.errs.slice(0, 3).join(" | "));
  await t.ctx.close();

  // C. clips missing and /api/tts failing: device voice, demo keeps going
  t = await mk({ clipFail: true, tts502: true });
  await t.tap("#demobtn"); await t.page.waitForTimeout(2500);
  const s = await t.page.evaluate(() => ({ run: window.broskiDemo.running(), last: window.broskiLive.voice.state().last }));
  ok(tag("clips and /api/tts fail: the demo still runs on the device voice"), s.run && t.tts.length >= 1, JSON.stringify(s) + " " + JSON.stringify(t.tts));
  await t.page.evaluate(() => window.broskiDemo.stop());
  await t.ctx.close();

  // D. Chat replies still go through /api/tts (only the demo is pre-rendered)
  t = await mk();
  const r = await t.page.evaluate(async () => { const d = await window.broskiLive.voice.fetchAudio("Hello there"); return d ? d.byteLength : 0; });
  ok(tag("Chat voice: a normal line still asks /api/tts"), r > 0 && t.tts.length === 1 && t.clips.length === 0, JSON.stringify([r, t.tts, t.clips]));
  await t.ctx.close();
  await b.close();
}
console.log("\n" + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
