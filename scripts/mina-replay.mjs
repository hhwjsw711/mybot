// Node 24, BrowserBear and FFmpeg. Compare two local production builds.
// node scripts/mina-replay.mjs /tmp/before/dist dist /tmp/mina-take
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { preview } from "vite";
import { defaultPerson, encodePerson, portraits } from "../src/person-params.ts";
import { estimateCues, lipsAt } from "../src/speech-shapes.ts";

const run = promisify(execFile);
const bear = async (...args) => (await run("browserbear", [...args, "--profile", "agent"],
  { timeout: 90000, maxBuffer: 2e6 })).stdout.trim();
const [before, after, folder] = process.argv.slice(2);
assert.ok(before && after && folder, "Pass the before build, after build and a new output folder");
const out = resolve(folder);
const audio = resolve("public/demo/demo-intro.mp3");
const mina = encodePerson({ ...defaultPerson(), ...portraits.Mina });
const fps = 20; // debugAdvance steps the engine in 50 ms increments.
const speechStart = 2.5;

// Use one soundtrack and one set of lip inputs even across different builds.
async function makeTake() {
  const { stdout } = await run("ffmpeg", ["-v", "error", "-i", audio, "-ac", "1", "-ar", "16000",
    "-f", "f32le", "-"], { encoding: "buffer" });
  const samples = new Float32Array(stdout.buffer, stdout.byteOffset, stdout.length / 4);
  const cues = estimateCues("Hi, welcome to the demo. Let me show you what I can do. Sit back and enjoy.", samples.length / 16000);
  const hop = 16000 / fps;
  const rms = Array.from({ length: Math.ceil(samples.length / hop) }, (_, i) =>
    Math.sqrt(samples.subarray(i*hop, (i+1)*hop).reduce((sum,x) => sum + x*x, 0) / hop));
  const loud = Math.max(.02, rms.toSorted((a,b) => a-b)[Math.floor(.9*rms.length)]);
  const pulse = (t, centre, radius) => .5 + .5*Math.cos(Math.PI*Math.min(1, Math.abs(t-centre)/radius));
  return Array.from({ length: 10*fps }, (_, i) => {
    const t = i/fps, j = i - speechStart*fps;
    const level = Math.max(0, Math.min(1, ((rms[j] ?? 0)/loud-.14)/.86))**.75;
    const turn = pulse(t,1.95,1.15) - pulse(t,4.4,1.35) + .42*pulse(t,6.7,1.05);
    return { t, turn, level, lips: lipsAt(cues, j/fps, level), blink: pulse(t,.55,.15),
      smile: .7*pulse(t,5.8,1.1), brow: .85*pulse(t,8,.45), squint: .7*pulse(t,8.9,.4) };
  });
}

// This function runs inside a disposable browser tab. Keep wall time out of
// hair inertia and camera easing, including while the browser encodes frames.
async function capture(take) {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i=0; i<300 && !window.__personReal?.builds; i++) await wait(50);
  if (window.__cards?.style !== "bob") throw Error("Mina did not load");
  const s = window.broski, view = s.canvas;
  await wait(600);
  cancelAnimationFrame(s.raf);
  s.debugFreeze = s.debugStill = s.blinkHold = s.bgOn = true;
  s.debugScale = 1;
  s.time = 0;
  s.clips = [];
  s.setFeeling(null);
  s.portraitLight.enabled = false;
  s.setMaterial(0);
  s.focus("face");
  s.holdLook(0,0,30);
  s.setCamera(0,0,3.35);
  s.camT.c = [...s.camT.t];
  s.setHeadRegion(null);
  s.setSideInset(0,true);
  s.fr = {s:1, y:0};
  view.style.setProperty("width","640px","important");
  view.style.setProperty("height","720px","important");
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 720;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  let level = 0;
  const sample = () => level;
  s.setVoiceSource(sample);
  s.setTracking({yaw:0,pitch:0,roll:0,blinkL:0,blinkR:0,jaw:0});
  s.debugAdvance(4);
  s.pump();
  const builds = s.personStats().builds;
  const frames = [], poses = [];
  for (const f of take) {
    level = f.level;
    sample.lips = f.lips;
    s.setCamera(1.15*f.turn,0,3.35);
    s.setTracking({yaw:-.32*f.turn,pitch:0,roll:0,blinkL:f.blink,blinkR:f.blink,jaw:0});
    s.setRawFace({mouthSmileLeft:f.smile,mouthSmileRight:f.smile,browInnerUp:f.brow,
      eyeSquintLeft:f.squint,eyeSquintRight:f.squint});
    s.debugAdvance(.05);
    s.pump();
    if (view.getContext("webgl2").getError()) throw Error("WebGL error at " + f.t);
    ctx.fillStyle = "#e8e6df";
    ctx.fillRect(0,0,640,720);
    ctx.drawImage(view,0,0,640,720);
    const [jaw,blink,,smile,brow,squint] = window.__realExpr;
    poses.push({t:f.t, yaw:s.pose.yaw, jaw, blink, smile, brow, squint, sway:window.__hairSway.y});
    const image = await new Promise(r => canvas.toBlob(r,"image/webp",.96));
    if (!image || image.type !== "image/webp") throw Error("WebP capture failed");
    frames.push(image);
  }
  // Transfer one local blob instead of round-tripping 200 base64 images.
  const url = URL.createObjectURL(new Blob(frames, {type:"application/octet-stream"}));
  canvas.width = 1280;
  canvas.height = 52;
  ctx.fillStyle = "#162624";
  ctx.fillRect(0,0,1280,52);
  ctx.fillStyle = "#fff";
  ctx.font = "600 21px system-ui";
  ctx.fillText("Mina   /   Before",24,34);
  ctx.fillText("Mina   /   After",664,34);
  return { url, sizes:frames.map(f=>f.size), header:canvas.toDataURL(), poses,
    triangles:window.__cards.hairTris, rebuilds:s.personStats().builds-builds };
}

