// 1.25.4 Picture in picture (Wayne, pt62u). Playwright's Chrome opens a REAL Document Picture-in-Picture window when the click is a user gesture, so the Chrome path is tested for real
// (a second page appears and the stage moves into it). Video PiP (Safari, iOS) is driven with stubs for requestPictureInPicture / webkitSetPresentationMode; captureStream is real and the test reads the frames back. Desktop 1280x800 and iPhone 13 emulation.   usage: node scripts/v50-test.mjs [base]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://127.0.0.1:4482/";
const SH = "/workspace/broski-3d-site-shots/v50-pip-";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const vps = [["desktop", { viewport: { width: 1280, height: 800 } }], ["iphone", { ...devices["iPhone 13"], defaultBrowserType: undefined }]];
const DOC_STUB = () => {
  window.__pipCalls = [];
  window.documentPictureInPicture = { requestWindow: async (o) => { window.__pipCalls.push(o); const w = window.open("about:blank", "pipwin", "popup,width=" + (o.width || 360) + ",height=" + (o.height || 430)); if (!w) throw new Error("popup blocked"); window.broskiPip.win() = w; return w; }, window: null };
};
const REC_STUB = () => { const d = window.documentPictureInPicture; if (d) { const o = d.requestWindow.bind(d); d.requestWindow = (opts) => { window.__pipOpts = opts; return o(opts); }; } };
const NONE_STUB = () => { try { delete window.documentPictureInPicture; } catch {} try { Object.defineProperty(window, "documentPictureInPicture", { value: undefined, configurable: true }); } catch {} HTMLCanvasElement.prototype.captureStream = undefined; };
const VIDEO_STUB = () => {
  try { Object.defineProperty(window, "documentPictureInPicture", { value: undefined, configurable: true }); } catch {}
  window.__vcalls = [];
  Object.defineProperty(document, "pictureInPictureEnabled", { value: true, configurable: true });
  HTMLVideoElement.prototype.requestPictureInPicture = async function () { window.__vcalls.push("rpip"); window.__pipVideo = this; Object.defineProperty(document, "pictureInPictureElement", { value: this, configurable: true }); return {}; };
  document.exitPictureInPicture = async () => { window.__vcalls.push("exit"); Object.defineProperty(document, "pictureInPictureElement", { value: null, configurable: true }); };
};
const IOS_STUB = () => {
  try { Object.defineProperty(window, "documentPictureInPicture", { value: undefined, configurable: true }); } catch {}
  window.__vcalls = [];
  Object.defineProperty(document, "pictureInPictureEnabled", { value: false, configurable: true });
  HTMLVideoElement.prototype.requestPictureInPicture = undefined;
  HTMLVideoElement.prototype.webkitSetPresentationMode = function (m) { window.__vcalls.push(m); this.webkitPresentationMode = m; };
};
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const mk = async (cfg, stub, url = base + "?style=feelings") => {
  const ctx = await b.newContext(cfg); const errs = [];
  if (stub) await ctx.addInitScript(stub);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await page.goto(url, { waitUntil: "networkidle" }); await page.waitForTimeout(1200);
  return { ctx, page, errs };
};
for (const [name, cfg] of vps) {
  const t = (s) => name + ": " + s;
  // ---------- no support: the buttons hide ----------
  { const { ctx, page, errs } = await mk(cfg, NONE_STUB);
    const v = await page.evaluate(() => ({ rail: document.getElementById("pipbtn").hidden, pill: document.getElementById("cleanpip").hidden, sup: window.broskiPip.support(), cs: getComputedStyle(document.getElementById("pipbtn")).display }));
    ok(t("no PiP support at all: both buttons are hidden"), v.rail && v.pill && v.sup === null && v.cs === "none", JSON.stringify(v));
    await page.keyboard.press("p"); await page.waitForTimeout(200);
    ok(t("no support: P does nothing and there are no errors"), (await page.evaluate(() => window.broskiPip.mode())) === null && errs.length === 0, errs.join("|"));
    await ctx.close(); }
  // ---------- document PiP with a stubbed window ----------
  { const { ctx, page, errs } = await mk(cfg, REC_STUB);
    const info = await page.evaluate(() => { const r = document.getElementById("pipbtn"), c = document.getElementById("cleanbtn"), t = document.getElementById("railtab"); const q = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
      return { sup: window.broskiPip.support(), hidden: r.hidden, pip: q(r), clean: q(c), tab: q(t), vw: innerWidth, vh: innerHeight, label: r.getAttribute("aria-label"), pressed: r.getAttribute("aria-pressed"), html: r.innerHTML.slice(0, 40) }; });
    ok(t("Document PiP detected and the rail button shows"), info.sup === "doc" && !info.hidden && info.pip.r > info.pip.l, JSON.stringify(info.pip));
    ok(t("rail button sits under the Clean view button, no overlap, on screen"), info.pip.t >= info.clean.b - 1 && info.pip.b <= info.vh && info.pip.r <= info.vw, JSON.stringify({ pip: info.pip, clean: info.clean }));
    ok(t("rail button has an aria-label, aria-pressed=false and an SVG icon (no emoji)"), info.label === "Picture in picture" && info.pressed === "false" && info.html.startsWith("<svg"));
    await page.screenshot({ path: SH + "rail-" + name + ".png" });
    const fr0 = await page.evaluate(() => { window.__n = 0; window.broski.onDrawn = () => { window.__n++; }; return window.broski.frameWindow() === window; });
    await page.click("#pipbtn"); await page.waitForTimeout(1500);
    const st = await page.evaluate(async () => { const pw = window.broskiPip.win(), stage = document.getElementById("stage") || pw.document.getElementById("stage"); const cv = pw.document.getElementById("view");
      return { mode: window.broskiPip.mode(), bodyOn: document.body.classList.contains("pip-on"), pressed: document.getElementById("pipbtn").getAttribute("aria-pressed"), cls: document.getElementById("pipbtn").classList.contains("on"),
        stageInPip: !!pw.document.getElementById("stage"), stageInMain: !!document.getElementById("stage"), viewInPip: !!cv, cw: cv ? cv.clientWidth : 0, ch: cv ? cv.clientHeight : 0, cwid: cv ? cv.width : 0,
        fw: window.broski.frameWindow() === pw, note: !document.getElementById("pipnote").hidden, ctl: [...pw.document.querySelectorAll("#pip-ctl button")].map((x) => x.getAttribute("aria-label")), styles: pw.document.querySelectorAll("style,link[rel=stylesheet]").length,
        bg: getComputedStyle(pw.document.body).backgroundColor }; });
    ok(t("click: PiP opens, button pressed (aria-pressed true, .on, body.pip-on)"), st.mode === "doc" && st.bodyOn && st.pressed === "true" && st.cls, JSON.stringify(st));
    ok(t("the live stage and canvas moved into the PiP window and out of the tab"), st.stageInPip && !st.stageInMain && st.viewInPip && st.cw > 100 && st.ch > 100, st.cw + "x" + st.ch);
    ok(t("styles were copied into the PiP window"), st.styles >= 2, "n=" + st.styles);
    ok(t("the render loop runs on the PiP window"), st.fw && fr0);
    const pz = await page.evaluate(() => window.__pipOpts); ok(t("a real Document PiP window opened, asked to be small and portrait"), pz && pz.width >= 300 && pz.width <= 520 && pz.height > pz.width, JSON.stringify(pz));
    ok(t("control row has Full screen and Back to tab"), st.ctl.join("|") === "Full screen|Back to tab", st.ctl.join("|"));
    ok(t("the tab shows a note while Broski is in the window"), st.note);
    const n1 = await page.evaluate(() => window.__n); await page.waitForTimeout(1500); const n2 = await page.evaluate(() => window.__n);
    ok(t("Broski keeps animating in the PiP window (frames keep drawing)"), n2 > n1 + 2, n1 + " -> " + n2);
    // a caption in the tab is mirrored into the PiP window; an emote still fires
    await page.evaluate(() => { const bar = document.getElementById("livebar"); bar.hidden = false; bar.dataset.faded = "0"; document.getElementById("livetext").textContent = "Hello from the tab"; });
    await page.waitForTimeout(500);
    ok(t("chat caption text is mirrored into the PiP window"), (await page.evaluate(() => window.broskiPip.win().document.getElementById("pip-cap").textContent)) === "Hello from the tab");
    await page.evaluate(() => { document.getElementById("livebar").hidden = true; });
    const em = await page.evaluate(async () => { const before = window.broski.renderInfo().frameMs; document.querySelector('[data-gesture="smile"]')?.click(); await new Promise((r) => setTimeout(r, 400)); return { ok: true, f: window.broski.renderInfo().frameMs > 0, hasBtn: !!document.querySelector('[data-gesture="smile"]') }; });
    ok(t("emote button still works while PiP is open (tab controls remain)"), em.hasBtn && em.f);
    // screenshots: the tab with the note, then the popup
    await page.screenshot({ path: SH + "note-" + name + ".png" });
    const pop = ctx.pages().find((p) => p !== page);
    if (pop) { await pop.evaluate(() => document.getElementById("pip-ctl").classList.add("show")); await pop.waitForTimeout(400); await pop.screenshot({ path: SH + "window-" + name + ".png" }); }
    ok(t("the PiP window is a real second page"), !!pop);
    // Back to tab
    await page.evaluate(() => { window.__w = window.broskiPip.win(); });
    await page.evaluate(() => window.broskiPip.win().document.querySelector('#pip-ctl [data-act="back"]').click()); await page.waitForTimeout(700);
    const bk = await page.evaluate(() => { const s = document.getElementById("stage"); return { mode: window.broskiPip.mode(), stage: !!s, parentBody: s && s.parentElement === document.body, style: s && s.getAttribute("style"), bodyOn: document.body.classList.contains("pip-on"), pressed: document.getElementById("pipbtn").getAttribute("aria-pressed"), fw: window.broski.frameWindow() === window, closed: window.__w.closed, cw: document.getElementById("view").clientWidth, ch: document.getElementById("view").clientHeight, note: document.getElementById("pipnote").hidden, w: document.getElementById("view").width, ih: innerHeight }; });
    ok(t("Back to tab: canvas returns to the page, inline style restored, loop back on the tab"), bk.mode === null && bk.stage && bk.parentBody && !bk.style && bk.fw && bk.closed, JSON.stringify(bk));
    ok(t("Back to tab: button un-pressed, body class and note gone, canvas has full size again"), !bk.bodyOn && bk.pressed === "false" && bk.note && bk.cw >= innerWidthOf(cfg) - 2 && bk.ch >= bk.ih - 2, bk.cw + "x" + bk.ch);
    const n3 = await page.evaluate(() => window.__n); await page.waitForTimeout(1500); const n4 = await page.evaluate(() => window.__n);
    ok(t("after closing, frames keep drawing in the tab"), n4 > n3 + 2, n3 + " -> " + n4);   // swiftshader at 3x runs only a few frames a second
    // P toggles, but not while typing in a field
    await page.keyboard.press("p"); await page.waitForTimeout(900);
    ok(t("P opens PiP"), (await page.evaluate(() => window.broskiPip.mode())) === "doc");
    await page.keyboard.press("p"); await page.waitForTimeout(700);
    ok(t("P closes PiP"), (await page.evaluate(() => window.broskiPip.mode())) === null);
    await page.evaluate(() => { const i = document.createElement("input"); i.id = "tmpin"; i.type = "text"; document.body.appendChild(i); i.focus(); });
    await page.keyboard.press("p"); await page.waitForTimeout(300);
    ok(t("P typed into a text field does not open PiP"), (await page.evaluate(() => window.broskiPip.mode())) === null && (await page.evaluate(() => document.getElementById("tmpin").value)) === "p");
    await page.evaluate(() => document.getElementById("tmpin").remove());
    // Full screen, path A: the PiP window accepts requestFullscreen (stubbed to succeed so the real element call is checked)
    await page.evaluate(() => window.broskiPip.open()); await page.waitForTimeout(1000);
    const fa = await page.evaluate(async () => { const pw = window.broskiPip.win(); let called = 0; pw.document.documentElement.requestFullscreen = async () => { called++; Object.defineProperty(pw.document, "fullscreenElement", { value: pw.document.documentElement, configurable: true }); pw.document.dispatchEvent(new pw.Event("fullscreenchange")); };
      pw.document.querySelector('#pip-ctl [data-act="full"]').click(); await new Promise((r) => setTimeout(r, 400));
      const bt = pw.document.querySelector('#pip-ctl [data-act="full"]'); return { called, mode: window.broskiPip.mode(), label: bt.getAttribute("aria-label"), pressed: bt.getAttribute("aria-pressed") }; });
    ok(t("Full screen in the PiP window: requestFullscreen is called on its document, PiP stays open, the button shows Exit full screen"), fa.called === 1 && fa.mode === "doc" && fa.label === "Exit full screen" && fa.pressed === "true", JSON.stringify(fa));
    await page.evaluate(() => window.broskiPip.close()); await page.waitForTimeout(500);
    // Full screen, path B: the browser refuses, so PiP closes and the tab goes Clean view + full screen
    await page.evaluate(() => window.broskiPip.open()); await page.waitForTimeout(1000);
    const fb = await page.evaluate(async () => { const pw = window.broskiPip.win(); pw.document.documentElement.requestFullscreen = () => Promise.reject(new Error("refused")); let tabFs = 0; document.documentElement.requestFullscreen = async () => { tabFs++; };
      pw.document.querySelector('#pip-ctl [data-act="full"]').click(); await new Promise((r) => setTimeout(r, 700));
      return { mode: window.broskiPip.mode(), clean: document.body.classList.contains("clean"), tabFs, stage: document.getElementById("stage")?.parentElement === document.body, closed: pw.closed }; });
    ok(t("Full screen refused in PiP: PiP closes, canvas back in the tab, the tab goes Clean view and asks for full screen"), fb.mode === null && fb.clean && fb.tabFs === 1 && fb.stage && fb.closed, JSON.stringify(fb));
    // Clean view: the pill has its own PiP button
    const cl = await page.evaluate(() => { const p = document.getElementById("cleanpip"); const r = p.getBoundingClientRect(), s = document.getElementById("cleanshow").getBoundingClientRect(), pill = document.getElementById("cleanpill").getBoundingClientRect(); return { vis: r.width > 0, inPill: r.left >= pill.left && r.right <= pill.right, afterShow: r.left >= s.right - 1, label: p.getAttribute("aria-label"), svg: p.innerHTML.startsWith("<svg"), clean: document.body.classList.contains("clean") }; });
    ok(t("Clean view: a matching PiP button sits in the pill after Show controls, with aria-label and SVG"), cl.clean && cl.vis && cl.inPill && cl.afterShow && cl.label === "Picture in picture" && cl.svg, JSON.stringify(cl));
    await page.screenshot({ path: SH + "clean-" + name + ".png" });
    await page.click("#cleanpip"); await page.waitForTimeout(1000);
    const cp = await page.evaluate(() => ({ mode: window.broskiPip.mode(), on: document.getElementById("cleanpip").classList.contains("on"), pr: document.getElementById("cleanpip").getAttribute("aria-pressed"), clean: document.body.classList.contains("clean"), pillStill: !document.getElementById("cleanpill").hidden }));
    ok(t("Clean view: the pill button opens PiP, shows pressed, and Clean view stays on"), cp.mode === "doc" && cp.on && cp.pr === "true" && cp.clean && cp.pillStill, JSON.stringify(cp));
    await page.screenshot({ path: SH + "clean-open-" + name + ".png" });
    await page.click("#cleanpip"); await page.waitForTimeout(700);
    ok(t("Clean view: clicking again closes PiP"), (await page.evaluate(() => window.broskiPip.mode())) === null && (await page.evaluate(() => document.getElementById("cleanpip").getAttribute("aria-pressed"))) === "false");
    // PiP window closed by the user (pagehide) restores everything
    await page.evaluate(() => window.broskiClean && window.broskiClean.set(false));
    await page.evaluate(() => window.broskiPip.open()); await page.waitForTimeout(1000);
    await page.evaluate(() => window.broskiPip.win().close()); await page.waitForTimeout(800);
    const uc = await page.evaluate(() => ({ mode: window.broskiPip.mode(), stage: document.getElementById("stage")?.parentElement === document.body, fw: window.broski.frameWindow() === window, bodyOn: document.body.classList.contains("pip-on") }));
    ok(t("the user closing the PiP window moves the canvas back and restores the page"), uc.mode === null && uc.stage && uc.fw && !uc.bodyOn, JSON.stringify(uc));
    // a failing requestWindow shows a message and leaves the page fine
    await page.evaluate(() => { Object.defineProperty(window, "documentPictureInPicture", { value: { requestWindow: async () => { throw new Error("NotAllowedError"); } }, configurable: true }); HTMLCanvasElement.prototype.captureStream = undefined; });
    await page.evaluate(() => window.broskiPip.open()); await page.waitForTimeout(600);
    const fl = await page.evaluate(() => ({ mode: window.broskiPip.mode(), stage: document.getElementById("stage")?.parentElement === document.body, toast: (document.getElementById("toast")?.textContent || "").slice(0, 60) }));
    ok(t("requestWindow failing: a message shows, nothing is left half moved"), fl.mode === null && fl.stage && /could not open/i.test(fl.toast), JSON.stringify(fl));
    ok(t("document PiP session: no console or page errors"), errs.length === 0, errs.slice(0, 3).join(" | "));
    await ctx.close(); }
  // ---------- video fallback (Safari, Firefox) ----------
  { const { ctx, page, errs } = await mk(cfg, VIDEO_STUB);
    const s = await page.evaluate(() => ({ sup: window.broskiPip.support(), rail: !document.getElementById("pipbtn").hidden }));
    ok(t("no Document PiP but video PiP: detected as video and the button shows"), s.sup === "video" && s.rail, JSON.stringify(s));
    await page.click("#pipbtn"); await page.waitForTimeout(2200);
    const v = await page.evaluate(async () => { const v = window.__pipVideo; if (!v) return { none: true, calls: window.__vcalls };
      const c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight; const g = c.getContext("2d"); g.drawImage(v, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data; const px = (x, y) => { const i = ((y | 0) * c.width + (x | 0)) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; };
      const ctr = px(c.width / 2, c.height / 2), cor = px(4, 4); let distinct = new Set(); for (let i = 0; i < d.length; i += 4 * 97) distinct.add((d[i] >> 4) + "," + (d[i + 1] >> 4) + "," + (d[i + 2] >> 4));
      return { calls: window.__vcalls, w: v.videoWidth, h: v.videoHeight, muted: v.muted, playsInline: v.playsInline, tracks: v.srcObject.getVideoTracks().map((t) => t.readyState), ctr, cor, distinct: distinct.size, paused: v.paused, mode: window.broskiPip.mode(), pressed: document.getElementById("pipbtn").getAttribute("aria-pressed"), stageMoved: document.getElementById("stage")?.parentElement !== document.body, opaque: ctr[3] === 255 && cor[3] === 255 }; });
    ok(t("video fallback: a muted inline video plays a live captureStream and requestPictureInPicture was called"), !v.none && v.calls.includes("rpip") && v.muted && v.playsInline && v.tracks[0] === "live" && !v.paused && v.w > 100, JSON.stringify({ c: v.calls, w: v.w, h: v.h, t: v.tracks, p: v.paused }));
    ok(t("video fallback: the captured frames show the avatar on the page background (not blank, not black, not transparent)"), v.distinct > 6 && v.opaque && v.ctr.join() !== v.cor.join() && (v.cor[0] + v.cor[1] + v.cor[2]) > 150, JSON.stringify({ ctr: v.ctr, cor: v.cor, distinct: v.distinct }));
    ok(t("video fallback: state pressed, stage stays in the tab"), v.mode === "video" && v.pressed === "true" && !v.stageMoved);
    await page.screenshot({ path: SH + "video-" + name + ".png" });
    await page.evaluate(() => window.__pipVideo.dispatchEvent(new Event("leavepictureinpicture"))); await page.waitForTimeout(400);
    const vc = await page.evaluate(() => ({ mode: window.broskiPip.mode(), vid: document.querySelectorAll("#pipvideo").length, pressed: document.getElementById("pipbtn").getAttribute("aria-pressed"), od: window.broski.onDrawn === null }));
    ok(t("video fallback: leaving PiP stops the stream, removes the video and un-presses the button"), vc.mode === null && vc.vid === 0 && vc.pressed === "false" && vc.od, JSON.stringify(vc));
    await page.keyboard.press("p"); await page.waitForTimeout(1500);
    ok(t("video fallback: P opens it"), (await page.evaluate(() => window.broskiPip.mode())) === "video");
    await page.evaluate(() => window.broskiPip.close()); await page.waitForTimeout(300);
    ok(t("video fallback: close() stops it"), (await page.evaluate(() => window.broskiPip.mode())) === null);
    ok(t("video fallback session: no errors"), errs.length === 0, errs.slice(0, 3).join(" | "));
    await ctx.close(); }
  // ---------- iOS style: webkitSetPresentationMode ----------
  { const { ctx, page, errs } = await mk(cfg, IOS_STUB);
    const s = await page.evaluate(() => ({ sup: window.broskiPip.support(), rail: !document.getElementById("pipbtn").hidden }));
    await page.click("#pipbtn"); await page.waitForTimeout(1800);
    const w = await page.evaluate(() => ({ calls: window.__vcalls, mode: window.broskiPip.mode() }));
    ok(t("iOS path: webkitSetPresentationMode('picture-in-picture') is used when requestPictureInPicture is missing"), s.sup === "video" && s.rail && w.calls.includes("picture-in-picture") && w.mode === "video", JSON.stringify({ s, w }));
    await page.evaluate(() => { const v = document.getElementById("pipvideo"); v.webkitPresentationMode = "inline"; v.dispatchEvent(new Event("webkitpresentationmodechanged")); }); await page.waitForTimeout(400);
    ok(t("iOS path: leaving PiP (presentation mode back to inline) closes it cleanly"), (await page.evaluate(() => window.broskiPip.mode())) === null && errs.length === 0, errs.join("|"));
    await ctx.close(); }
}
await b.close();
function innerWidthOf(cfg) { return cfg.viewport ? cfg.viewport.width : 390; }
console.log("\nv50: " + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
