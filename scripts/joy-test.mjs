// Joystick checks. Usage: node scripts/joy-test.mjs <baseUrl> [shotPrefix]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4173/";
const pre = process.argv[3] ?? "v2-local";
const out = "/workspace/broski-3d-site-shots";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const box = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
async function run(label, ctxOpts, touch) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(base, { waitUntil: "networkidle" });
  const ids = await page.$$eval("#styles button", (bs) => bs.map((b) => b.dataset.style));
  const swatches = await page.$$eval("#swatches button", (bs) => bs.map((b) => b.textContent));
  console.log(label, "styles:", ids.join(","), "| swatches:", swatches.join(","));
  const cdp = touch ? await ctx.newCDPSession(page) : null;
  for (const id of ids) {
    await page.click('#styles button[data-style="' + id + '"]');
    await page.waitForTimeout(900);
    // (a) overlap check against every visible button and the hint
    const joy = await page.locator("#joy").boundingBox();
    const others = await page.$$eval("button, #hint, #joywrap span, #credits a", (els) => els.filter((e) => !e.closest("[hidden]") && e.getBoundingClientRect().width > 0).map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent.trim().slice(0, 20), x: r.x, y: r.y, width: r.width, height: r.height }; }));
    const hits = others.filter((o) => box(joy, o)).map((o) => o.t);
    // reset view
    await page.evaluate(() => window.broski.resetView());
    await page.locator("#joy").evaluate((el) => el.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(300);
    const before = await page.evaluate(() => window.broski.poseState());
    const camBefore = await page.evaluate(() => window.broski.cameraState());
    const knobBefore = await page.locator("#knob").boundingBox();
    const cx = knobBefore.x + knobBefore.width / 2, cy = knobBefore.y + knobBefore.height / 2;
    const sy0 = await page.evaluate(() => window.scrollY);
    if (touch) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: cx, y: cy, id: 1 }] });
      for (let i = 1; i <= 8; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: cx + i * 5, y: cy, id: 1 }] });
    } else {
      await page.mouse.move(cx, cy); await page.mouse.down();
      for (let i = 1; i <= 8; i++) await page.mouse.move(cx + i * 5, cy);
    }
    await page.waitForTimeout(900);
    const knobDuring = await page.locator("#knob").boundingBox();
    const during = await page.evaluate(() => window.broski.poseState());
    const sy1 = await page.evaluate(() => window.scrollY);
    const camAfter = await page.evaluate(() => window.broski.cameraState());
    await page.screenshot({ path: out + "/" + pre + "-" + label + "-" + id + "-drag.png", fullPage: false });
    if (touch) await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); else await page.mouse.up();
    await page.waitForTimeout(900);
    const knobAfter = await page.locator("#knob").boundingBox();
    const f = (n) => Number(n.toFixed(3));
    console.log(JSON.stringify({ vp: label, style: id, overlap: hits, knobDX: f(knobDuring.x - knobBefore.x), knobBackDX: f(knobAfter.x - knobBefore.x),
      yawBefore: f(before.yaw), yawDuring: f(during.yaw), bodyX: f(during.x), scrollY: [sy0, sy1], cameraMoved: JSON.stringify(camBefore) !== JSON.stringify(camAfter) }));
  }
  // viewport screenshot (top)
  await page.click('#styles button[data-style="' + ids[0] + '"]');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(800);
  await page.screenshot({ path: out + "/" + pre + "-" + label + ".png", fullPage: true });
  console.log(label, "errors:", JSON.stringify(errors));
  await ctx.close();
}
await run("mobile", { ...devices["iPhone 13"], defaultBrowserType: undefined }, true);
await run("desktop", { viewport: { width: 1440, height: 900 } }, false);
await browser.close();
