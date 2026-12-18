// node scripts/mimic-mouth-test.mjs. Replay the same projected mouth at
// several frame rates without requesting a camera or running MediaPipe.
import assert from "node:assert/strict";
import { build } from "esbuild";

const bundle = await build({ entryPoints: ["src/mimic.ts"], bundle: true, format: "esm", write: false });
const { Mimic, ZERO_SAMPLE } = await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64"));

const rest = { mouthSmileLeft: .08, mouthSmileRight: .06, mouthPucker: .12, mouthFunnel: .04, jawOpen: .03 };
const round = { mouthPucker: .65, mouthFunnel: .54 };
for (const fps of [15, 30, 60]) {
  const mimic = new Mimic();
  let time = 0;
  function sample(scores = {}, gap = .012, yaw = 0, pitch = 0, roll = 0) {
    const raw = { ...rest, ...scores };
    // Camera axes for a rotated vertical lip segment and horizontal mouth.
    const height = Math.hypot(Math.cos(pitch), Math.sin(yaw) * Math.sin(pitch));
    const lip = gap * height / Math.cos(yaw);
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
  const closed = hold(.6, round).face;
  assert.ok(closed.mouthPucker > .84 && closed.mouthFunnel < .1, "Sealed lips should pucker");
  const open = hold(.2, round, .18).face;
  assert.ok(open.mouthFunnel > .84 && open.mouthPucker < .1, "Open lips should funnel within 200 ms");
  const front = hold(.6, round, .1);
  const turned = hold(.6, round, .1, .74, -.38, .3);
  assert.ok(Math.abs(turned.face.mouthFunnel - front.face.mouthFunnel) < .04);
  assert.ok(Math.abs(turned.track.jaw - front.track.jaw) < .01);
  const plain = hold(.7, { jawOpen: .3 }, .18);
  assert.equal(plain.face.mouthFunnel + plain.face.mouthPucker, 0, "An open jaw alone is not a rounded vowel");
  assert.ok(plain.track.jaw > .9);
  mimic.reset();
  mimic.startCalibration();
  hold(2, {}, 0);
  const fallback = hold(.5, { mouthPucker: .8 }, 0);
  assert.ok(fallback.face.mouthPucker > .95, "Still support a blendshape-only source");
  assert.ok(hold(.5, { mouthFunnel: .8 }, 0).face.mouthFunnel > .95);
  hold(.5, round, .18);
  const sealed = hold(1, round, 0).face;
  assert.ok(sealed.mouthPucker > .6 && sealed.mouthFunnel < .1, "Sealed lips remain sealed after a measured gap");
  assert.equal(mimic.step(ZERO_SAMPLE, time).face, null);
  mimic.reset();
  mimic.startCalibration();
  for (let i = 0; i < 2 * fps; i++) sample({ mouthPucker: .12 + .045 * Math.sin(1.7 * i) });
  const noisy = hold(.6, { mouthPucker: .19 });
  assert.equal(noisy.face.mouthPucker, 0, "Suppress the observed resting variation");
  console.log(fps + " fps", { drift, pucker: closed.mouthPucker, funnel: open.mouthFunnel, halfSmile: half.mouthSmileRight });
}
