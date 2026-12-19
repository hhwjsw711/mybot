// node scripts/zoom-test.mjs 48465
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

const base = "http://127.0.0.1:" + Number(process.argv[2] || 48465);
const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"],
  { encoding: "utf8", timeout: 90000 }).trim();

async function verify(width, height, looks) {
  const frame = document.createElement("iframe");
  frame.width = width;
  frame.height = height;
  document.body.replaceChildren(frame);
  await new Promise(resolve => { frame.onload = resolve; frame.src = "/?style=feelings"; });
  const w = frame.contentWindow, b = w.broski, c = b.canvas;
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  b.debugStill = b.debugFreeze = b.blinkHold = true;
  b.debugScale = .55;
  let count = 0;
  function check(ok, name) {
    if (!ok) throw Error(width + " / " + b.styleId + " / " + name);
    count++;
  }
  for (const look of looks) {
    b.setStyle(look);
    b.debugAdvance(3);
    await wait(720);
    check(b.isPortrait ? b.realActive() : look !== "visi" || b.visi, "renderer ready");
    const rect = c.getBoundingClientRect(), start = b.headBox();
    const x = rect.left + start.x, y = rect.top + start.y;
    const touch = (type, id, dx) => c.dispatchEvent(new w.PointerEvent("pointer"+type,
      {pointerType:"touch", pointerId:id, clientX:x+dx, clientY:y, bubbles:true}));
    c.setPointerCapture = () => {};
    try {
      touch("down",1,-15); touch("down",2,15);
      touch("move",1,-60); touch("move",2,60);
      touch("up",1,-60); touch("move",2,70); touch("up",2,70);
    } finally { delete c.setPointerCapture; }
    await wait(620);
    const pinched = b.headBox();
    check(Math.abs(pinched.rx/start.rx-4)<.08 && b.cameraState().yaw===0, "4x pinch without orbit");
    check(Math.hypot(pinched.x-start.x,pinched.y-start.y)<5, "pinch midpoint");
    c.dispatchEvent(new w.WheelEvent("wheel",{clientX:x,clientY:y,deltaY:-2400,cancelable:true}));
    await wait(650);
    const close = b.headBox();
    check(Math.abs(close.rx/start.rx-16)<.2 && b.canRecenter, "16x wheel zoom");
    check(Math.hypot(close.x-start.x,close.y-start.y)<9, "wheel focus");
    check(b.gl.getError()===0, "WebGL");
    c.dispatchEvent(new w.MouseEvent("dblclick",{bubbles:true}));
    await wait(680);
    check(!b.canRecenter && Math.abs(b.headBox().rx/start.rx-1)<.05, "double click restores size");
  }
  return count;
}

for (const [width,height] of [[390,844],[1280,800]]) {
  const tab = bear("open",base+"/visi-license.txt","--id");
  try {
    let result = 0;
    for (const looks of [["feelings","broski","clay"],["joystick","person","alloy"],["visor","visi","baymax","lumi"]]) {
      result += Number(bear("eval",tab,"("+verify+")("+width+","+height+","+JSON.stringify(looks)+")"));
    }
    assert.equal(result,70);
    console.log(width, result, "zoom checks passed");
  } finally { bear("close",tab); }
}
