// 1.25.7 rename check + screenshots: header, About section, a chat reply. Desktop and iPhone 13. usage: node scripts/v53-shots.mjs [base] [tag]
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4310/"; const tag = process.argv[3] ?? "";
const SH = "/workspace/broski-3d-site-shots/v53-";
let pass = 0, fail = 0; const ok = (n, c, i = "") => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + n + (i ? "  " + i : "")); };
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
for (const vp of ["desktop", "iphone"]) {
  const mobile = vp === "iphone";
  const ctx = await b.newContext(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.route("**/api/tts", (r) => r.fulfill({ status: 502, contentType: "application/json", body: '{"error":"x"}' }));
  await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(1200);
  const t = vp + tag + ": ";
  ok(t + "document title is Emily 3D playground", (await page.title()) === "Emily 3D playground", await page.title());
  ok(t + "header reads Emily 3D", (await page.textContent("#topbar h1")).trim() === "Emily 3D", await page.textContent("#topbar h1"));
  const meta = await page.evaluate(() => [...document.querySelectorAll("meta")].map((m) => m.getAttribute("content") || "").join(" | "));
  ok(t + "meta/OG/Twitter tags have no Broski", !/broski/i.test(meta));
  const styles = await page.evaluate(() => [...document.querySelectorAll("#styles button")].map((x) => x.textContent.trim()).join(", "));
  ok(t + "style list says Emily 3D, not Broski 3D (" + styles + ")", /Emily 3D/.test(styles) && !/Broski/.test(styles));
  await page.screenshot({ path: SH + "header-" + vp + tag + ".png" });
  // About
  await (mobile ? page.tap("#info") : page.click("#info")); await page.waitForTimeout(1200);
  const about = await page.evaluate(() => document.getElementById("below").innerText);
  ok(t + "About says Emily 3D, formerly Broski", /Emily 3D, formerly Broski/.test(about));
  ok(t + "About keeps the Broski repo link", (await page.locator('#below a[href="https://github.com/joeblau/broski"]').count()) >= 1);
  await page.screenshot({ path: SH + "about-" + vp + tag + ".png" });
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300);
  // chat reply (typed, live /api/chat or mock)
  await (mobile ? page.tap("#earbtn") : page.click("#earbtn")); await page.waitForTimeout(800);
  if (await page.locator("#sayin").isVisible()) {
    await page.fill("#sayin", "Hi, what's your name?"); await page.evaluate(() => document.getElementById("saybox").requestSubmit());
    await page.waitForFunction(() => window.broskiLive.lastReply(), null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(2500);
  }
  const reply = await page.evaluate(() => window.broskiLive.lastReply());
  const label = await page.evaluate(() => getComputedStyle(document.getElementById("livetext"), "::before").content);
  console.log(t + "reply: " + JSON.stringify(reply) + " caption label: " + label);
  ok(t + "chat reply does not call her Broski", !/broski/i.test(reply));
  ok(t + "caption label is Emily", /Emily/.test(label), label);
  const ph = await page.getAttribute("#sayin", "placeholder"); ok(t + "text box prompt says Emily", /Emily/.test(ph), ph);
  await page.screenshot({ path: SH + "chat-" + vp + tag + ".png" });
  const body = await page.evaluate(() => document.body.innerText);
  const left = body.split("\n").filter((l) => /broski/i.test(l));
  console.log(t + "visible lines mentioning Broski: " + JSON.stringify(left.map((l) => l.slice(0, 110))));
  ok(t + "no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();
}
await b.close();
console.log("\n" + pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
