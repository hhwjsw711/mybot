// 1.25.1 (Wayne: "add a baseball cap style to person"): Person's Baseball cap (renamed from Cap), Forward / Backward, hat colours, saved looks, share links.
// Desktop + iPhone 13 emulation.   usage: node scripts/v47-cap-test.mjs [base]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4321/";
const SH = "/workspace/broski-3d-site-shots/v47-";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const launch = () => chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const settle = (page, ms = 30000) => page.evaluate(async (ms) => { const fr = () => new Promise((r) => requestAnimationFrame(() => r())); const t0 = performance.now(); let last = window.broski.headBox(); let still = 0; while (performance.now() - t0 < ms) { await fr(); const h = window.broski.headBox(); still = Math.abs(h.y - last.y) < 0.3 && Math.abs(h.rx - last.rx) < 0.3 ? still + 1 : 0; last = h; if (still >= 3) { await fr(); await fr(); return true; } } return false; }, ms);
const diff = (page, a, b) => page.evaluate(async ([a, b]) => {
  const load = (s) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = "data:image/png;base64," + s; });
  const [ia, ib] = await Promise.all([load(a), load(b)]); const w = 200, h = Math.round(200 * ia.height / ia.width);
  const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d");
  x.drawImage(ia, 0, 0, w, h); const da = x.getImageData(0, 0, w, h).data; x.drawImage(ib, 0, 0, w, h); const db = x.getImageData(0, 0, w, h).data;
  let s = 0; for (let i = 0; i < da.length; i += 4) s += Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
  return s / (w * h);
}, [a.toString("base64"), b.toString("base64")]);
const b64u = (bytes) => Buffer.from(bytes).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone"; const tag = (s) => vp + ": " + s;
  const b = await launch();
  const mk = async (url) => {
    const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
    await ctx.route("**/api/tts", (r) => r.fulfill({ status: 502, body: "" }));
    const page = await ctx.newPage(); const errs = [];
    page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error" && /person|shader|WebGL/i.test(m.text())) errs.push("console: " + m.text()); });
    await page.goto(url, { waitUntil: "networkidle" }); await page.waitForTimeout(1500);
    return { ctx, page, errs, tap: (s) => (mobile ? page.tap(s) : page.click(s)) };
  };
  const t = await mk(base + "?style=person"); const { page } = t;
  await page.evaluate(() => { window.broskiPerson.open(); });
  await page.waitForTimeout(500);
  await page.evaluate(() => { [...document.querySelectorAll("#person .pc-tabs button")].find((x) => x.textContent.trim() === "Hat").click(); });
  await page.waitForTimeout(200);
  const names = await page.evaluate(() => [...document.querySelectorAll('#person .pc-row[data-key="hat"] button')].map((x) => x.textContent.trim()));
  ok(tag("hat styles: None, Baseball cap, Beanie, Flight cap, Sun hat"), names.join(",") === "None,Baseball cap,Beanie,Flight cap,Sun hat", names.join(","));
  const dirs = await page.evaluate(() => [...document.querySelectorAll('#person .pc-row[data-key="hatTurn"] button')].map((x) => x.textContent.trim()));
  ok(tag("Cap direction: Forward, Backward"), dirs.join(",") === "Forward,Backward", dirs.join(","));
  await page.evaluate(() => { window.broski.debugPose = { yaw: 0, pitch: 0, roll: 0 }; window.broski.debugScale = 1; window.broski.focus("full"); });
  await settle(page);
  const shot = () => page.screenshot();
  let before = await shot();
  await page.evaluate(() => document.querySelector('#person .pc-row[data-key="hat"] [data-v="1"]').click());
  await page.waitForTimeout(2200); await settle(page);
  let after = await shot();
  ok(tag("Baseball cap selects (hat = 1)"), (await page.evaluate(() => window.broskiPerson.get().hat)) === 1);
  ok(tag("Baseball cap renders (the picture changes)"), (await diff(page, before, after)) > 0.6, (await diff(page, before, after)).toFixed(2));
  ok(tag("selected style looks pressed (inset shadow)"), await page.evaluate(() => getComputedStyle(document.querySelector('#person .pc-row[data-key="hat"] button.on')).boxShadow.includes("inset")));
  ok(tag("default direction is Forward"), (await page.evaluate(() => window.broskiPerson.get().hatTurn)) === 0);
  // colour swatches
  before = after;
  await page.evaluate(() => document.querySelector('#person .pc-row[data-key="hatColor"] [data-v="1"]').click());
  await page.waitForTimeout(900); await settle(page); after = await shot();
  ok(tag("hat colour swatch recolours the cap"), (await page.evaluate(() => window.broskiPerson.get().hatColor)) === 1 && (await diff(page, before, after)) > 0.3, (await diff(page, before, after)).toFixed(2));
  // backwards
  before = after;
  await page.evaluate(() => document.querySelector('#person .pc-row[data-key="hatTurn"] [data-v="1"]').click());
  await page.waitForTimeout(2200); await settle(page); after = await shot();
  ok(tag("Backward turns the cap (hatTurn = 1, the picture changes)"), (await page.evaluate(() => window.broskiPerson.get().hatTurn)) === 1 && (await diff(page, before, after)) > 0.4, (await diff(page, before, after)).toFixed(2));
  await page.screenshot({ path: SH + "cap-backward-" + vp + ".png" });
  // saved look + share link
  const saved = await page.evaluate(() => JSON.stringify(window.broskiPerson.get()));
  await page.evaluate(() => { [...document.querySelectorAll("#person .pc-tabs button")][0].click(); });
  await page.evaluate(() => document.querySelector('#person .pc-slot button[data-slot="0"][data-op="save"]').click()); await page.waitForTimeout(250);
  await page.evaluate(() => { window.broskiPerson.set({ hat: 0, hatTurn: 0, hatColor: 0 }); }); await page.waitForTimeout(300);
  await page.evaluate(() => document.querySelector('#person .pc-slot button[data-slot="0"][data-op="load"]').click()); await page.waitForTimeout(500);
  const loaded = await page.evaluate(() => JSON.parse(JSON.stringify(window.broskiPerson.get())));
  ok(tag("saved look keeps the baseball cap, its colour and direction"), loaded.hat === 1 && loaded.hatColor === 1 && loaded.hatTurn === 1 && JSON.stringify(loaded) === saved, JSON.stringify({ hat: loaded.hat, c: loaded.hatColor, t: loaded.hatTurn }));
  await page.waitForTimeout(400);   // the current look is stored 250 ms after an edit
  const p2 = await t.ctx.newPage(); await p2.goto(base + "?style=person", { waitUntil: "networkidle" }); await p2.waitForTimeout(1500);
  const kept = await p2.evaluate(() => { const p = window.broskiPerson.get(); return [p.hat, p.hatColor, p.hatTurn].join(","); });
  ok(tag("the current look (with the cap) survives a reload"), kept === "1,1,1", kept);
  await p2.close();
  await page.evaluate(() => document.querySelector('#person [data-act="share"]').click()); await page.waitForTimeout(400);
  const link = await page.evaluate(() => window.broskiPerson.link());
  const hash = link.slice(link.indexOf("#"));
  const t2 = await mk(base + hash);
  const got = await t2.page.evaluate(() => ({ s: window.broski.styleId, p: JSON.stringify(window.broskiPerson.get()) }));
  ok(tag("share link opens Person with the same cap"), got.s === "person" && got.p === saved, got.s);
  await t2.ctx.close();
  // a link made before 1.25.1 (one byte shorter) still opens, with the cap facing forward
  const raw = Buffer.from(hash.replace("#p=", "").replace(/-/g, "+").replace(/_/g, "/"), "base64");
  const old = b64u(raw.subarray(0, raw.length - 1));
  const t3 = await mk(base + "#p=" + old);
  const og = await t3.page.evaluate(() => { const p = window.broskiPerson.get(); return { s: window.broski.styleId, hat: p.hat, turn: p.hatTurn }; });
  ok(tag("an older share link (no direction byte) opens with the cap Forward"), og.s === "person" && og.hat === 1 && og.turn === 0, JSON.stringify(og));
  await t3.ctx.close();
  // the iPhone face-focus picture, forward cap in red
  await page.evaluate(() => window.broskiPerson.set({ hat: 1, hatColor: 1, hatTurn: 0 })); await page.waitForTimeout(600);
  await page.evaluate(() => document.querySelector('#person [data-act="done"]').click()); await page.waitForTimeout(500);
  await page.evaluate(() => window.broski.focus("face")); await settle(page); await page.waitForTimeout(800);
  await page.screenshot({ path: SH + "cap-" + vp + ".png" });
  ok(tag("no page errors"), t.errs.length === 0, t.errs.join(" | "));
  await t.ctx.close(); await b.close();
}
console.log("\n" + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
