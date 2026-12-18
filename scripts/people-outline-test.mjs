// node scripts/people-outline-test.mjs <released preview port> <candidate port>
// Compare the real WebGL alpha masks without enabling camera or microphone.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { defaultPerson, encodePerson, portraits } from "../src/person-params.ts";

async function trace(poses,look) {
  const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
  for (let i=0; i<120 && !window.__personReal?.ready; i++) await wait(50);
  if (!window.__personReal?.ready) throw Error("Realistic head unavailable");
  const scene = window.broski;
  scene.debugFreeze = scene.debugStill = scene.debugMask = scene.blinkHold = true;
  scene.debugScale = 1;
  scene.canvas.style.setProperty("width","720px","important");
  scene.canvas.style.setProperty("height","760px","important");
  scene.setHeadRegion(null);
  scene.setFeeling("calm");
  scene.setPerson(look);
  await wait(500);
  scene.focus("face");
  scene.camT.c = scene.camT.t = [0,-.28,0];
  scene.debugPose = { yaw:0,pitch:0,roll:0 };
  scene.debugAdvance(2);
  await wait(280);
  // Remove the intro crop easing before sampling the first pose.
  scene.fr = {s:1, y:0};
  scene.setSideInset(0,true);
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 760;
  const ctx = canvas.getContext("2d", {willReadFrequently:true});
  if (scene.canvas.clientWidth!==720 || scene.canvas.clientHeight!==760)
    throw Error("Failed to match viewports");
  const results = [];
  for (const {camera,yaw,pitch} of poses) {
    scene.setCamera(camera,.015,3.65);
    scene.debugPose = { yaw, pitch, roll:0 };
    await new Promise(resolve => {
      scene.onClipFrame = () => {
        const c = scene.canvas, width = c.width*760/c.height;
        ctx.clearRect(0,0,720,760);
        ctx.drawImage(c,(720-width)/2,0,width,760);
        scene.onClipFrame = null;
        resolve();
      };
    });
    if (scene.canvas.getContext("webgl2").getError()) throw Error("WebGL error");
    const pixels = ctx.getImageData(0,330,720,260).data;
    // Track the longest contiguous opaque span. A nod can legitimately
    // leave background between the underside of the chin and the neck.
    const rows = [];
    let previous;
    for (let y=0; y<260; y++) {
      let left=0, right=0, start=0;
      for (let x=0; x<=720; x++) {
        if (x<720 && pixels[(y*720+x)*4+3]>=128) continue;
        if (x-start>right-left) { left=start; right=x; }
        start=x+1;
      }
      if (!left || right===720 || right-left<100) throw Error("Broken or cropped silhouette at row "+(330+y));
      if (previous && Math.min(previous[1],right)-Math.max(previous[0],left)<40)
        throw Error("Disconnected head at row "+(330+y));
      previous=[left,right];
      rows.push(left,right);
    }
    results.push(rows);
  }
  return results;
}

const browser = (...args) => execFileSync("browserbear", [...args,"--profile","agent"], {
  encoding:"utf8", timeout:60000, maxBuffer:2000000,
}).trim();
const steps = Array.from({length:15},(_,i) => (i-7)/7);
const poses = [
  ...steps.map(t => ({ camera:Math.PI/2, yaw:0, pitch:t*.31 })),
  ...steps.map(t => ({ camera:0, yaw:t*.76, pitch:0 })),
  ...steps.map(t => ({ camera:.61, yaw:t*.72, pitch:-.28 })),
];

function render(port, look) {
  const tab = browser("open",`http://localhost:${port}/?style=person#p=${encodePerson(look)}`,"--id");
  try {
    return JSON.parse(browser("eval",tab,`(${trace})(${JSON.stringify(poses)},${JSON.stringify(look)})`));
  } finally {
    browser("close",tab);
  }
}

const ports = process.argv.slice(2).map(Number);
assert.ok(ports.length===2 && ports.every(port => port>0 && port<=65535), "Pass two preview ports");
for (const beard of [0,3]) {
  const look = { ...defaultPerson(),...portraits.Andre, hair:0, beard, stubble:0 };
  const [before,after] = ports.map(port => render(port,look));
  assert.equal(before.length,poses.length);
  assert.equal(after.length,poses.length);
  const shift = after.map((rows,f) => rows.map((value,i) => Math.abs(value-before[f][i])));
  // The silhouette of a long beard can overlap the upper neckline.
  // Check the shirt immediately below it (y=565..589) separately.
  const collar = Math.max(...shift.map(row => Math.max(...row.slice(470))));
  const jaw = shift.flatMap(row => row.slice(0,470)).sort((a,b) => a-b);
  const p95 = jaw[Math.floor(jaw.length*.95)];
  const changed = jaw.filter(value => value>0).length;
  console.log({beard, poses:poses.length, collar, p95, changed, samples:jaw.length});
  assert.ok(collar<=1,"Lower collar moved");
  if (beard) {
    assert.ok(changed>0 && p95<=12,"Expected only a local change in beard shape");
  } else {
    assert.ok(jaw.at(-1)<=1,"Bare jaw or neck moved");
  }
}
