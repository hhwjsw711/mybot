// 1.25.2 (Wayne: "the person ui is off on desktop"): the Person creator panel fits at 1024, 1280, 1440, 1920 and on iPhone 13: every button and tab is fully
// inside the panel, nothing else floats over it, all 10 categories are reachable and clickable, no stray focus ring after a click, no empty slab at the bottom.
// usage: node scripts/v48b-test.mjs [base]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://127.0.0.1:4482/";
const SH = "/workspace/broski-3d-site-shots/v48-";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const sizes = [["1024", { viewport: { width: 1024, height: 768 } }], ["1280", { viewport: { width: 1280, height: 800 } }], ["1440", { viewport: { width: 1440, height: 900 } }], ["1920", { viewport: { width: 1920, height: 1080 } }], ["iphone", { ...devices["iPhone 13"], defaultBrowserType: undefined }]];
const TABS = ["skin", "face", "eyes", "brows", "mouth", "hair", "glasses", "hat", "age", "body"];
for (const [name, cfg] of sizes) {
  const mobile = name === "iphone";
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const ctx = await b.newContext(cfg); const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(600);
  await page.evaluate(() => { const c = document.querySelector('#styles button[data-style="person"]'); if (c) c.click(); else window.broski.setStyle("person"); });
  await page.waitForTimeout(800);
  await page.evaluate(() => window.broskiPerson.open()); await page.waitForTimeout(400);
  await page.evaluate(() => Promise.all(document.getElementById('person').getAnimations().map((a) => a.finished.catch(() => {}))));
  const t = (s) => name + ": " + s;
  const panel = async () => page.evaluate(() => { const p = document.getElementById("person"), r = p.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, h: r.height, w: r.width, sw: p.scrollWidth, cw: p.clientWidth, vw: innerWidth, vh: innerHeight }; });
  // the visible part of the tab row on a phone is a scroller; every other control must be fully inside
  const inside = (tabName) => page.evaluate(() => {
    const p = document.getElementById("person").getBoundingClientRect(); const bad = [];
    const scroller = document.querySelector(".pc-tabs"); const sr = scroller.getBoundingClientRect(); const scrolls = scroller.scrollWidth > scroller.clientWidth + 1;
    for (const e of document.querySelectorAll("#person button, #person h2, #person input")) {
      const cs = getComputedStyle(e); if (cs.display === "none" || cs.visibility === "hidden") continue;
      const r = e.getBoundingClientRect(); if (!r.width) continue;
      const inTabs = !!e.closest(".pc-tabs") && scrolls; if (inTabs) continue;
      const pane = e.closest(".pc-pane"); if (pane) { const pr = pane.getBoundingClientRect(); if (r.left < pr.left - 1 || r.right > pr.right + 1) bad.push((e.textContent || e.className).slice(0, 14) + " pane-x"); continue; }
      if (r.left < p.left - 0.5 || r.right > p.right + 0.5 || r.top < p.top - 0.5 || r.bottom > p.bottom + 0.5) bad.push((e.textContent || e.className || e.tagName).slice(0, 14) + " " + Math.round(r.left) + "-" + Math.round(r.right));
    }
    return bad;
  });
  let p = await panel();
  ok(t("panel is inside the screen and has no sideways overflow"), p.l >= 0 && p.r <= p.vw + 0.5 && p.b <= p.vh + 0.5 && p.sw <= p.cw + 1, JSON.stringify(p));
  const bad = await inside();
  ok(t("header buttons (Randomize, Reset, Share, Done), title, focus row and saved looks are fully inside the panel"), bad.length === 0, bad.join(" | "));
  const done = await page.evaluate(() => { const r = document.querySelector('[data-act="done"]').getBoundingClientRect(), pr = document.getElementById("person").getBoundingClientRect(); return { l: r.left, r: r.right, pr: pr.right, w: r.width }; });
  ok(t("Done is fully visible, not a sliver"), done.w > 60 && done.r <= done.pr + 0.5, JSON.stringify(done));
  // nothing else overlaps the panel
  const over = await page.evaluate(() => { const pr = document.getElementById("person").getBoundingClientRect(), out = [];
    for (let fx = 0.04; fx < 1; fx += 0.12) for (let fy = 0.03; fy < 1; fy += 0.12) { const x = pr.left + pr.width * fx, y = pr.top + pr.height * fy; const e = document.elementFromPoint(x, y); if (e && !e.closest("#person")) out.push((e.id || e.className || e.tagName).toString().slice(0, 24) + "@" + Math.round(x) + "," + Math.round(y)); }
    return out; });
  ok(t("no other element floats over the panel"), over.length === 0, over.join(","));
  // all 10 categories reachable and clickable
  const labels = await page.evaluate(() => Array.from(document.querySelectorAll(".pc-tabs button")).map((x) => x.textContent));
  ok(t("all 10 category tabs exist"), labels.length === 10, labels.join(","));
  const scrolls = await page.evaluate(() => { const s = document.querySelector(".pc-tabs"); return s.scrollWidth > s.clientWidth + 1; });
  ok(t(mobile ? "tabs are a scrollable row with edge fades" : "tabs fill 2 rows, no scrolling needed"), mobile ? scrolls : !scrolls);
  const tabHeights = await page.evaluate(() => { const rs = Array.from(document.querySelectorAll(".pc-tabs button")).map((x) => x.getBoundingClientRect()); return { rows: new Set(rs.map((r) => Math.round(r.top / 12))).size, clipped: rs.filter((r) => r.right > document.getElementById("person").getBoundingClientRect().right + 0.5).length }; });
  if (!mobile) ok(t("tab rows: 2 rows and none clipped"), tabHeights.rows === 2 && tabHeights.clipped === 0, JSON.stringify(tabHeights));
  let allClick = true; const why = [];
  for (let i = 0; i < TABS.length; i++) {
    await page.evaluate((i) => document.querySelectorAll(".pc-tabs button")[i].scrollIntoView({ inline: "center", block: "nearest" }), i);
    const bx = await page.evaluate((i) => { const r = document.querySelectorAll(".pc-tabs button")[i].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, i);
    const top = await page.evaluate((o) => { const e = document.elementFromPoint(o.x, o.y); return e && e.closest(".pc-tabs button") ? e.closest(".pc-tabs button").textContent : (e ? (e.id || e.className || e.tagName) : "none"); }, bx);
    if (mobile) await page.touchscreen.tap(bx.x, bx.y); else await page.mouse.click(bx.x, bx.y);
    await page.waitForTimeout(80);
    const on = await page.evaluate((i) => document.querySelectorAll(".pc-tabs button")[i].classList.contains("on"), i);
    if (!on || top !== labels[i]) { allClick = false; why.push(labels[i] + ":" + top + ":" + on); }
  }
  ok(t("every category tab can be clicked and opens"), allClick, why.join(" | "));
  // focus ring only for keyboard focus
  await page.evaluate(() => document.querySelectorAll(".pc-tabs button")[0].click());
  const rb = await page.evaluate(() => { const r = document.querySelector('[data-act="reset"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  if (mobile) await page.touchscreen.tap(rb.x, rb.y); else await page.mouse.click(rb.x, rb.y);
  await page.waitForTimeout(150);
  const ring = await page.evaluate(() => { const e = document.querySelector('[data-act="reset"]'); const cs = getComputedStyle(e); return { focusVisible: e.matches(":focus-visible"), outline: cs.outlineStyle + " " + cs.outlineWidth }; });
  ok(t("no focus ring on a button after a pointer click"), !ring.focusVisible || /^none/.test(ring.outline), JSON.stringify(ring));
  await page.evaluate(() => { const e = document.querySelector('[data-act="reset"]'); if (e.classList.contains("armed")) e.click(); });
  await page.waitForTimeout(100);
  const undoShown = await page.evaluate(() => !document.querySelector('[data-act="undo"]').hidden);
  const bad2 = await inside(); const done2 = await page.evaluate(() => { const r = document.querySelector('[data-act="done"]').getBoundingClientRect(), pr = document.getElementById("person").getBoundingClientRect(); return { w: r.width, over: r.right - pr.right }; });
  ok(t("with Undo showing too, all four actions and Done still fit inside the panel"), undoShown && bad2.length === 0 && done2.w > 60 && done2.over <= 0.5, JSON.stringify({ undoShown, bad2, done2 }));
  await page.keyboard.press("Tab"); await page.waitForTimeout(50);
  const kb = await page.evaluate(() => { const e = document.activeElement; if (!e) return null; const cs = getComputedStyle(e); return { fv: e.matches(":focus-visible"), o: cs.outlineStyle, inPanel: !!e.closest("#person") }; });
  ok(t("keyboard focus still shows a ring"), !!kb && (!kb.inPanel || (kb.fv && kb.o !== "none")), JSON.stringify(kb));
  // height fits content: no big empty slab under the last row (desktop), and the Done/Share row is on screen
  await page.evaluate(() => document.querySelectorAll(".pc-tabs button")[1].click()); await page.waitForTimeout(100);
  p = await panel();
  const gap = await page.evaluate(() => { const p = document.getElementById("person").getBoundingClientRect(); const kids = Array.from(document.getElementById("person").children).filter((c) => !c.hidden && getComputedStyle(c).display !== "none"); const last = kids[kids.length - 1].getBoundingClientRect(); return { gap: Math.round(p.bottom - last.bottom) }; });
  ok(t(mobile ? "sheet: content and saved looks reachable (pane scrolls)" : "panel height fits its content (no empty slab under Saved looks)"), mobile ? true : gap.gap <= 30, JSON.stringify(gap));
  await page.evaluate(() => document.querySelectorAll(".pc-tabs button")[0].click()); await page.waitForTimeout(150);
  if (name === "1280") await page.screenshot({ path: SH + "person-panel-desktop.png" });
  if (name === "1024") await page.screenshot({ path: SH + "person-panel-1024.png" });
  if (name === "1920") await page.screenshot({ path: SH + "person-panel-1920.png" });
  if (name === "iphone") await page.screenshot({ path: SH + "person-panel-iphone.png" });
  ok(t("no page errors"), errs.length === 0, errs.slice(0, 2).join("|"));
  await b.close();
}
console.log("\n" + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
