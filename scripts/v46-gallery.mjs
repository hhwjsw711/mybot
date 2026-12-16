// gallery of looks: node scripts/v46-gallery.mjs [base] [tag]
import { chromium } from "playwright-core";
const base = process.argv[2] ?? "http://127.0.0.1:4460/"; const tag = process.argv[3] ?? "gal";
const looks = JSON.parse(process.argv[4] ?? "null") ?? [
  {}, { hair: 3, hairColor: 0, skin: 8, eyeColor: 1, lipColor: 2 }, { hair: 4, hairColor: 7, skin: 1, eyeColor: 6, glasses: 1 },
  { hair: 5, hairColor: 5, skin: 3, freckles: 70, hat: 1 }, { hair: 6, hairColor: 1, skin: 10, glasses: 2, frame: 2 },
  { hair: 7, hairColor: 0, skin: 9, hat: 2 }, { hair: 1, hairColor: 1, skin: 6, hat: 3 }, { hair: 0, skin: 5, age: 95, glasses: 4 },
  { hair: 2, hairColor: 3, age: 0, eyeSize: 90, hat: 4 }, { hair: 4, hairColor: 9, age: 85, glasses: 5, frame: 4 },
];
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await b.newContext({ viewport: { width: 900, height: 900 } }); const page = await ctx.newPage(); const errs = [];
page.on("pageerror", (e) => errs.push(e.message));
await page.goto(base + "?style=person", { waitUntil: "networkidle" }); await page.waitForTimeout(1200);
await page.addStyleTag({ content: "#hud,#railwrap{display:none!important}" });
const defs = await page.evaluate(() => window.broskiPerson.get());
let i = 0;
for (const l of looks) {
  await page.evaluate(([d, l]) => { window.broskiPerson.set({ ...d, ...l }); window.broski.focus("full"); }, [defs, l]);
  await page.waitForTimeout(1600);
  await page.screenshot({ path: "/tmp/gal-" + i + ".png", clip: { x: 250, y: 90, width: 400, height: 470 } }); i++;
}
console.log("errors:", errs.join(" | ") || "none");
await b.close();
