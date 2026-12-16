// Renders each style's canvas headlessly into /tmp/og-<style>.png for the OG card.
import { chromium } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4174/";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1100, height: 1000 } });
await page.goto(base, { waitUntil: "networkidle" });
await page.addStyleTag({ content: "#hud{display:none!important} #hint{display:none!important}" });
for (const id of ["broski", "glow", "clay", "feelings", "joystick", "ascii"]) {
  await page.evaluate((s)=>document.querySelector('#styles button[data-style="' + s + '"]').click(), id);
  if (id === "feelings") await page.evaluate(()=>window.broski.setFeeling('delighted'));
  await page.mouse.move(400, 300);
  await page.waitForTimeout(1500);
  await page.locator("#view").screenshot({ path: "/tmp/og-" + id + ".png" });
  console.log("og", id);
}
await browser.close();
