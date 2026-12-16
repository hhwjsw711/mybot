import { chromium, devices } from "playwright-core"; import fs from "fs"; import { execSync } from "child_process"; import { initScript } from "./_convo.mjs";
const MP3 = fs.readFileSync("/workspace/broski-3d-site-test/v27-jessica.mp3");
const raw = execSync("ffmpeg -v error -i /workspace/broski-3d-site-test/v27-jessica.mp3 -f f32le -ac 1 -ar 44100 -", { maxBuffer: 1 << 26 });
const pcm = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
const REF = []; for (let i = 0; i + 882 < pcm.length; i += 882) { let s = 0; for (let j = i; j < i + 1323 && j < pcm.length; j++) s += pcm[j] * pcm[j]; REF.push(Math.sqrt(s / 1323)); }
const pearson = (a, b) => { const n = a.length; const ma = a.reduce((x, y) => x + y, 0) / n, mb = b.reduce((x, y) => x + y, 0) / n; let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; } return sab / Math.sqrt(saa * sbb); };
const lag = (pts) => { let best = [0, -2]; for (let L = -250; L <= 350; L += 10) { const xs = [], ys = []; for (const [ct, v] of pts) { const i = Math.round((ct * 1000 - L) / 20); if (i >= 0 && i < REF.length) { xs.push(v); ys.push(REF[i]); } } const r = pearson(xs, ys); if (r > best[1]) best = [L, +r.toFixed(2)]; } return best; };
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); await ctx.addInitScript(initScript);
const page = await ctx.newPage(); await page.route("**/api/tts", (r) => r.fulfill({ status: 200, contentType: "audio/mpeg", body: MP3 }));
await page.goto(process.argv[2] ?? "http://localhost:4205/", { waitUntil: "networkidle" });
await page.evaluate(() => { window.__p = []; const t = () => { const m = window.__media; if (m && !m.paused) window.__p.push([m.currentTime, window.broskiLive.voice.level, window.broski.mouthState().open, performance.now()]); requestAnimationFrame(t); }; requestAnimationFrame(t); });
await page.click("#gear"); await page.waitForTimeout(300); await page.click("#voicetest"); await page.waitForTimeout(4500);
const p = await page.evaluate(() => window.__p);
const w0 = p[0][3]; console.log("wall-clock ref: level", lag(p.map((x) => [(x[3] - w0) / 1000, x[1]])), "mouth", lag(p.map((x) => [(x[3] - w0) / 1000, x[2]]))); console.log("ct last", p[p.length-1][0], "wall span", Math.round(p[p.length-1][3]-w0)); console.log("n", p.length, "level lag", lag(p.map((x) => [x[0], x[1]])), "mouth lag", lag(p.map((x) => [x[0], x[2]])));
// currentTime vs wall clock: how stepwise is currentTime?
const d = p.slice(1).map((x, i) => [+(x[0] - p[i][0]).toFixed(3), Math.round(x[3] - p[i][3])]); console.log(JSON.stringify(d.slice(0, 25)));
await b.close();