
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4174/";
const SH = "/workspace/broski-3d-site-shots/v15-";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone";
  const ctx = await browser.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  const tap = (s) => (mobile ? page.tap(s) : page.click(s));
  const R = (s) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), b: Math.round(r.bottom), r: Math.round(r.right) }; }, s);
  const info = () => page.evaluate(() => { const b = window.broski; const hb = b.headBox(); const cr = document.getElementById("view").getBoundingClientRect(); const t = document.getElementById("tray");
    return { assist: b.assist, mouthOn: b.mouthOn, mouth: b.mouthState(), fx: b.fxState(), trayOpen: !t.hidden, headBottom: Math.round(cr.top + hb.y + hb.ry), headTop: Math.round(cr.top + hb.y - hb.ry), trayTop: Math.round(t.getBoundingClientRect().top),
      cap: document.getElementById("statecap").hidden ? null : document.getElementById("statecap").textContent, capVis: getComputedStyle(document.getElementById("statecap")).display !== "none" && !document.getElementById("statecap").hidden,
      pressed: [...document.querySelectorAll("#staterow .st.on")].map((x) => x.dataset.state) }; });
  await page.goto(base + "?style=orb", { waitUntil: "networkidle" }); await page.waitForTimeout(900);
  const rows = await page.evaluate(() => ({ rail: [...document.querySelectorAll("#styles button")].map((b) => b.textContent.trim()).join("|"), states: [...document.querySelectorAll("#staterow .st")].map((b) => b.dataset.state).join(",") }));
  console.log(vp, "rows", JSON.stringify(rows));
  await tap("#wheelbtn"); await page.waitForTimeout(500);
  console.log(vp, "trayRects", JSON.stringify({ tray: await R("#tray"), act: await R("#actrow"), st: await R("#staterow"), feel: await R("#wheelstrip"), mouth: await R("#mouthtoggle"), x: await R("#trayclose"), actions: await R("#actions") }));
  console.log(vp, "default", JSON.stringify(await info()));
  const scrollTo = (st) => page.evaluate((st) => document.querySelector('#staterow .st[data-state="' + st + '"]').scrollIntoView({ inline: "center", block: "nearest" }), st);
  for (const [style, st] of [["orb", "searching"], ["orb", "loading"], ["clay", "thinking"], ["feelings", "error"], ["ascii", "speaking"], ["glow", "done"], ["broski", "offline"], ["orb", "enter"]]) {
    await page.evaluate((s) => window.broski.setStyle(s), style);
    await scrollTo(st); await tap('#staterow .st[data-state="' + st + '"]'); await page.waitForTimeout(st === "error" ? 1700 : 1300);
    const i = await info();
    console.log(vp, style, st, JSON.stringify({ assist: i.assist, open: i.trayOpen, cap: i.cap, capVis: i.capVis, pressed: i.pressed, mouth: i.mouth, fx: i.fx, headBottom: i.headBottom, headTop: i.headTop, trayTop: i.trayTop }));
    await page.screenshot({ path: SH + style + "-" + st + "-" + vp + ".png" });
  }
  // sticky toggle-off by tapping same state, then Idle
  await tap('#staterow .st[data-state="enter"]'); await page.waitForTimeout(300);
  console.log(vp, "retapClears", (await info()).assist);
  await scrollTo("thinking"); await tap('#staterow .st[data-state="thinking"]'); await page.waitForTimeout(200);
  await tap('#wheelstrip .wi[data-feeling="startled"]'); await page.waitForTimeout(700);
  console.log(vp, "stateWithFeeling", JSON.stringify({ assist: (await info()).assist, face: await page.evaluate(() => window.broski.faceState().id) }));
  await page.screenshot({ path: SH + "orb-thinking-feeling-" + vp + ".png" });
  await scrollTo("idle"); await tap('#staterow .st[data-state="idle"]'); await page.waitForTimeout(300);
  console.log(vp, "idleClears", (await info()).assist);
  // mouth toggle + persistence
  await tap("#mouthtoggle"); await page.waitForTimeout(400);
  const off = await info();
  await page.reload({ waitUntil: "networkidle" }); await page.waitForTimeout(700);
  const afterReload = await page.evaluate(() => ({ on: window.broski.mouthOn, aria: document.getElementById("mouthtoggle").getAttribute("aria-pressed"), ls: localStorage.getItem("broski-mouth") }));
  await tap("#wheelbtn"); await page.waitForTimeout(400); await tap("#mouthtoggle"); await page.waitForTimeout(500);
  console.log(vp, "mouth", JSON.stringify({ offVis: off.mouth, afterReload, backOn: (await info()).mouthOn }));
  // rail hidden with tray + state
  await scrollTo("listening"); await tap('#staterow .st[data-state="listening"]'); await page.waitForTimeout(400);
  await tap("#railtab"); await page.waitForTimeout(500);
  await page.screenshot({ path: SH + "rail-hidden-" + vp + ".png" });
  await tap("#railtab"); await page.waitForTimeout(500);
  await page.screenshot({ path: SH + "rail-shown-" + vp + ".png" });
  await tap("#trayclose"); await page.waitForTimeout(400);
  const closedInfo = await info();
  console.log(vp, "trayClosed", JSON.stringify({ assist: closedInfo.assist, cap: closedInfo.capVis, headBottom: closedInfo.headBottom }));
  await page.screenshot({ path: SH + "closed-listening-" + vp + ".png" });
  // Emote with me lip flap
  await tap("#emotebtn"); await page.waitForTimeout(400);
  if (mobile) await page.tap("#em-input"); else await page.click("#em-input");
  await page.evaluate(() => { window.__mo = []; const t = () => { window.__mo.push(window.broski.mouthState().open); if (window.__mo.length < 400) requestAnimationFrame(t); }; requestAnimationFrame(t); });
  await page.keyboard.type("This is so wonderful!", { delay: 45 });
  await page.waitForTimeout(150);
  await page.screenshot({ path: SH + "emote-typing-" + vp + ".png" });
  await page.waitForTimeout(1200);
  const flap = await page.evaluate(() => { const a = window.__mo; let flips = 0; for (let i = 2; i < a.length; i++) if ((a[i] - a[i - 1]) * (a[i - 1] - a[i - 2]) < 0) flips++; return { n: a.length, max: Math.max(...a).toFixed(2), last: a[a.length - 1].toFixed(2), flips }; });
  const typingInfo = await page.evaluate(() => ({ typing: document.body.classList.contains("typing"), trayDisp: getComputedStyle(document.getElementById("tray")).display, cap: getComputedStyle(document.getElementById("statecap")).display }));
  console.log(vp, "emote", JSON.stringify({ flap, typingInfo, mouth: await page.evaluate(() => window.broski.mouthState()) }));
  await page.screenshot({ path: SH + "emote-settled-" + vp + ".png" });
  console.log(vp, "errors", JSON.stringify(errs));
  await ctx.close();
}
await browser.close();
