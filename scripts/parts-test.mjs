// BrowserBear renders each style in a real WebGL canvas. No camera or speech.
import {execFileSync} from "node:child_process";
import assert from "node:assert/strict";
const base = new URL(process.argv[2] || "http://127.0.0.1:47521/");
const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], {encoding:"utf8",timeout:90000}).trim();
async function verify(width) {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const frame = document.createElement("iframe");
  document.body.replaceChildren(frame);
  frame.width = width;
  frame.height = 820;
  await new Promise(resolve => { frame.onload = resolve; frame.src = "/?style=gloss&mouth=on&bg=off"; });
  const win = frame.contentWindow;
  const doc = win.document;
  const el = id => doc.getElementById(id);
  const hit = id => el(id).click();
  const check = (ok, label) => { if (!ok) throw Error(width + " " + label); };
  const scene = win.broski;
  scene.debugStill = scene.debugFreeze = scene.blinkHold = true;
  scene.debugScale = .6;
  scene.debugPose = {yaw:0,pitch:0,roll:0};
  const sample = document.createElement("canvas");
  sample.width = 90; sample.height = 130;
  const ctx = sample.getContext("2d", {willReadFrequently:true});
  const read = () => {
    scene.pump();
    ctx.clearRect(0, 0, 90, 130);
    ctx.drawImage(el("view"), 0, 0, 90, 130);
    return ctx.getImageData(0, 0, 90, 130).data;
  };
  const diff = (a,b) => a.reduce((total,v,i)=>total+Number(Math.abs(v-b[i])>12),0);
  hit("gear"); hit("tab-look");
  await wait(380);
  const changes = {};
  for (const item of el("styles").children) {
    const style = item.dataset.style;
    scene.setStyle(style);
    await wait(280);
    for (let i=0;i<130 && (el("breakdown").disabled || (style==="visi" && !scene.visi));i++) await wait(50);
    check(!el("breakdown").disabled && el("breakdown").offsetWidth,style+" unavailable");
    hit("breakdown");
    if (style !== "person") {
      check(scene.material.parts===1,style+" opens on Parts");
      hit("parts-view");
      check(!scene.material.parts && el("passes").children[0].getAttribute("aria-pressed")==="true",style+" tap Parts off");
    }
    hit("parts-view");
    await wait(100);
    // Lumi and Baymax are framed differently, so the next style glides into place.
    for (let i=0, unit=0;i<60 && Math.abs(scene.headBox().rx-unit)>.001;i++) {unit = scene.headBox().rx; await wait(50);}
    check(!el("part-names").hidden && scene.material.parts===1 && scene.material.layer===0,style+" parts");
    check(el("layers").scrollWidth<=el("layers").clientWidth+1,style+" overflow");
    const parts = read();
    const slider = el("layer-mix");
    const slide = v => {slider.value = v; slider.dispatchEvent(new win.Event("input"));};
    slide(50);
    const half = read();
    check(scene.material.parts===.5,style+" slider");
    slide(0);
    const final = read();
    const delta = diff(parts,final);
    changes[style] = delta;
    check(delta>150 && diff(parts,half)>40 && diff(half,final)>40,style+" unchanged "+delta);
    if (style==="person") {
      el("passes").children[1].click();
      const mesh = read();
      slide(50);
      const split = read();
      check(scene.material.meshReveal===.5 && el("part-names").hidden, "mesh reveal");
      slide(0);
      const bare = read();
      check(diff(mesh,split)>50 && diff(split,bare)>50 && diff(bare,final)<50,"mesh blend");
    }
    hit("parts-view");
    hit("tab-state"); await wait(35);
    check(el("layers").hidden && !scene.material.parts && !scene.material.layer,style+" leaked");
    hit("tab-look");
  }
  return JSON.stringify(changes);
}
const tab = bear("open",base.origin+"/?style=gloss","--id");
try {
  for(const width of [390,1280]) {
    const results = JSON.parse(bear("eval", tab, "("+verify.toString()+")("+width+")"));
    assert.equal(Object.keys(results).length,9);
    console.log(width,"CSS pixels, 9 styles, parts, blend, reset and layout passed",results);
  }
} finally { bear("close",tab); }
