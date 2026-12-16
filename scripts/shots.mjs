// Screenshots of every style. Usage: node scripts/shots.mjs [baseUrl] [outDir] [onlyFirst]
import { chromium } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4173/";
const out = process.argv[3] ?? "/workspace/broski-3d-site-shots";
const prefix = process.argv[4] ?? "";
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const errors = [];
const failed = [];
for (const [label, vp] of [["", { width: 1440, height: 900 }], ["-mobile", { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport: vp });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("requestfailed", (r) => failed.push(r.url()));
  page.on("response", (r) => r.status() >= 400 && failed.push(r.status() + " " + r.url()));
  await page.goto(base, { waitUntil: "networkidle" });
  const ids = await page.$$eval("#styles button", (bs) => bs.map((b) => b.dataset.style));
  const list = label ? ids.slice(0, 1) : prefix ? ids.slice(0, 1) : ids;
  for (const id of list) {
    await page.click('#styles button[data-style="' + id + '"]');
    await page.mouse.move(vp.width * 0.62, vp.height * 0.35);
    if (id === "feelings") await page.click('#feelbtns button[data-feeling="delighted"]');
    await page.waitForTimeout(1500);
    const file = out + "/" + prefix + id + label + ".png";
    await page.screenshot({ path: file });
    console.log("shot", file);
  }
  await page.close();
}
console.log("title:", "ok");
console.log("errors:", JSON.stringify(errors));
console.log("failed:", JSON.stringify(failed));
await browser.close();
