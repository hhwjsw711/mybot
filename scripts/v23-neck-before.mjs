// 1.17.0: neck baseline on a given build (run once on the 1.16.0 + test hooks build): metrics and close-ups.
// usage: node scripts/v23-neck-before.mjs <base> <tag: before|after>
import { chromium } from "playwright-core";
import { POSES, CAMS, neckProbe, closeup } from "./_neck.mjs";
const base = process.argv[2] ?? "http://localhost:4197/", tag = process.argv[3] ?? "before";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await (await b.newContext({ viewport: { width: 1024, height: 760 } })).newPage();
const styles = ["broski", "glow", "orb", "clay", "feelings", "joystick", "ascii"];
const out = {};
for (const st of styles) {
  await page.goto(base + "?style=" + st, { waitUntil: "networkidle" }); await page.waitForTimeout(700);
  for (const [pn, pose] of Object.entries(POSES)) for (const [cn, cam] of Object.entries(CAMS)) {
    if (cn !== "front" && !["front", "tilt-up", "tilt-down", "three-quarter", "down-left"].includes(pn)) continue;
    const r = await neckProbe(page, pose, cam); out[st + "/" + pn + "/" + cn] = r;
    if (cn === "front" && ["broski", "orb", "feelings"].includes(st) && ["tilt-up", "tilt-down", "three-quarter"].includes(pn)) await closeup(page, "/workspace/broski-3d-site-shots/v23-neck-" + tag + "-" + st + "-" + pn + ".png");
  }
}
await b.close();
const rows = Object.entries(out);
let gapsT = 0, seamMax = 0; for (const [, r] of rows) { gapsT += r.gaps; seamMax = Math.max(seamMax, r.seam); }
for (const [k, r] of rows) console.log(k.padEnd(34), "seam", String(r.seam).padStart(6), "ref", String(r.headRef).padStart(5), "gaps", r.gaps, "bnd", r.boundary);
console.log("TOTAL gaps", gapsT, "max seam", seamMax, "mean seam", (rows.reduce((a, [, r]) => a + r.seam, 0) / rows.length).toFixed(2));
