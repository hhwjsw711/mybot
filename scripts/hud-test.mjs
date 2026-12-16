// HUD verification. Usage: node scripts/hud-test.mjs <baseUrl> <prefix>
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4174/";
const pre = process.argv[3] ?? "v3-local";
const out = "/workspace/broski-3d-site-shots";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const inter = (a, b) => a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;
const results = [];
const log = (o) => { results.push(o); console.log(JSON.stringify(o)); };

async function controls(page) {
  return page.evaluate(() => {
    const sel = ["#styles button", "#gear", "#info", "#joy", "#actions .act", "#wheel:not([hidden]) .wi", "#wheelstrip:not([hidden]) .wi"];
    const els = sel.flatMap((s) => [...document.querySelectorAll(s)]);
    return els.filter((e) => e.getBoundingClientRect().width > 0 && !e.closest("[hidden]")).map((e) => {
      const r = e.getBoundingClientRect();
      const name = e.id || e.dataset.gesture || e.dataset.style || e.textContent.trim();
      return { name, x: r.x, y: r.y, width: r.width, height: r.height };
    });
  });
}
function overlaps(list) {
  const bad = [];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    // style chips live in a horizontal scroller; chips scrolled out of view are clipped, skip pairs both inside #styles
    if (inter(a, b)) bad.push(a.name + " x " + b.name);
  }
  return bad;
}

