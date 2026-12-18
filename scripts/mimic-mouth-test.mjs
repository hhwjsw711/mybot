// node scripts/mimic-mouth-test.mjs. Replay the same projected mouth at
// several frame rates without requesting a camera or running MediaPipe.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { build } from "esbuild";

const bundle = await build({ entryPoints: ["src/mimic.ts"], bundle: true, format: "esm", write: false });
const { Mimic, ZERO_SAMPLE, lipGap } = await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64"));

// Rotate normalized 3D lip points and project onto the real camera axes.
// Feed the same landmark reader used by Copy face, including phone aspect.
function landmarks(gap, yaw, pitch, roll, slide, w, h) {
  const points = [];
  function landmark(x, y) {
    const u = x * Math.cos(yaw) + y * Math.sin(yaw) * Math.sin(pitch), v = y * Math.cos(pitch);
    return {
      x: .48 + 95 * (u * Math.cos(roll) - v * Math.sin(roll)) / w,
      y: .56 - 95 * (u * Math.sin(roll) + v * Math.cos(roll)) / h,
    };
  }
  points[78] = landmark(-.5, 0); points[308] = landmark(.5, 0);
  points[13] = landmark(0, gap / 2); points[14] = landmark(slide, -gap / 2);
  return points;
}
function projectedGap(gap, yaw, pitch, roll, slide = 0, w = 720, h = 1280) {
  return lipGap(landmarks(gap, yaw, pitch, roll, slide, w, h), w, h);
}

const angle = [.18, .6, -.3, .4, .06];
assert.ok(Math.abs(projectedGap(...angle) - projectedGap(...angle, 1280, 720)) < 1e-6,
  "Phone and landscape cameras should agree on the same projected frame");
assert.equal(lipGap([], 720, 1280), undefined);
assert.equal(lipGap(Array(478).fill({ x: .5, y: .5 }), 720, 1280), undefined);

