import { chromium, devices } from "playwright-core";
const base = "http://localhost:4191/"; const SH = "/workspace/broski-3d-site-shots/v20-";
const ids = ["headroom","aurora","halftone","cyc","contour","synth","riso","warp","mercury","rain","chroma"];
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage(); const errs = []; page.on("pageerror", (e) => errs.push(e.message));
let n = 0;
for (const id of ids) {
  n++; const nn = String(n).padStart(2, "0");
  for (const st of ["ascii", "broski"]) {
    await page.goto(base + "?style=" + st + "&bgq=1&bg=" + id, { waitUntil: "networkidle" }); await page.waitForTimeout(500);
    await page.evaluate(() => { const l = window.broskiBg.layer; l.fixedTime = 7.3; l.forceE = 0.8; window.broski.setAssist("speaking"); });
    await page.waitForTimeout(1500);
    await page.addStyleTag({ content: "#hud,#railwrap,#statecap{visibility:hidden!important}" });
    await page.waitForTimeout(150);
    await page.screenshot({ path: "/tmp/ascii-" + st + "-" + nn + "-" + id + ".png" });
  }
}
console.log("errs", JSON.stringify(errs));
await b.close();