const vps = [
  ["iphone13", { ...devices["iPhone 13"], defaultBrowserType: undefined }, true],
  ["w375", { viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, true],
  ["w430", { viewport: { width: 430, height: 932 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 }, true],
  ["desktop", { viewport: { width: 1440, height: 900 } }, false],
];
for (const [name, opts, touch] of vps) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(base, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  const cdp = touch ? await ctx.newCDPSession(page) : null;
  const styles = await page.$$eval("#styles button", (bs) => bs.map((b) => b.dataset.style));
  for (const st of styles) {
    await page.click('#styles button[data-style="' + st + '"]', { force: true });
    await page.waitForTimeout(700);
    let list = await controls(page);
    // style chips: only count those visible within the scroller viewport
    const sc = await page.locator("#styles").boundingBox();
    list = list.filter((c) => !(c.x + c.width > sc.x + sc.width + 1 || c.x < sc.x - 1));
    const bad = overlaps(list);
    const small = list.filter((c) => c.width < 44 || c.height < 44).map((c) => c.name + " " + Math.round(c.width) + "x" + Math.round(c.height));
    // joystick touch/mouse drag to the right
    const kb = await page.locator("#knob").boundingBox();
    const cx = kb.x + kb.width / 2, cy = kb.y + kb.height / 2;
    await page.evaluate(() => window.broski.resetView());
    const before = await page.evaluate(() => window.broski.poseState());
    const sy0 = await page.evaluate(() => window.scrollY);
    if (touch) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: cx, y: cy }] });
      for (let i = 1; i <= 8; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: cx + i * 5, y: cy }] });
    } else {
      await page.mouse.move(cx, cy); await page.mouse.down();
      for (let i = 1; i <= 8; i++) await page.mouse.move(cx + i * 5, cy);
    }
    await page.waitForTimeout(800);
    const kd = await page.locator("#knob").boundingBox();
    const during = await page.evaluate(() => window.broski.poseState());
    const sy1 = await page.evaluate(() => window.scrollY);
    if (touch) await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); else await page.mouse.up();
    await page.waitForTimeout(600);
    const ka = await page.locator("#knob").boundingBox();
    // action button: Smile
    await page.click('#actions .act[data-gesture="smile"]');
    await page.waitForTimeout(300);
    const smileActive = (await page.evaluate(() => window.broski.activeGestures())).includes("smile");
    const smileLit = await page.locator('#actions .act[data-gesture="smile"]').evaluate((b) => b.classList.contains("playing"));
    await page.waitForTimeout(1800);
    // wheel: tap open, tap pick Tilt
    await page.click("#wheelbtn");
    await page.waitForTimeout(300);
    const wheelOpen = await page.locator("#wheel").isVisible();
    const wlist = await controls(page);
    const wbad = overlaps(wlist);
    await page.click('#wheel .wi[data-gesture="tilt"]');
    await page.waitForTimeout(300);
    const tiltActive = (await page.evaluate(() => window.broski.activeGestures())).includes("tilt");
    const wheelClosedAfterPick = !(await page.locator("#wheel").isVisible());
    const f = (n) => Number(n.toFixed(3));
    log({ vp: name, style: st, overlaps: bad, wheelOverlaps: wbad, smallTargets: small,
      knobDX: f(kd.x - kb.x), knobBack: f(ka.x - kb.x), yaw: [f(before.yaw), f(during.yaw)], bodyX: f(during.x), scrollY: [sy0, sy1],
      smileActive, smileLit, wheelOpen, tiltActive, wheelClosedAfterPick });
  }
  if (name === "iphone13" || name === "desktop") {
    await page.click('#styles button[data-style="broski"]', { force: true });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(500);
    await page.screenshot({ path: out + "/" + pre + "-" + name + "-hud.png" });
    await page.click("#wheelbtn"); await page.waitForTimeout(400);
    await page.screenshot({ path: out + "/" + pre + "-" + name + "-wheel.png" });
    await page.keyboard.press("Escape");
  }
  if (name === "desktop") {
    // keyboard
    await page.evaluate(() => window.broski.resetView());
    const b0 = await page.evaluate(() => window.broski.poseState());
    await page.keyboard.down("d"); await page.waitForTimeout(800);
    const b1 = await page.evaluate(() => window.broski.poseState());
    await page.keyboard.up("d"); await page.waitForTimeout(800);
    const b2 = await page.evaluate(() => window.broski.poseState());
    await page.keyboard.down("ArrowLeft"); await page.waitForTimeout(800);
    const b3 = await page.evaluate(() => window.broski.poseState());
    await page.keyboard.up("ArrowLeft");
    const keys = {};
    for (const [k, g] of [["1", "smile"], ["2", "nod"], ["3", "think"], ["4", "winkRight"]]) {
      await page.keyboard.press(k); await page.waitForTimeout(250);
      keys[k] = (await page.evaluate(() => window.broski.activeGestures())).includes(g);
      await page.waitForTimeout(2600);
    }
    await page.keyboard.press("q"); await page.waitForTimeout(200);
    const qOpen = await page.locator("#wheel").isVisible();
    await page.keyboard.press("Escape"); await page.waitForTimeout(200);
    const escClosed = !(await page.locator("#wheel").isVisible());
    const f = (n) => Number(n.toFixed(3));
    log({ vp: "desktop-keys", dYaw: [f(b0.yaw), f(b1.yaw)], dBodyX: f(b1.x), releasedBodyX: f(b2.x), arrowLeftYaw: f(b3.yaw), actionKeys: keys, qOpen, escClosed });
  }
  // ASCII color modes + guide
  if (name === "iphone13" || name === "desktop") {
    await page.click('#styles button[data-style="ascii"]', { force: true });
    await page.click("#gear"); await page.waitForTimeout(400);
    for (const m of ["truecolor", "green", "amber", "duotone"]) {
      await page.selectOption("#asciiColor", m); await page.waitForTimeout(900);
      await page.screenshot({ path: out + "/" + pre + "-" + name + "-ascii-" + m + ".png" });
    }
    await page.screenshot({ path: out + "/" + pre + "-" + name + "-panel.png" });
    await page.click("#panel .close");
    await page.click("#info"); await page.waitForTimeout(900);
    await page.screenshot({ path: out + "/" + pre + "-" + name + "-guide.png" });
  }
  log({ vp: name, errors });
  await ctx.close();
}
await browser.close();
