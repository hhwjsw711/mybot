
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4174/";
const SH = "/workspace/broski-3d-site-shots/v19-";
const T = "/workspace/broski-3d-site-test/face0.y4m";
for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone";
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required", "--use-file-for-fake-video-capture=" + T] });
  const ctx = await b.newContext({ ...(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } }), permissions: ["camera", "microphone"] });
  // existing user who had the old default (preview shown) saved
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("broski-campreview", "on"); sessionStorage.setItem("seeded", "1"); } } catch {} });
  const page = await ctx.newPage(); const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  const tap = (s) => (mobile ? page.tap(s) : page.click(s));
  const pv = () => page.evaluate(() => { const p = document.getElementById("campreview"); const r = p.getBoundingClientRect(); const v = document.getElementById("camvideo"); const cs = getComputedStyle(p);
    return { hiddenAttr: p.hidden, cls: p.className, opacity: cs.opacity, display: cs.display, onScreen: r.right > 0 && r.left < innerWidth && r.bottom > 0, videoTime: +v.currentTime.toFixed(2), paused: v.paused, vw: v.videoWidth,
      tracking: window.broski.isTracking(), cam: window.broskiLive.camera(), dot: document.querySelector("#cambtn").classList.contains("live"), ls: localStorage.getItem("broski-campreview"), mig: localStorage.getItem("broski-campreview-v131"),
      cap: document.getElementById("livebar").hidden ? null : document.getElementById("livetext").textContent }; });
  const waitCam = async () => { for (let i = 0; i < 50; i++) { await page.waitForTimeout(400); if ((await pv()).tracking) return; } };
  await page.goto(base + "?style=orb", { waitUntil: "networkidle" }); await page.waitForTimeout(800);
  await tap("#cambtn"); await waitCam(); await page.waitForTimeout(1500);
  const a = await pv(); console.log(vp, "camera on (migrated from old 'on')", JSON.stringify(a));
  await page.screenshot({ path: SH + "camera-hidden-" + vp + ".png" });
  // long press to show
  const r = await page.locator("#cambtn").boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await page.mouse.down(); await page.waitForTimeout(850); await page.mouse.up(); await page.waitForTimeout(400);
  const shown = await pv(); console.log(vp, "after long-press", JSON.stringify({ ...shown, tracking: shown.tracking, cam: shown.cam }));
  await page.screenshot({ path: SH + "camera-shown-" + vp + ".png" });
  // long press again to hide
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await page.mouse.down(); await page.waitForTimeout(850); await page.mouse.up(); await page.waitForTimeout(1600);
  console.log(vp, "after 2nd long-press", JSON.stringify(await pv()));
  // settings checkbox
  await tap("#gear"); await page.waitForTimeout(400);
  await tap("#camprevtoggle"); await page.waitForTimeout(400);
  const setShown = await pv();
  await page.screenshot({ path: SH + "settings-" + vp + ".png" });
  await tap("#camprevtoggle"); await page.waitForTimeout(300);
  const setHidden = await pv();
  console.log(vp, "settings", JSON.stringify({ shownLs: setShown.ls, shownOnScreen: setShown.onScreen, hiddenLs: setHidden.ls, hiddenOnScreen: setHidden.onScreen }));
  await page.keyboard.press("Escape"); await tap("#gear").catch(() => {}); await page.waitForTimeout(300);
  // reload keeps hidden; user sets shown, reload keeps shown
  await page.reload({ waitUntil: "networkidle" }); await page.waitForTimeout(600);
  await tap("#cambtn"); await waitCam(); await page.waitForTimeout(1200);
  const re = await pv();
  // short tap still turns camera off
  await tap("#cambtn"); await page.waitForTimeout(400);
  const off = await pv();
  console.log(vp, "reload", JSON.stringify({ ls: re.ls, onScreen: re.onScreen, tracking: re.tracking }), "shortTapOff", JSON.stringify({ cam: off.cam, hiddenAttr: off.hiddenAttr }), "errors", JSON.stringify(errs));
  await b.close();
}
