// Regenerate the link preview from a local build with BrowserBear.
// npm run preview, then node scripts/og.mjs http://localhost:4173/
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { defaultPerson, portraits } from "../src/person-params.ts";

const base = new URL(process.argv[2] ?? "http://localhost:4173/");
if (!["localhost", "127.0.0.1"].includes(base.hostname)) throw Error("Use a local preview");
const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], { encoding: "utf8", timeout: 30000 }).trim();
// Use a same-origin wrapper so the app sees a fixed-size portrait viewport.
const tab = bear("open", new URL("/visi-license.txt", base).href, "--id");
const evaluate = expr => bear("eval", tab, expr);
try {
  const size = Number(evaluate(`(${render})(${JSON.stringify({ ...defaultPerson(), ...portraits.Nola })})`));
  // Transfer the PNG in chunks below the BrowserBear output limit.
  let image = "";
  for (let i = 0; i < size; i += 75000) image += evaluate(`window.cardData.slice(${i}, ${i + 75000})`);
  if (!image.startsWith("iVBOR") || image.length !== size) throw Error("Incomplete preview image");
  writeFileSync("public/og.png", Buffer.from(image, "base64"));
} finally {
  bear("close", tab);
}

async function render(person) {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const frame = document.createElement("iframe");
  frame.width = 400;
  frame.height = 540;
  document.body.replaceChildren(frame);
  frame.src = "/?style=person";
  const win = frame.contentWindow;
  for (let i = 0; i < 150 && !win.__personReal?.ready; i++) await wait(60);
  if (!win.__personReal?.ready) throw Error("People did not load");
  const scene = win.broski;
  scene.debugFreeze = scene.debugStill = scene.blinkHold = true;
  scene.debugScale = 1;
  scene.setPerson(person);
  scene.setHeadRegion(null);
  scene.bgOn = true;
  const font = new FontFace("Bricolage", "url(/fonts/bricolage.woff2)", { weight: "400 800" });
  document.fonts.add(await font.load());

  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fbfbf6";
  ctx.fillRect(0, 0, 1200, 630);
  ctx.fillStyle = "#1b1c18";
  ctx.font = "800 115px Bricolage";
  ctx.letterSpacing = "-5px";
  ctx.fillText("Avatar", 52, 289);
  ctx.font = "500 36px Bricolage";
  ctx.letterSpacing = "-1px";
  ctx.fillText("Eight 3D styles.", 60, 363);
  ctx.fillText("Your expressions.", 60, 405);

  const looks = [
    ["broski", "warm", -.18, "#ebe6de"], ["person", "warm", .2, "#e5d8c8"],
    ["visor", "calm", .2, "#e1e6de"], ["visi", "listening", -.25, "#193333"],
    ["feelings", "curious", -.2, "#e4eacf"], ["alloy", "curious", .24, "#273c4b"],
    ["clay", "delighted", .25, "#f4d8c9"], ["joystick", "thinking", .16, "#fae6c4"],
  ];
  for (const [i, [style, mood, yaw, tint]] of looks.entries()) {
    scene.setStyle(style);
    scene.setFeeling(mood);
    scene.setCamera(yaw, .025, scene.isPortrait ? 5.6 : 4.9);
    scene.debugAdvance(2);
    await wait(450);
    const x = 449 + (i % 4) * 182, y = (i < 4 ? 72 : 326) + (i % 2 ? 20 : -20);
    const w = 170, h = 242, shot = scene.canvas;
    const zoom = scene.isPortrait ? 1.49 : style === "visi" ? 1.25 : 1.14;
    const scale = Math.max(w / shot.width, h / shot.height) * zoom;
    const dw = scale * shot.width, dh = scale * shot.height;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 28);
    ctx.clip();
    ctx.fillStyle = tint;
    ctx.fillRect(x, y, w, h);
    // Read the WebGL pixels during the draw, before the browser clears them.
    await new Promise(resolve => {
      scene.onClipFrame = () => {
        scene.onClipFrame = null;
        ctx.drawImage(shot, x + (w - dw) / 2, y + (h - dh) / 2 + (scene.isPortrait ? 35 : 5), dw, dh);
        resolve();
      };
    });
    ctx.restore();
  }
  window.cardData = canvas.toDataURL("image/png").split(",")[1];
  return window.cardData.length;
}
