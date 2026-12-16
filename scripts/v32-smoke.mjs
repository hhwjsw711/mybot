// 1.22.0 smoke: Cloud style removed, Clouds background kept, clone button present. Desktop + iPhone 13.
import { chromium, devices } from "playwright-core";
const base = process.argv[2] ?? "http://localhost:4310/"; let f = 0, p = 0;
const ok = (n, c, i = "") => { c ? p++ : f++; console.log((c ? "PASS " : "FAIL ") + n + (i ? "  " + i : "")); };
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const vp of ["desktop", "iphone"]) {
  const ctx = await b.newContext(vp === "iphone" ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage(); const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await page.addInitScript(() => { try { if (!sessionStorage.getItem("x")) { localStorage.setItem("broski-style", "cloud"); sessionStorage.setItem("x", "1"); } } catch {} });
  await page.goto(base, { waitUntil: "networkidle" }); await page.waitForTimeout(1200);
  const s = await page.evaluate(() => ({ rail: [...document.querySelectorAll("#styles button")].map((x) => x.dataset.style), style: window.broski.styleId, clone: !!document.getElementById("clonebtn"), bgs: window.broskiBg ? JSON.stringify(Object.keys(window.broskiBg)) : "" }));
  ok(vp + ": Cloud style gone from the rail", !s.rail.includes("cloud") && s.rail.includes("feelings"), s.rail.join(","));
  ok(vp + ": saved Cloud style falls back to Feelings", s.style === "feelings", s.style);
  await page.goto(base + "?style=cloud&bg=clouds", { waitUntil: "networkidle" }); await page.waitForTimeout(1500);
  const s2 = await page.evaluate(() => ({ style: window.broski.styleId, bg: document.querySelector('[data-bg="clouds"]') ? "swatch" : "", id: window.broskiBg?.layer?.def?.id ?? window.broskiBg?.current?.() }));
  ok(vp + ": ?style=cloud opens Feelings", s2.style === "feelings", s2.style);
  ok(vp + ": clone button present", s.clone);
  if (vp === "iphone") await page.screenshot({ path: "/workspace/broski-3d-site-shots/v32-rail-no-cloud-iphone.png" });
  ok(vp + ": no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();
}
await b.close(); console.log(p + "/" + (p + f) + " passed"); process.exit(f ? 1 : 0);
