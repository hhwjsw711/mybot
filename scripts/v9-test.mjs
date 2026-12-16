import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4174/";
const vp = process.argv[3] ?? "desktop";
const mobile = vp === "iphone";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await browser.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errs = []; page.on("pageerror", (e) => errs.push(e.message));
const st = () => page.evaluate(() => {
  const chip = document.querySelector("#styles button.on");
  let chipInView = null;
  if (chip) { const a = chip.getBoundingClientRect(), b = document.getElementById("styles").getBoundingClientRect(); chipInView = a.left >= b.left - 1 && a.right <= b.right + 1; }
  return { style: window.broski.styleId ?? (chip && chip.dataset.style), chip: chip && chip.dataset.style, chipInView, stripHidden: document.getElementById("wheelstrip").hidden, wheelOpen: !document.getElementById("wheel").hidden, saved: localStorage.getItem("broski-style") };
});
await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(900);
console.log("fresh", JSON.stringify(await st()));
await page.screenshot({ path: "/workspace/broski-3d-site-shots/v9-default-feelings-" + vp + ".png" });
await page.evaluate(() => document.querySelector('#styles button[data-style="glow"]').click());
await page.reload({ waitUntil: "networkidle" }); await page.waitForTimeout(700);
console.log("afterPickingGlow+reload", JSON.stringify(await st()));
await page.goto(base + "?style=ascii", { waitUntil: "networkidle" }); await page.waitForTimeout(700);
console.log("urlAscii", JSON.stringify(await st()));
await page.goto(base + "?style=bogus", { waitUntil: "networkidle" }); await page.waitForTimeout(700);
console.log("urlBogus", JSON.stringify(await st()));
console.log("errors", JSON.stringify(errs));
await browser.close();
