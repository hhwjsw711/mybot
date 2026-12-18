// Run with Node 24. No camera or voice service needed.
import assert from "node:assert/strict";
import { shoulderPose, ShoulderTracker } from "../src/shoulders.ts";
import { estimateCues, timedCues, lipsAt } from "../src/speech-shapes.ts";
import { clampPerson, decodePerson, encodePerson, defaultPerson, portraits, P_KEYS } from "../src/person-params.ts";
import { steadyJaw } from "../src/mouth.ts";

// Hold a vowel with a small camera wobble, then open and close quickly.
for (const fps of [15, 30, 60]) {
  const ms = 1000 / fps;
  let previous = 0.5, motion = 0, filtered = 0;
  for (let i = 0; i < 2 * fps; i++) {
    const current = 0.5 + 0.01 * Math.sin(2 * Math.PI * 6.25 * i / fps);
    const jaw = steadyJaw(current, previous, ms);
    motion += (current - 0.5) ** 2;
    filtered += (jaw - 0.5) ** 2;
    previous = jaw;
  }
  assert.ok(filtered < motion * 0.7, `Unsteady jaw at ${fps} fps`);
  for (const [v, last] of [[0.1, 0.12], [0.97, 0.95], [0.55, 0], [0.3, 1], [0, 1], [1, 0]]) {
    assert.equal(steadyJaw(v, last, ms), v);
  }
}
for (const ms of [0, -1, 100, 950]) assert.equal(steadyJaw(0.5, 0.49, ms), 0.5);
console.log("Copy face jaw holds, quick syllables and tracking gaps passed");

const points = Array(11).fill(null).concat({ x: .75, y: .6, visibility: 1 }, { x: .25, y: .4, visibility: 1 });
assert.equal(shoulderPose(points, 2).roll, Math.atan2(.6 - .4, 1));
assert.equal(shoulderPose(points, 1).roll, .32);
points[11].y = .1;
assert.equal(shoulderPose(points, 1).roll, -.32);
assert.equal(shoulderPose([], 1), null);
assert.equal(shoulderPose(points, NaN), null);
const tracker = new ShoulderTracker();
tracker.detector = { detectForVideo: () => ({ landmarks: [points] }), close() {} };
const camera = { videoWidth: 640, videoHeight: 480 };
assert.equal(tracker.sample(camera, 1000).x, 0);
points[11].x -= .1;
points[12].x -= .1;
assert.ok(tracker.sample(camera, 1120).x > 0);
points[11].visibility = .2;
assert.equal(shoulderPose(points, 1), null);
assert.ok(tracker.sample(camera, 1250));
assert.equal(tracker.sample(camera, 1500), null);
tracker.stop();

const timing = { characters: ["M","o","e"], character_start_times_seconds: [0,.3,.6], character_end_times_seconds: [.3,.6,.9] };
assert.deepEqual(timedCues({ ...timing, character_end_times_seconds: [.1] }), []);
for (const cues of [timedCues(timing), estimateCues("moe", .9)]) {
  assert.equal(lipsAt(cues, .05, 1).press, 1);
  assert.ok(lipsAt(cues, .35, 1).round > .8);
  assert.ok(lipsAt(cues, .7, 1).stretch > .7);
  assert.equal(lipsAt(cues, .35, 0).jaw, 0);
  assert.equal(lipsAt(cues, 1, 1), undefined);
}
const phrase = timedCues({ characters: ["p","h","o","t","h"], character_start_times_seconds:[0,.1,.2,.3,.4], character_end_times_seconds:[.1,.2,.3,.4,.5] });
assert.deepEqual(phrase.map(c=>c.sound), ["ph","o","th"]);
assert.ok(lipsAt(phrase,.04,1).bite>.85 && lipsAt(phrase,.35,1).tongue>.9);
assert.equal(lipsAt(phrase,.35,0).tongue,0);
for (const preset of Object.values(portraits)) {
  const person = { ...defaultPerson(), ...preset };
  assert.deepEqual(decodePerson(encodePerson(person)), person);
  for (const firstMissing of ["stubble", "beard", "lipGloss"]) {
    const offset = P_KEYS.indexOf(firstMissing);
    const old = Buffer.from(encodePerson(person), "base64url").subarray(0,offset+1);
    const known = Object.fromEntries(P_KEYS.slice(0,offset).map(k => [k,person[k]]));
    assert.deepEqual(decodePerson(old.toString("base64url")), { ...defaultPerson(), ...known });
  }
}
assert.equal(clampPerson({ liner: 101, stubble: -5 }).liner, 100);
console.log("Shoulder motion, speech and portrait compatibility passed");

import { eyeAim, followLid } from "../src/person-eyes.ts";
const origin = [0, 0, 0];
assert.deepEqual(eyeAim([0, 0, 1], origin, 1, -1, 0), { yaw: .35, pitch: -.25 });
assert.equal(eyeAim([1, 0, -1], origin, 0, 0, 1).yaw, 0);
assert.ok(eyeAim([0, 0, 1], [.03, 0, 0], 0, 0, 1).yaw < 0);
assert.ok(followLid(-.2, 0, 0).closed > 0);
assert.ok(followLid(.2, 0, 0).wide > 0);
assert.deepEqual(followLid(.2, 1, 1), { closed: 1, wide: 0 });
console.log("Eye contact, gaze and full closure passed");

// Tilting or shrugging must never stretch the segment between the two pivots.
import { neckPose, neckBase, skullBase } from "../src/neck.ts";
const length = Math.hypot(skullBase.y - neckBase.y, skullBase.z - neckBase.z);
for (const yaw of [-1.3, -.7, 0, .7, 1.3]) for (const pitch of [-.8, -.32, 0, .32, .8]) {
  for (const roll of [-.73, 0, .73]) for (const shoulder of [-.32, 0, .32]) {
    const n = neckPose({ yaw, pitch, roll, lift: .15, lean: .12 }, shoulder);
    assert.ok(Math.abs(Math.hypot(n.x, n.y, n.z) - length) < 1e-7);
    assert.ok(Math.abs(n.pitch) <= .395 && Math.abs(n.roll) <= .57);
    assert.ok(Math.abs(n.torsoYaw + n.yaw) <= .94);
    const rest = neckPose({ yaw, pitch, roll, lift: 0, lean: 0 }, shoulder);
    assert.deepEqual({ ...n, lift: 0, lean: 0 }, rest);
  }
}
assert.equal(neckPose({ yaw: 0, pitch: 0, roll: .18, lift: 0, lean: 0 }, .18).roll, 0);
const nod = { yaw: 0, pitch: -.41, roll: 0, lift: 0, lean: 0 };
assert.ok(neckPose({ ...nod, yaw: .7 }, 0).pitch > neckPose(nod, 0).pitch);
assert.equal(neckPose({ ...nod, yaw: .7, pitch: -.12 }, 0).pitch, -.12);
console.log("225 neck and shoulder combinations passed");