const rest = { mouthSmileLeft: .08, mouthSmileRight: .06, mouthPucker: .12, mouthFunnel: .04, jawOpen: .03 };
const round = { mouthPucker: .65, mouthFunnel: .54 };
for (const fps of [15, 30, 60]) {
  const mimic = new Mimic();
  let time = 0;
  function sample(scores = {}, gap = .012, yaw = 0, pitch = 0, roll = 0, slide = 0) {
    const raw = { ...rest, ...scores };
    const lip = gap === null ? undefined : projectedGap(gap, yaw, pitch, roll, slide);
    const s = { ...ZERO_SAMPLE, yaw, pitch, roll, lip, jaw: raw.jawOpen, smile: (raw.mouthSmileLeft + raw.mouthSmileRight) / 2 };
    const out = mimic.step(s, time, raw);
    time += 1000 / fps;
    if (out.face) assert.ok(Object.values(out.face).every(v => v >= 0 && v <= 1));
    return out;
  }
  function hold(seconds, ...args) {
    let out;
    for (let i = 0; i < Math.ceil(fps * seconds); i++) out = sample(...args);
    return out;
  }

  mimic.startCalibration();
  // A discarded take must not contaminate the next neutral calibration.
  for (let i = 0; i < 1.8 * fps; i++) sample({ mouthPucker: .38 }, .02, .32 * Math.sin(i));
  assert.ok(mimic.calibrating);
  const neutral = hold(1.9);
  assert.equal(mimic.neutral.mouthPucker, rest.mouthPucker);
  assert.equal(neutral.face.mouthPucker, 0);
  assert.equal(neutral.face.mouthSmileLeft, 0);

  let drift = 0;
  for (let i = 0; i < 3 * fps; i++) {
    const yaw = .72 * Math.sin(i * 4 / fps);
    const bias = .21 * Math.abs(yaw);
    const out = sample({ mouthSmileLeft: .08 + bias, mouthPucker: .12 + bias, mouthFunnel: .04 + bias }, .012, yaw, -.2, .2);
    drift = Math.max(drift, out.face.mouthSmileRight, out.face.mouthPucker, out.face.mouthFunnel);
    assert.equal(out.dominant, null);
    assert.equal(out.track.jaw, 0);
  }
  assert.ok(drift < .04, "Head turns should not trigger lip motion: " + drift);
  const half = hold(.6, { mouthSmileLeft: .6 }, .012, .54).face;
  assert.ok(half.mouthSmileRight > .75 && half.mouthSmileLeft === 0, "Mirror a deliberate half smile");
  const closed = hold(.6, { ...round, jawOpen: .12 }).face;
  assert.ok(closed.mouthPucker > .84 && closed.mouthFunnel < .1, "Sealed lips should pucker");
  assert.equal(closed.jawOpen, 0, "A jaw score cannot pull apart a measured kiss");
  const open = hold(.2, round, .18).face;
  assert.ok(open.mouthFunnel > .84 && open.mouthPucker < .1, "Open lips should funnel within 200 ms");
  assert.ok(open.jawOpen > .24 && open.jawOpen < .29, "Tracked oo should match the rendered speech preview");
  for (let i = 0; i < fps * 2; i++) {
    const yaw = .74 * Math.sin(5 * i / fps);
    const face = sample({ ...round, jawOpen: .17 }, .18, yaw, -.38, .3, yaw * .1).face;
    assert.ok(Math.abs(face.jawOpen - open.jawOpen) < .01, "Turning should not pump the jaw");
  }
  const kiss = hold(.2, { ...round, jawOpen: .14 }, .012, -.7, -.3, .4, -.06).face;
  assert.equal(kiss.jawOpen, 0, "Close the jaw within 200 ms even as the lips slide sideways on a turn");
  assert.ok(kiss.mouthPucker > .8 && kiss.mouthFunnel < .1);
  const smile = { mouthSmileLeft: .56, mouthSmileRight: .56, jawOpen: .11 };
  const grin = hold(.6, smile, .18).face;
  assert.ok(grin.jawOpen > .11 && grin.jawOpen < .16, "A normal toothy smile keeps the jaw nearly closed");
  assert.equal(hold(.3, smile).face.jawOpen, 0, "A closed smile should not expose teeth");
  assert.ok(hold(.4, smile, .56).face.jawOpen > .9, "Still allow a broad laugh");
  const front = hold(.6, round, .1);
  const turned = hold(.6, round, .1, .74, -.38, .3);
  assert.ok(Math.abs(turned.face.mouthFunnel - front.face.mouthFunnel) < .04);
  assert.ok(Math.abs(turned.track.jaw - front.track.jaw) < .01);
  const plain = hold(.7, { jawOpen: .3 }, .18);
  assert.equal(plain.face.mouthFunnel + plain.face.mouthPucker, 0, "An open jaw alone is not a rounded vowel");
  assert.ok(plain.track.jaw > .9);
  mimic.reset();
  mimic.startCalibration();
  hold(2, {}, null);
  const fallback = hold(.5, { mouthPucker: .8 }, null);
  assert.ok(fallback.face.mouthPucker > .95, "Still support a blendshape-only source");
  assert.ok(hold(.5, { mouthFunnel: .8 }, null).face.mouthFunnel > .95);
  const firstSeal = hold(.5, { ...round, jawOpen: .15 }, 0).face;
  assert.ok(firstSeal.jawOpen === 0 && firstSeal.mouthPucker > .6, "Zero is a real closure before the first open frame");
  hold(.5, round, .18);
  const sealed = hold(1, round, 0).face;
  assert.ok(sealed.mouthPucker > .6 && sealed.mouthFunnel < .1, "Sealed lips remain sealed after a measured gap");
  assert.equal(mimic.step(ZERO_SAMPLE, time).face, null);
  mimic.reset();
  mimic.startCalibration();
  for (let i = 0; i < 2 * fps; i++) sample({ mouthPucker: .12 + .045 * Math.sin(1.7 * i) });
  const noisy = hold(.6, { mouthPucker: .19 });
  assert.equal(noisy.face.mouthPucker, 0, "Suppress the observed resting variation");
  console.log(fps + " fps", { drift, pucker: closed.mouthPucker, funnel: open.mouthFunnel,
    halfSmile: half.mouthSmileRight, kissJaw: kiss.jawOpen, roundJaw: open.jawOpen, grinJaw: grin.jawOpen });
}

