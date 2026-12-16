// 1.20.0: Interview Scope Replay and Compare. Desktop + iPhone 13 emulation.
// usage: node scripts/v29-test.mjs [base]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4205/";
const SH = "/workspace/broski-3d-site-shots/v29-";
let fails = 0, passes = 0;
const ok = (name, cond, info = "") => { if (cond) passes++; else fails++; console.log((cond ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
const launch = () => chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const mk = (n, t, kind, end = t) => ({ n, t, end, kind, channel: "face", title: kind, detail: "", value: null });
// synthetic report for replay timing
const R = { app: "Broski Interview Scope", version: "1.18.0", createdAt: "2026-12-13T18:00:00.000Z", durationSec: 20, verdict: "Inconclusive", moments: [
  mk(1, 1, "brow_raise"), mk(2, 3, "head_tilt"), mk(3, 5, "head_turn", 6.5), mk(4, 8, "gaze_shift", 8.6), mk(5, 10, "lip_press", 10.8), mk(6, 12, "blink_burst"),
  mk(7, 14, "pause", 15.5), mk(8, 16.2, "filler"), mk(9, 17.2, "pitch_rise"), mk(10, 18.5, "smile_asym", 19.2)] };
// two known reports for compare: A 120 s, B 60 s
const rep = (createdAt, dur, spec) => { const ms = []; let n = 1; for (const [k, c] of Object.entries(spec)) for (let i = 0; i < c; i++) { ms.push(mk(n, (n * 1.7) % (dur - 1), k)); n++; } return { app: "Broski Interview Scope", createdAt, durationSec: dur, verdict: "Inconclusive", moments: ms }; };
const A = rep("2026-12-13T18:10:00.000Z", 120, { filler: 6, pause: 4, pitch_rise: 5, brow_raise: 2, head_turn: 3 });
const B = rep("2026-12-13T18:20:00.000Z", 60, { filler: 2, pause: 1, pitch_rise: 1, brow_raise: 1, head_turn: 3 });
// expected: rate per minute A=count/2, B=count/1
const EXPECT = { filler: ["Fewer filler words (6 \u2192 2)", 3.0, 2.0, "down"], pause: ["Fewer long pauses (4 \u2192 1)", 2.0, 1.0, "down"], pitch_rise: ["Pitch steadier (5 \u2192 1)", 2.5, 1.0, "down"],
  brow_raise: ["About the same brow raises (2 \u2192 1)", 1.0, 1.0, "same"], head_turn: ["More head turns (3 \u2192 3)", 1.5, 3.0, "up"] };

for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone"; const tag = (s) => vp + ": " + s;
  const b = await launch();
  const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  page.on("console", (m) => { const x = m.text(); if (m.type() === "error" && !x.includes("INFO:") && !x.includes("TensorFlow Lite")) errs.push("console: " + x); });
  await page.goto(base, { waitUntil: "networkidle" }); await page.evaluate(() => localStorage.removeItem("broski-scope-reports-v1"));
  await page.reload({ waitUntil: "networkidle" }); await page.waitForTimeout(500);

  // ---------- gear entry opens the panel ----------
  if (!mobile) { const gear = page.locator("#gear, #settings, #gearbtn").first(); if (await gear.count()) await gear.click().catch(() => {}); }
  await page.evaluate(() => document.getElementById("reportsopen").click());
  ok(tag("gear button opens Scope reports with Replay pressed"), await page.evaluate(() => !document.getElementById("reports").hidden && document.getElementById("rp-tab-replay").getAttribute("aria-pressed") === "true"));
  ok(tag("empty library says so and Play is disabled"), await page.evaluate(() => document.getElementById("rp-sel").disabled && document.getElementById("rp-play").disabled));
  ok(tag("verdict Inconclusive and disclaimer are visible in Replay"), await page.evaluate(() => { const d = document.querySelector("#rp-replay .rp-disc"); return /not a judgement of honesty/.test(d.textContent) && d.offsetHeight > 0 && document.querySelector("#reports .sc-verdict b").textContent === "Inconclusive"; }));
  await page.evaluate(() => { const p = document.querySelector("#panel"); if (p) p.classList.remove("open"); document.body.classList.remove("panel-open"); });

  // ---------- bad file ----------
  for (const [name, body, re] of [["bad.json", "{not json", /isn't valid JSON/], ["other.json", JSON.stringify({ hello: 1 }), /no list of moments/], ["badtime.json", JSON.stringify({ durationSec: 10, moments: [{ t: "x", kind: "pause" }] }), /no valid time/]]) {
    await page.setInputFiles("#rp-file", { name, mimeType: "application/json", buffer: Buffer.from(body) });
    await page.waitForFunction(() => !document.getElementById("rp-err").hidden, null, { timeout: 3000 }).catch(() => {});
    const t = await page.evaluate(() => { const e = document.getElementById("rp-err"); return e.hidden ? "" : e.textContent; });
    ok(tag("bad upload " + name + " shows a friendly error"), re.test(t), JSON.stringify(t));
  }
  if (!mobile) await page.screenshot({ path: SH + "desktop-bad-file.png" });
  ok(tag("bad uploads are not saved"), (await page.evaluate(() => window.broskiReplay.library().length)) === 0);

  // ---------- upload a good report ----------
  await page.setInputFiles("#rp-file", { name: "interview-scope-synthetic.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(R)) });
  await page.waitForFunction(() => window.broskiReplay.state().loaded, null, { timeout: 3000 }).catch(() => {});
  ok(tag("good upload loads, clears the error and is saved with a name"), await page.evaluate(() => document.getElementById("rp-err").hidden && window.broskiReplay.library()[0]?.name.startsWith("interview-scope-synthetic") && window.broskiReplay.state().dur === 20));

  // ---------- replay timing ----------
  await page.click("#rp-play");
  ok(tag("Play looks pressed while playing"), await page.evaluate(() => document.getElementById("rp-play").getAttribute("aria-pressed") === "true" && document.getElementById("rp-play").textContent === "Pause"));
  const samples = await page.evaluate(async () => {
    const out = []; const s = window.broski; const t0 = performance.now();
    while (performance.now() - t0 < 21500) {
      const st = window.broskiReplay.state();
      out.push({ wall: (performance.now() - t0) / 1000, t: st.t, cur: st.current, cue: st.cue, g: s.activeGestures(), mix: s.feelingMix(), tr: s.track ? { ...s.track } : null,
        cap: document.getElementById("rp-now-t").textContent, mean: document.getElementById("rp-now-d").textContent, playing: st.playing });
      await new Promise((r) => setTimeout(r, 60));
    }
    return out;
  });
  const log = await page.evaluate(() => window.broskiReplay.log());
  const last = samples[samples.length - 1];
  ok(tag("replay plays to the end and stops"), !last.playing && last.t === 20, "t " + last.t);
  const drift = Math.max(...samples.filter((x) => x.playing && x.wall > 0.5).map((x) => Math.abs(x.t - x.wall)));
  ok(tag("replay clock follows real time (drift under 0.5 s)"), drift < 0.5, "drift " + drift.toFixed(2));
  for (const m of R.moments) {
    const e = log.find((x) => x.n === m.n);
    ok(tag("moment " + m.n + " " + m.kind + " fires at " + m.t + " s (within 0.25 s)"), !!e && Math.abs(e.t - m.t) <= 0.25, e ? "fired at " + e.t + " as " + e.action : "not fired");
  }
  const win = (t, a, b) => samples.filter((x) => x.t >= t + a && x.t <= t + b);
  const some = (arr, f) => arr.some(f), every = (arr, f) => arr.length > 0 && arr.every(f);
  ok(tag("brow raise: surprised gesture and a curious face"), some(win(1, 0.1, 0.8), (x) => x.g.includes("surprised")) && some(win(1, 0.2, 0.9), (x) => (x.mix?.curious ?? 0) > 0.4));
  ok(tag("before the first moment Broski is not surprised"), every(samples.filter((x) => x.t > 0.1 && x.t < 0.9), (x) => !x.g.includes("surprised")));
  ok(tag("head tilt: tilt gesture"), some(win(3, 0.05, 0.8), (x) => x.g.includes("tilt")));
  ok(tag("head turn: head turned 15 degrees or more through the turn"), every(win(5, 0.4, 1.3), (x) => x.tr && Math.abs(x.tr.yaw) > 15 * Math.PI / 180));
  ok(tag("gaze shift: looks away (yaw and down)"), some(win(8, 0.25, 0.6), (x) => x.tr && Math.abs(x.tr.yaw) > 0.15 && x.tr.pitch < -0.08));
  ok(tag("lip press: unsure face"), some(win(10, 0.3, 0.8), (x) => (x.mix?.unsure ?? 0) > 0.5));
  ok(tag("blink burst: double blink"), some(win(12, 0.0, 0.5), (x) => x.g.includes("doubleBlink")));
  ok(tag("long pause: still hold (zero pose) through the pause"), every(win(14, 0.3, 1.2), (x) => x.tr && Math.abs(x.tr.yaw) < 0.01 && Math.abs(x.tr.pitch) < 0.01));
  ok(tag("filler: cue shown"), some(win(16.2, 0.05, 1.0), (x) => x.cue === "Filler word"));
  ok(tag("pitch rise: cue shown"), some(win(17.2, 0.05, 1.0), (x) => x.cue === "Pitch rises"));
  ok(tag("one-sided smile: warm face and a slight roll"), some(win(18.5, 0.3, 0.8), (x) => (x.mix?.warm ?? 0) > 0.4 && x.tr && x.tr.roll > 0.05));
  ok(tag("caption shows the current moment's title and its often-means text"), some(win(10, 0.2, 0.8), (x) => x.cur === 5 && x.cap === "Pressed lips" && /^Often means: /.test(x.mean)));
  ok(tag("Broski is released after the replay ends"), await page.evaluate(() => window.broski.track === null && window.broski.feelingMix() === null));

  // ---------- pause and scrub ----------
  await page.click("#rp-play"); await page.waitForTimeout(1200); await page.click("#rp-play");
  const p1 = await page.evaluate(() => window.broskiReplay.state()); await page.waitForTimeout(900); const p2 = await page.evaluate(() => window.broskiReplay.state());
  ok(tag("Pause stops the clock and Play un-presses"), !p1.playing && p1.t > 0.8 && p1.t < 1.8 && p2.t === p1.t && await page.evaluate(() => document.getElementById("rp-play").getAttribute("aria-pressed") === "false"), "t " + p1.t + " -> " + p2.t);
  const sb = await page.locator("#rp-scrub").boundingBox();
  await page.mouse.click(sb.x + sb.width * (5.6 / 20), sb.y + sb.height / 2); await page.waitForTimeout(250);
  const s1 = await page.evaluate(() => ({ st: window.broskiReplay.state(), yaw: window.broski.track?.yaw ?? 0, cap: document.getElementById("rp-now-t").textContent }));
  ok(tag("scrub to 5.6 s jumps there, shows Head turn and turns Broski's head while paused"), Math.abs(s1.st.t - 5.6) < 0.4 && s1.cap === "Head turn" && Math.abs(s1.yaw) > 0.3, JSON.stringify({ t: s1.st.t, cap: s1.cap, yaw: +s1.yaw.toFixed(2) }));
  await page.evaluate(() => { const s = document.getElementById("rp-scrub"); s.value = String(Math.round(10.4 / 20 * 1000)); s.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.waitForTimeout(300);
  const s2 = await page.evaluate(() => ({ st: window.broskiReplay.state(), mix: window.broski.feelingMix(), cap: document.getElementById("rp-now-t").textContent }));
  ok(tag("scrub to 10.4 s holds the lip press face"), Math.abs(s2.st.t - 10.4) < 0.1 && s2.cap === "Pressed lips" && (s2.mix?.unsure ?? 0) > 0.5, JSON.stringify(s2.mix));
  await page.click("#rp-play"); await page.waitForTimeout(700);
  const s3 = await page.evaluate(() => window.broskiReplay.state());
  ok(tag("Play resumes from the scrubbed spot"), s3.playing && s3.t > 10.6 && s3.t < 11.8, "t " + s3.t);
  // replay screenshot mid head turn
  await page.evaluate(() => { window.broskiReplay.pause(); window.broskiReplay.seek(4.95); window.broskiReplay.play(); });
  await page.waitForTimeout(700);
  await page.screenshot({ path: SH + vp + "-replay.png" });
  await page.evaluate(() => window.broskiReplay.pause());

  // ---------- library and compare ----------
  await page.evaluate(([a, b]) => { window.broskiReplay.load(a, "Take A test"); window.broskiReplay.load(b, "Take B test"); }, [A, B]);
  for (let i = 0; i < 11; i++) await page.evaluate((i) => window.broskiReplay.load({ createdAt: new Date(Date.UTC(2026, 11, 1, 10, i)).toISOString(), durationSec: 30, moments: [{ t: 1, kind: "filler" }] }, "Extra " + i), i);
  const lib = await page.evaluate(() => window.broskiReplay.library().map((x) => x.name));
  ok(tag("library keeps the last 10 takes, newest first, with names"), lib.length === 10 && lib[0].startsWith("Extra 10"), lib.length + " " + lib[0]);
  await page.evaluate(([a, b]) => { localStorage.removeItem("broski-scope-reports-v1"); window.broskiReplay.load(a, "Take A test"); window.broskiReplay.load(b, "Take B test"); }, [A, B]);
  await page.click("#rp-tab-compare"); await page.waitForTimeout(250);
  ok(tag("Compare tab is pressed and A, B default to the two newest takes"), await page.evaluate(() => document.getElementById("rp-tab-compare").getAttribute("aria-pressed") === "true" && /Take A test/.test(document.getElementById("rp-a").selectedOptions[0].textContent) && /Take B test/.test(document.getElementById("rp-b").selectedOptions[0].textContent)));
  const cmp = await page.evaluate(() => ({ durs: document.getElementById("rp-durs")?.textContent, words: [...document.querySelectorAll("#rp-words li")].map((l) => [l.dataset.kind, l.textContent, l.dataset.change]), rows: [...document.querySelectorAll("#rp-table tbody tr")].map((r) => [r.dataset.kind, ...[...r.cells].map((c) => c.textContent)]) }));
  ok(tag("durations of each take are shown"), cmp.durs === "Take A 2:00Take B 1:00", cmp.durs);
  for (const [k, [words, ra, rb, ch]] of Object.entries(EXPECT)) {
    const w = cmp.words.find((x) => x[0] === k), r = cmp.rows.find((x) => x[0] === k);
    const ca = A.moments.filter((m) => m.kind === k).length, cb = B.moments.filter((m) => m.kind === k).length;
    ok(tag("compare " + k + ": " + words + ", " + ra + " vs " + rb + " per min"), !!w && w[1] === words && w[2] === ch && !!r && r[2] === ca + " \u00b7 " + ra.toFixed(1) + "/min" && r[3] === cb + " \u00b7 " + rb.toFixed(1) + "/min", JSON.stringify([w, r]));
  }
  ok(tag("verdict Inconclusive and disclaimer visible in Compare"), await page.evaluate(() => { const d = document.querySelector("#rp-compare .rp-disc"); return d.offsetHeight > 0 && /not a judgement of honesty/.test(d.textContent) && document.querySelector("#rp-compare .rp-final strong").textContent === "Inconclusive"; }));
  ok(tag("no honesty or lying wording anywhere in the panel, beyond the disclaimer"), await page.evaluate(() => { const t = document.getElementById("reports").innerText.replace(document.querySelector("#rp-compare .rp-disc").textContent, "").replace(document.querySelector("#rp-replay .rp-disc").textContent, ""); return !/lie|lying|liar|honest|truth|decept/i.test(t); }));
  await page.setInputFiles("#rp-file-b", { name: "nope.json", mimeType: "application/json", buffer: Buffer.from("[1,2]") });
  await page.waitForTimeout(300);
  ok(tag("bad upload in Compare shows the error"), await page.evaluate(() => !document.getElementById("rp-cerr").hidden && /isn't an Interview Scope report/.test(document.getElementById("rp-cerr").textContent)));
  await page.evaluate(() => { document.getElementById("rp-cerr").hidden = true; });
  await page.screenshot({ path: SH + vp + "-compare.png" });

  // ---------- layout ----------
  const L = await page.evaluate(() => { const r = document.getElementById("reports").getBoundingClientRect(); const cv = document.getElementById("c") || document.querySelector("canvas"); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, w: innerWidth, h: innerHeight, sw: document.getElementById("reports").scrollWidth, cw: document.getElementById("reports").clientWidth, joy: getComputedStyle(document.getElementById("joywrap") || document.body).display }; });
  if (mobile) {
    ok(tag("phone: reports is a bottom sheet across the width, under 60% of the screen"), L.left === 0 && L.right === L.w && Math.abs(L.bottom - L.h) < 1 && L.top > L.h * 0.4, JSON.stringify(L));
    ok(tag("phone: no sideways scroll in the sheet"), L.sw <= L.cw + 1, L.sw + " vs " + L.cw);
    ok(tag("phone: joystick hidden while reports are open"), L.joy === "none");
    const tgt = await page.evaluate(() => [...document.querySelectorAll("#reports .sc-b")].filter((b) => b.offsetParent).map((b) => b.getBoundingClientRect().height));
    ok(tag("phone: buttons are at least 36 px tall"), tgt.every((h) => h >= 36), JSON.stringify(tgt));
    await page.click("#rp-tab-replay"); await page.waitForTimeout(200);
    const hb = await page.evaluate(() => { const h = window.broski.headBox(); const c = document.querySelector("canvas").getBoundingClientRect(); return { headBottom: c.top + h.y + h.ry, sheetTop: document.getElementById("reports").getBoundingClientRect().top }; });
    ok(tag("phone: Broski's head is framed above the sheet"), hb.headBottom < hb.sheetTop, JSON.stringify(hb));
  } else {
    ok(tag("desktop: reports panel sits on the right, 300 px wide"), Math.round(L.right - L.left) === 300 && L.right > L.w - 40, JSON.stringify(L));
  }

  // ---------- summary buttons route into the panel ----------
  await page.evaluate(() => document.getElementById("rp-close").click());
  ok(tag("Close hides the panel"), await page.evaluate(() => document.getElementById("reports").hidden && !document.body.classList.contains("reports-on")));
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("broski:report", { detail: { app: "Broski Interview Scope", createdAt: "2026-12-13T19:00:00.000Z", durationSec: 9, moments: [{ n: 1, t: 2, end: 2, kind: "pause" }] } })));
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("broski:reports-open", { detail: { view: "replay" } })));
  ok(tag("a new scope summary is saved and Replay on Broski opens it"), await page.evaluate(() => window.broskiReplay.state().open && window.broskiReplay.state().dur === 9 && window.broskiReplay.library().length === 3));
  ok(tag("no page errors"), errs.length === 0, errs.slice(0, 3).join(" | "));
  await b.close();
}
console.log("\n" + passes + " passed, " + fails + " failed");
process.exit(fails ? 1 : 0);
