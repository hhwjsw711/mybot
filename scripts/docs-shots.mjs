// Retake the Layers screenshots in public/docs/img with BrowserBear's agent profile.
// Usage: node scripts/docs-shots.mjs http://localhost:5173
// Needs cwebp and ImageMagick. The agent browser window should be about 1280 px wide.
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";

const base = process.argv[2] ?? "http://localhost:5173";
const out = "public/docs/img";
const run = (cmd, ...args) => execFileSync(cmd, args, { encoding: "utf8", timeout: 120000 }).trim();
const bear = (...args) => run("browserbear", ...args, "--profile", "agent");
const names = ["final", "mesh", "normals", "colour", "shadows", "light", "parts"];
mkdirSync(out, { recursive: true });

const tab = bear("open", base + "/?style=person", "--id");
const js = body => bear("eval", tab, `(async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms));const $=s=>document.querySelector(s);${body}})()`);
function save(name, crop, width) {
  const png = "/tmp/docs-shot-" + name + ".png";
  bear("shot", tab, png);
  const args = [png];
  if (crop) args.push("-crop", crop, "+repage");
  run("magick", ...args, "-resize", width + "x", png);
  run("cwebp", "-quiet", "-q", "82", png, "-o", out + "/" + name + ".webp");
  rmSync(png);
}

try {
  // Desktop: the open inspector, then one square of the face per layer.
  const [width, , ratio] = JSON.parse(js(`
    for (let i = 0; i < 200 && !window.__personReal?.ready; i++) await wait(75);
    $("#gear").click(); await wait(500);
    $("#tab-look").click(); await wait(300);
    $("#breakdown").click(); await wait(300);
    $("#layers").scrollIntoView({block:"end"});
    return JSON.stringify([innerWidth, innerHeight, devicePixelRatio]);`));
  // The face sits in the middle of the stage left of the 392 px inspector.
  const side = 480 * ratio, left = Math.round(((width - 408) / 2 - 220) * ratio), top = 160 * ratio;
  for (const [i, name] of names.entries()) {
    js(`const b = document.querySelectorAll("#passes button")[${i}];
      if (b.getAttribute("aria-pressed") !== "true") b.click();
      await wait(900); return 1;`);
    save("layer-" + name, `${side}x${side}+${left}+${top}`, 480);
    if (name === "mesh") save("layers-desktop", "", 1280);
  }

  // Phone: Parts on Baymax inside a 390 x 780 frame.
  js(`const f = document.createElement("iframe");
    f.width = 390; f.height = 780; f.style.cssText = "border:0;position:fixed;inset:0 auto auto 0";
    f.src = "/?style=baymax"; document.body.replaceChildren(f);
    await wait(2500);
    const d = f.contentDocument, q = s => d.querySelector(s);
    q("#morebtn").click(); await wait(400);
    [...d.querySelectorAll("#moremenu button")].find(b => b.textContent.trim() === "Edit").click(); await wait(600);
    q("#tab-look").click(); await wait(300);
    q("#breakdown").click(); await wait(600);
    q("#layers").scrollIntoView({block:"end"}); await wait(600);
    return 1;`);
  save("layers-phone", `${390 * ratio}x${780 * ratio}+0+0`, 780);
} finally {
  bear("close", tab);
}
console.log("Saved " + (names.length + 2) + " images to " + out);