async function render(dir, name, take) {
  const root = resolve(dir);
  await readFile(resolve(root,"index.html"));
  const server = await preview({ configFile:false, publicDir:false, build:{outDir:root},
    preview:{host:"127.0.0.1",port:0,open:false} });
  let tab;
  try {
    const port = server.httpServer.address().port;
    tab = await bear("open", "http://127.0.0.1:"+port+"/?style=person#p="+mina, "--id");
    const evaluate = js => bear("eval",tab,js);
    // BrowserBear limits the time of each evaluation. Let long captures finish in the tab.
    await evaluate("void ("+capture+")("+JSON.stringify(take)+").then(v=>window.takeResult=v,e=>window.takeResult={error:String(e)})");
    for (let i=0; i<240 && await evaluate("!!window.takeResult")!=="true"; i++)
      await new Promise(r=>setTimeout(r,500));
    assert.equal(await evaluate("!!window.takeResult"),"true","Replay timed out");
    const result = JSON.parse(await evaluate("JSON.stringify(window.takeResult)"));
    if (result.error) throw Error(result.error);
    const {sizes, url, header, poses, triangles, rebuilds} = result;
    assert.equal(sizes.length, take.length);
    assert.equal(rebuilds,0,"Unexpected mesh rebuild");
    for (const key of ["jaw","blink","smile","brow","squint","sway"])
      assert.ok(poses.some(p=>Math.abs(p[key]) > (key === "sway" ? .0001 : .1)), "Missing "+key);
    assert.ok(poses.some(p=>p.yaw>.3) && poses.some(p=>p.yaw<-.3) && poses.at(-1).jaw<.01);
    const dest = resolve(out,name);
    await mkdir(dest);
    const file = resolve(dest,"frames.bin");
    await bear("download",tab,url,name+".bin","--to",file);
    const bytes = await readFile(file);
    assert.equal(bytes.length,sizes.reduce((a,b)=>a+b,0));
    let offset = 0;
    for (const [i,size] of sizes.entries()) {
      await writeFile(resolve(dest,i+".webp"),bytes.subarray(offset,offset+size));
      offset += size;
    }
    await unlink(file);
    // Ignore spring residuals too small to affect a pixel.
    const round = (_, v) => typeof v === "number" ? +v.toFixed(6) : v;
    await writeFile(resolve(dest,"poses.json"),JSON.stringify(poses,round,2));
    await writeFile(resolve(out,"header.png"),Buffer.from(header.split(",")[1],"base64"));
    console.log(name, {frames:sizes.length,triangles,rebuilds});
    return poses;
  } finally {
    if (tab) await bear("close",tab);
    await server.close();
  }
}

const take = await makeTake();
await mkdir(out);
const left = await render(before,"before",take);
const right = await render(after,"after",take);
assert.ok(left.every((p,i)=>p.t===right[i].t && Math.abs(p.yaw-right[i].yaw)<.0001),"Turns out of sync");
let changed = 0;
for (const i of take.keys()) {
  const a = await readFile(resolve(out,"before",i+".webp"));
  const b = await readFile(resolve(out,"after",i+".webp"));
  if (!a.equals(b)) changed++;
}
console.log(changed+" of "+take.length+" frame pairs differ");
if (resolve(before) === resolve(after)) assert.equal(changed,0,"Same build rendered differently");
await run("ffmpeg", ["-v","error","-framerate",String(fps),"-i","before/%d.webp",
  "-framerate",String(fps),"-i","after/%d.webp","-framerate",String(fps),"-i","header.png","-i",audio,
  "-filter_complex","[0:v][1:v]hstack[pair];[2:v][pair]vstack[v];[3:a]adelay="+speechStart*1000+":all=1,apad[a]",
  "-map","[v]","-map","[a]","-t","10","-r",String(fps),"-c:v","libx264","-crf","16","-pix_fmt","yuv420p",
  "-c:a","aac","-movflags","+faststart","mina.mp4"], {cwd:out});
console.log(resolve(out,"mina.mp4"));
