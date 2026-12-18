// Run with Node 24. Check bounds and fallbacks independently of camera and WebGL.
import assert from "node:assert/strict";
import { PortraitFit } from "../src/portrait-fit.ts";

const position = new Float32Array(5330 * 3);
position[4323*3] = .024; position[1774*3] = -.024;
const shapes = Array.from({ length: 11 }, () => new Float32Array(position.length));
const rig = { position, shapes };
function frame(dx = 0, gap = 0) {
  const positions = Array.from({ length: 478 }, () => ({ x: dx, y: 0, z: 0 }));
  positions[61].x -= .39; positions[291].x += .39;
  positions[14].y = gap;
  return positions;
}
const rest = { jawOpen: 0, mouthPucker: 0, mouthFunnel: 0, browInnerUp: 0 };
for (const part of ["eyeBlink","eyeSquint","eyeWide","browDown","mouthSmile","mouthFrown","mouth","jaw"]) {
  for (const side of ["Left","Right"]) rest[part + side] = 0;
}
for (const hz of [15,30,60]) {
  const fit = new PortraitFit();
  for (let i = 1; i <= hz; i++) fit.calibrate(frame(i === 2 ? .15 : 0), i === hz);
  let now = 0;
  function check(weights, points, turn = 0) {
    const out = { ...rest, ...weights };
    fit.refine(rig, points, out, turn, now += 1000 / hz, 43);
    assert.ok(Object.values(out).every(n => n >= 0 && n <= 1 && Number.isFinite(n)));
    return out;
  }
  assert.equal(check({}, frame()).jawExtend, 0);
  assert.ok(fit.stats.error.lips < 1e-6, "one outlier must not bias calibration");
  for (const sign of [-1,1]) {
    const side = sign < 0 ? "mouthLeft" : "mouthRight";
    let out;
    for (let i = 0; i < hz; i++) out = check({ [side]: .4 }, frame(.13 * sign));
    assert.ok(out[side] > .4 && out[side] <= .641, "correct the prior toward the mirrored target within bounds");
  }
  const wide = check({ jawOpen: 1 }, frame(0, .64));
  assert.ok(wide.jawExtend > .95);
  assert.equal(check({ jawOpen: 1 }, frame()).jawExtend, 0);
  assert.ok(Math.abs(check({ jawOpen: 1, eyeBlinkLeft: 1 }, frame(0,.64)).jawExtend - .25) < 1e-6);
  const corrupt = frame();
  corrupt[13].y = NaN;
  for (const [points, turn] of [[undefined,0], [[],0], [corrupt,0], [frame(4),0], [frame(.1),.75]]) {
    assert.deepEqual(check({ mouthLeft: .3 }, points, turn), { ...rest, mouthLeft: .3 });
    assert.equal(fit.stats, null);
  }
  fit.reset();
  assert.deepEqual(check({}, frame()), rest);
}
console.log("Direct fit median, mirrored corrections, jaw bounds, blinks, occlusion, reset and head turns passed at 15, 30 and 60 fps");
