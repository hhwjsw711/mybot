// Offline check of src/mimic.ts against Riley's labelled take (features.json = MediaPipe output per frame, see /workspace/broski-3d-site-test/riley).
import { build } from "esbuild"; import fs from "fs"; import path from "path"; import os from "os";
const out = path.join(os.tmpdir(), "mimic-bundle.mjs");
await build({ entryPoints: ["src/mimic.ts"], bundle: true, format: "esm", outfile: out, logLevel: "error" });
const { Mimic } = await import(out);
const F = JSON.parse(fs.readFileSync("/workspace/broski-3d-site-test/riley/features.json", "utf8"));
const rows = fs.readFileSync("/tmp/riley-research/frames.csv", "utf8").split("\n").slice(1).filter(Boolean).map((l) => l.match(/("[^"]*"|[^,]*)(,|$)/g).map((x) => x.replace(/,$/, "").replace(/^"|"$/g, "")));
const labels = rows.map((r) => r[3]);
const ASPECT = 360 / 640;   // features.json stores unscaled landmark ratios from a 640x360 clip; the page scales y by height and x by width
const A = (b, x, y) => (b[x] + b[y]) / 2, D = Math.PI / 180;
const toSample = (f) => { const b = f.bs; return { yaw: f.yaw * D, pitch: f.pitch * D, roll: f.roll * D, jaw: b.jawOpen, lip: f.lip * ASPECT, eye: ((f.eyeL + f.eyeR) / 2) * ASPECT, eyeWide: A(b, "eyeWideLeft", "eyeWideRight"), squint: A(b, "eyeSquintLeft", "eyeSquintRight"), blinkL: b.eyeBlinkLeft, blinkR: b.eyeBlinkRight, smile: A(b, "mouthSmileLeft", "mouthSmileRight"), browUp: Math.max(b.browInnerUp, A(b, "browOuterUpLeft", "browOuterUpRight")), browDown: A(b, "browDownLeft", "browDownRight"), frown: A(b, "mouthFrownLeft", "mouthFrownRight") }; };
const S = F.map(toSample);
const want = { Neutral: null, Smile: "delighted", Surprise: "startled", Glare: "angry", Snarl: "angry" };
export function run(calFrames, hold) {
  const m = new Mimic(); m.startCalibration(); let t = 0; const res = [];
  for (const i of calFrames) { m.step(S[i], t); t += 1000 / 30; }
  if (m.calibrating) throw new Error("calibration did not finish");
  for (let i = 0; i < S.length; i++) { const o = m.step(S[i], t); t += 1000 / 30; res.push({ i, lab: labels[i], dom: o.dominant, ...o.strength, mouth: o.mouth, wide: o.wide, mix: o.mix, track: o.track }); }
  return res;
}
const modes = { "A neutral hold (frame 0)": Array(50).fill(0), "B relaxed frames 4.3-5.9 s": Array.from({ length: 50 }, (_, k) => 130 + k) };
const report = {};
for (const [name, cf] of Object.entries(modes)) {
  const res = run(cf); report[name] = res;
  console.log("== calibration", name);
  const g = {}; for (const r of res) (g[r.lab] ??= []).push(r);
  for (const [lab, l] of Object.entries(g)) {
    const doms = {}; for (const r of l) doms[r.dom ?? "none"] = (doms[r.dom ?? "none"] ?? 0) + 1;
    const ok = l.filter((r) => r.dom === want[lab]).length;
    console.log(lab.padEnd(9), "n=" + l.length, "expected", want[lab] ?? "none", "match", Math.round((100 * ok) / l.length) + "%", JSON.stringify(doms));
  }
  // timeline every 0.5 s
  console.log(res.filter((r) => r.i % 15 === 0).map((r) => (r.i / 30).toFixed(1) + ":" + (r.lab[0]) + ">" + (r.dom ?? "-")).join(" "));
  const falseAngry = res.filter((r) => r.dom === "angry" && (r.lab === "Smile" || r.lab === "Neutral")).length;
  console.log("angry while labelled Smile/Neutral:", falseAngry, " | max mouth in Surprise:", Math.max(...res.filter((r) => r.lab === "Surprise").map((r) => r.mouth)).toFixed(2), " mouth>=0.8 frames in Surprise:", res.filter((r) => r.lab === "Surprise" && r.mouth >= 0.8).length);
}
fs.writeFileSync("/tmp/v21-sim.json", JSON.stringify(report));
