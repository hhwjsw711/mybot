// 1.25.12: Angry and other feelings must work on ANY face built in Edit person (Realistic): face shapes, skin tones, ages, glasses, hair (bald too), male and female.
// For each edited face: calm vs angry/delighted/startled/deflated, face-only edge diffs (not colour), the angry weights, one contact sheet per face and device.
// usage: node scripts/v57-anyface.mjs [base]   (ONLY=desktop|iphone)
import { chromium, devices } from "playwright-core";
import { execFileSync } from "node:child_process";
const base = process.argv[2] ?? "http://127.0.0.1:4500/";
const SH = "/workspace/broski-3d-site-shots/v57-anyface-";
const only = process.env.ONLY;
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const vps = [["desktop", { viewport: { width: 960, height: 640 } }], ["iphone", { ...devices["iPhone 13"], defaultBrowserType: undefined }]].filter(([n]) => !only || n === only);
// P_DEFS keys: skin under blush freckles head width length jaw chin cheeks ears stylize eyeColor eyeSize eyeSpacing iris eyeShape brow browColor browThick browHeight noseSize noseWidth mouthWidth lips lipColor hair hairColor highlight glasses frame tint hat hatColor age shoulders shirt
// hair: 0 Bald 1 Buzz 2 Short 3 Bob 4 Long 5 Ponytail 6 Bun 7 Curly 8 Waves
const FACES = [
  ["bald-glasses-man", { skin: 8, hair: 0, glasses: 2, frame: 1, age: 58, jaw: 70, chin: 62, head: 58, width: 56, brow: 3, browThick: 62, eyeColor: 3 }],
  ["long-waves-woman", { skin: 1, hair: 8, hairColor: 5, glasses: 0, age: 24, jaw: 30, chin: 40, cheeks: 66, eyeShape: 1, eyeSize: 62, lips: 66, brow: 1, browThick: 42, lipColor: 2 }],
  ["older-deep-skin-buzz", { skin: 10, hair: 1, hairColor: 8, glasses: 1, frame: 3, age: 84, jaw: 78, width: 62, noseWidth: 62, brow: 4, browThick: 70, freckles: 0 }],
  ["young-bob-freckles", { skin: 3, hair: 3, hairColor: 6, glasses: 0, age: 19, freckles: 65, eyeSize: 78, eyeSpacing: 58, brow: 5, browThick: 35, head: 44, stylize: 20, noseSize: 30 }],
  ["curly-round-face", { skin: 5, hair: 7, hairColor: 1, glasses: 3, frame: 2, age: 40, width: 68, length: 40, cheeks: 72, jaw: 25, brow: 2, eyeShape: 0 }],
];
const STATES = [["calm", (s) => { s.setFeeling("calm"); }], ["angry", (s) => { s.setFeeling("angry"); }], ["delighted", (s) => { s.setFeeling("delighted"); }], ["startled", (s) => { s.setFeeling("startled"); }], ["deflated", (s) => { s.setFeeling("deflated"); }]];
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const [dev, cfg] of vps) {
  const ctx = await b.newContext(cfg); const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await page.goto(base + "?style=person", { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__personReal && (window.__personReal.ready || window.__personReal.error), null, { timeout: 40000 }).catch(() => {});
  ok(dev + ": Realistic is on", await page.evaluate(() => window.broski.isPersonReal() && window.__personReal.ready));
  const vp = page.viewportSize();
  const clip = vp.width >= 700 ? { x: 200, y: 20, width: 560, height: 580 } : { x: Math.round(vp.width * 0.08), y: Math.round(vp.height * 0.12), width: Math.round(vp.width * 0.84), height: Math.round(vp.height * 0.56) };
  const hideUi = await page.addStyleTag({ content: "#hud > *:not(#view), #person, #styles, #actions, #railwrap, #railtab, #topbtns, #tray, #wheelstrip, #actrow { visibility: hidden !important }" });
  await page.evaluate(() => window.broski.focus("face")); await page.waitForTimeout(2500);
  await page.evaluate(() => { window.broski.debugFreeze = true; window.broski.debugStill = true; window.broski.blinkHold = true; });
  const adv = async (sec) => { await page.evaluate((s) => window.broski.debugAdvance(s), sec); await page.waitForTimeout(500); };
  const grabG = async (path) => { const buf = await page.screenshot({ clip, path, timeout: 120000 }); const b64 = buf.toString("base64");
    return page.evaluate(async (b64) => { const img = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob()); const w = img.width >> 1, h = img.height >> 1; const c = new OffscreenCanvas(w, h); const g = c.getContext("2d"); g.drawImage(img, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data; const L = new Float32Array(w * h); for (let i = 0; i < w * h; i++) L[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
      const G = new Array(w * h).fill(0); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; G[i] = Math.abs(L[i + 1] - L[i - 1]) + Math.abs(L[i + w] - L[i - w]); } return { w, h, G }; }, b64); };
  const edgeDiff = (a, c, f) => { const x0 = Math.round(a.w * f[0]), y0 = Math.round(a.h * f[1]), x1 = Math.round(a.w * f[2]), y1 = Math.round(a.h * f[3]); let n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * a.w + x; if (Math.abs(a.G[i] - c.G[i]) > 16) n++; } return n; };
  const EYES = [0.2, 0.12, 0.8, 0.5], MOUTH = [0.25, 0.58, 0.75, 0.95];
  for (const [fname, patch] of FACES) {
    await page.evaluate((patch) => { const s = window.broski; s.setFeeling("calm"); s.setFace(null); s.angryHoldUntil = -1; s.setPerson({ ...s.getPerson(), ...patch }); s.debugAdvance(2); }, Object.fromEntries(Object.entries(patch).concat([["freckles", patch.freckles ?? 0]])));
    // the realistic head rebuilds after a short debounce; wait for it, then settle
    await page.waitForTimeout(1500); await adv(3);
    const files = []; const G = {}; const W = {};
    for (const [sname, fn] of STATES) {
      await page.evaluate((src) => { const s = window.broski; s.angryHoldUntil = -1; s.setFace(null); new Function("s", "(" + src + ")(s)")(s); s.debugAdvance(4); }, fn.toString());
      await page.waitForTimeout(400); await adv(1);
      W[sname] = await page.evaluate(() => ({ ang: window.__realAngry, ex: window.__realExpr.map((v) => +v.toFixed(2)) }));
      const f = "/tmp/v57-ag-" + dev + "-" + fname + "-" + sname + ".png"; files.push(f); G[sname] = await grabG(f);
    }
    const st = (n) => [edgeDiff(G.calm, G[n], EYES), edgeDiff(G.calm, G[n], MOUTH)];
    const A = st("angry");
    ok(dev + " " + fname + ": Angry weights drive the face (brow 1, lips pressed, squint, frown)", W.angry.ang[0] >= 0.9 && W.angry.ang[1] >= 0.6 && W.angry.ex[5] >= 0.7 && W.angry.ex[9] >= 0.7, JSON.stringify(W.angry));
    ok(dev + " " + fname + ": Angry changes the FACE (edges in the brow and eye band and in the mouth band, not just colour)", A[0] > 350 && A[1] > 150, "eyes=" + A[0] + " mouth=" + A[1]);
    for (const n of ["delighted", "startled", "deflated"]) { const d = st(n); ok(dev + " " + fname + ": " + n + " changes the face", d[0] > 150 || d[1] > 150, "eyes=" + d[0] + " mouth=" + d[1]); }
    execFileSync("python3", ["-c", "import sys\nfrom PIL import Image\nims=[Image.open(p) for p in sys.argv[2:]]\nw,h=ims[0].size\nc=Image.new('RGB',(w*len(ims),h))\nfor i,im in enumerate(ims): c.paste(im,(i*w,0))\nk=min(1.0,2400/c.width)\nc=c.resize((int(c.width*k),int(c.height*k)))\nc.save(sys.argv[1])", SH + fname + "-" + dev + ".png", ...files]);
  }
  ok(dev + ": no console or page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  await ctx.close();
}
await b.close();
console.log("\nv57 anyface: " + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
