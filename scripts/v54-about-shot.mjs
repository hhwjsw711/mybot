// 1.25.8: screenshots of the About chat text. usage: node scripts/v54-about-shot.mjs [base] [tag]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4310/"; const tag = process.argv[3] ?? "";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const vp of ["desktop", "iphone"]) {
  const ctx = await b.newContext(vp === "iphone" ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
  await page.evaluate(() => { document.getElementById("guide").open = true; for (const d of document.querySelectorAll("details.srcs")) d.open = true; });
  const li = page.locator("#below li", { hasText: "Voice (ear)" }).first();
  await li.scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
  await page.screenshot({ path: "/workspace/broski-3d-site-shots/v54-about-chat-" + vp + tag + ".png" });
  console.log(vp + ": " + (await li.innerText()));
  await ctx.close();
}
await b.close();