// Optional: node scripts/mimic-mouth-test.mjs <Vite dev port>. Replay the
// detector callback, mood and WebGL paths together, with all capture stubbed.
async function replay(points, rest, round) {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  for (let i = 0; i < 180 && !window.__personReal?.ready; i++) await wait(50);
  const scene = window.broski, live = window.broskiLive, hub = live.hub;
  const { ShoulderTracker } = await import("/src/shoulders.ts");
  ShoulderTracker.prototype.sample = () => null;
  let emit;
  hub.acquire = async () => null;
  hub.loadLandmarker = async () => null;
  hub.subscribe = (_, callback) => { emit = callback; };
  scene.debugFreeze = scene.debugStill = scene.blinkHold = true;
  live.setMimic(true);
  for (let i = 0; i < 20 && !emit; i++) await wait(20);
  const frames = {};
  let t = performance.now();
  async function pose(label, scores, gap = .012) {
    const lm = Object.assign(Array(478).fill({ x: .5, y: .5 }), points(gap, 0, 0, 0, 0, 640, 480));
    const categories = Object.entries({ ...rest, ...scores }).map(([categoryName, score]) => ({ categoryName, score }));
    const matrix = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
    const frame = { facialTransformationMatrixes: [{ data: matrix }], faceBlendshapes: [{ categories }], faceLandmarks: [lm] };
    for (let i = 0; i < (label === "rest" ? 65 : 30); i++) emit(frame, t += 1000 / 30);
    scene.debugAdvance(.35);
    await new Promise(resolve => { scene.onClipFrame = () => { scene.onClipFrame = null; resolve(); }; });
    frames[label] = { weights: scene.faceWeights(), expr: [...window.__realExpr], side: [...window.__realSide] };
  }
  await pose("rest", {});
  await pose("wink", { eyeBlinkLeft: .94 });
  await pose("blink", { eyeBlinkLeft: .92, eyeBlinkRight: .92 });
  await pose("brow", { browOuterUpLeft: .9 });
  await pose("raise", { browInnerUp: .9 });
  await pose("wide", { eyeWideLeft: .88, eyeWideRight: .88 });
  await pose("closed", { mouthSmileLeft: .56, mouthSmileRight: .56 });
  await pose("downLeft", { browDownLeft: .85 });
  await pose("downRight", { browDownRight: .85 });
  await pose("frown", { mouthFrownLeft: .8 });
  await pose("cheek", { cheekSquintLeft: .82 });
  await pose("smile", { mouthSmileLeft: .56, mouthSmileRight: .56 }, .18);
  await pose("oo", round, .18);
  await pose("kiss", { ...round, jawOpen: .14 });
  live.setMimic(false);
  return { frames, error: scene.canvas.getContext("webgl2").getError() };
}

if (process.argv[2]) {
  const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 30000 }).trim();
  const tab = bear("open", "http://127.0.0.1:" + Number(process.argv[2]) + "/?style=person", "--id");
  try {
    const call = "(" + replay + ")(" + landmarks + "," + JSON.stringify(rest) + "," + JSON.stringify(round) + ")";
    const { frames: f, error } = JSON.parse(bear("eval", tab, call));
    assert.equal(error, 0);
    for (const [label, frame] of Object.entries(f)) {
      if (label !== "smile" && label !== "oo") assert.ok(frame.expr[0] < .01, label + " opened a closed mouth");
    }
    assert.ok(f.wink.expr[2] > .95 && f.wink.expr[1] < .3 && Math.min(...f.blink.expr.slice(1, 3)) > .95);
    assert.ok(f.brow.weights.browOuterUpRight > .65 && f.brow.weights.browOuterUpLeft < .1);
    assert.ok(f.raise.expr[4] > .8 && f.wide.expr[6] > .8 && f.wide.expr[7] > .8);
    assert.ok(f.closed.expr[3] > .5 && f.closed.expr[10] < .01);
    assert.ok(f.downLeft.side[4] < .1 && f.downLeft.side[5] > .9);
    assert.ok(f.downRight.side[5] < .1 && f.downRight.side[4] > .9);
    assert.ok(f.frown.side[3] > .9 && f.frown.side[2] < .3 && f.frown.expr[9] > .6);
    assert.ok(f.cheek.side[7] > .9 && f.cheek.side[6] < .1 && f.cheek.expr[5] > .15);
    assert.ok(f.smile.expr[0] > .1 && f.smile.expr[0] < .2 && f.smile.expr[3] > .5);
    assert.ok(f.oo.expr[0] > .23 && f.oo.expr[0] < .35 && f.oo.weights.mouthFunnel > .8);
    assert.ok(f.kiss.weights.mouthPucker > .8);
    console.log(Object.keys(f).length + " simulated camera poses passed through Copy face and the People renderer");
  } finally { bear("close", tab); }
}
