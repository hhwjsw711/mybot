// node scripts/people-mouth-test.mjs [port|prod]
// Exercise the actual WebGL renderer through BrowserBear without a camera or API call.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { defaultPerson, encodePerson, portraits, SKIN } from "../src/person-params.ts";

async function checkMouth(tones) {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  for (let i = 0; i < 100 && !window.__personReal?.ready; i++) await wait(50);
  if (!window.__personReal?.ready) throw Error("People renderer unavailable");
  const scene = window.broski;
  scene.focus("mouth");
  scene.setTracking({ yaw: 0, pitch: 0, roll: 0, blinkL: 0, blinkR: 0, jaw: 1 });
  scene.setRawFace({ jawOpen: 1, mouthPucker: 0.8 });
  await wait(800);

  // The dark mouth interior must form one connected region. Before the fix,
  // two detached regions appeared in the cheeks on either side of it.
  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 240;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const counts = [];
  for (let skin = 0; skin < tones; skin++) {
    const builds = scene.personStats().builds;
    scene.setPerson({ ...scene.getPerson(), skin });
    // Shape rebuilds are debounced. Never measure the previous shade twice.
    for (let i = 0; i < 40 && scene.personStats().builds === builds; i++) await wait(50);
    if (scene.personStats().builds === builds) throw Error("Skin tone did not update");
    await new Promise(resolve => {
      scene.onClipFrame = () => {
        const c = scene.canvas;
        const scale = 480 / c.height;
        ctx.drawImage(c, 240 - c.width * scale / 2, -180, c.width * scale, 480);
        scene.onClipFrame = null;
        resolve();
      };
    });
    if (window.__realExpr[0] < 0.99 || window.__realExpr[10] < 0.7) throw Error("Expected a wide rounded mouth");
    const pixels = ctx.getImageData(0, 0, 480, 240).data;
    const dark = new Uint8Array(480 * 240);
    for (let i = 0; i < dark.length; i++) {
      const j = i * 4;
      // Include the softly lit throat as well as the old (24, 7, 9) cavity colour.
      const r = pixels[j], g = pixels[j+1], b = pixels[j+2];
      if (r >= 20 && r <= 68 && g < 23 && b < 28 && r > 2.35*g && b >= g) dark[i] = 1;
    }
    let regions = 0;
    for (let i = 0; i < dark.length; i++) {
      if (!dark[i]) continue;
      const queue = [i];
      dark[i] = 0;
      for (const p of queue) {
        for (const n of [p-480, p+480, p-1, p+1]) {
          if (Math.abs(n - p) === 1 && Math.floor(n / 480) !== Math.floor(p / 480)) continue;
          if (!dark[n]) continue;
          dark[n] = 0;
          queue.push(n);
        }
      }
      if (queue.length > 20) regions++;
    }
    counts.push(regions);
  }
  return counts;
}

const browser = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 30000 }).trim();
const look = encodePerson({ ...defaultPerson(), ...portraits.Mina, hair: 0 });
const host = process.argv[2] === "prod" ? "https://secret-bass-765.convex.site" : `http://localhost:${Number(process.argv[2] ?? 5173)}`;
const tab = browser("open", `${host}/?style=person#p=${look}`, "--id");
try {
  const counts = JSON.parse(browser("eval", tab, `(${checkMouth})(${SKIN.length})`));
  assert.deepEqual(counts, SKIN.map(() => 1), "Expected one connected mouth interior per skin tone");
  console.log(`People mouth passed on all ${counts.length} skin tones`);
} finally {
  browser("close", tab);
}
