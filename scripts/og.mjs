// Run from the repository root after the launch shoot. Only these approved takes are served.
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
const run = promisify(execFile);
const bear = async (...args) =>
  (await run("browserbear", [...args, "--profile", "agent"], { timeout: 30000 })).stdout.trim();
const frames = ["f0432", "r0754", "f0091", "f0466", "f0209"];
const sources = new Map(frames.map((id) => ["/" + id, readFileSync("launch/work/frames/" + id + ".jpg")]));
const font = readFileSync("public/fonts/figtree.woff2");
const server = createServer((req, res) => {
  if (req.url === "/")
    return res.writeHead(200, { "Content-Type": "text/html" }).end("<!doctype html><title>mybot.wtf</title><body>");
  if (req.url === "/font") return res.writeHead(200, { "Content-Type": "font/woff2" }).end(font);
  if (sources.has(req.url)) return res.writeHead(200, { "Content-Type": "image/jpeg" }).end(sources.get(req.url));
  return res.writeHead(404).end();
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
let tab;
try {
  tab = await bear("open", "http://127.0.0.1:" + server.address().port + "/", "--id");
  const evaluate = (expr) => bear("eval", tab, expr);

  const size = Number(await evaluate(`(${render})(${JSON.stringify(frames)})`));
  // BrowserBear caps individual replies, so transfer the PNG in chunks.
  let image = "";
  for (let i = 0; i < size; i += 75000) image += await evaluate(`window.cardData.slice(${i}, ${i + 75000})`);
  if (!image.startsWith("iVBOR") || image.length !== size) throw Error("Incomplete preview image");
  writeFileSync("public/og.png", Buffer.from(image, "base64"));
} finally {
  server.close();
  if (tab) await bear("close", tab);
}

async function render(ids) {
  const font = new FontFace("Figtree", "url(/font)", { weight: "300 900" });
  document.fonts.add(await font.load());
  const photos = await Promise.all(
    ids.map(async (id) => {
      const i = new Image();
      i.src = "/" + id;
      await i.decode();
      return i;
    }),
  );
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const c = canvas.getContext("2d");
  c.imageSmoothingQuality = "high";
  const ink = "#08090d",
    lime = "#e1ff36";
  c.fillStyle = ink;
  c.fillRect(0, 0, 1200, 630);
  function panel(id, x1, x2, side, x, y, slant = 90) {
    c.save();
    c.beginPath();
    c.moveTo(x1, 0);
    c.lineTo(x2, 0);
    c.lineTo(x2 - slant, 630);
    c.lineTo(x1 - slant, 630);
    c.closePath();
    c.clip();
    c.drawImage(photos[id], x - side / 2, y - side / 2, side, side);
    c.restore();
  }
  // Keep the expressions above the type, including on a 2:1 feed crop.
  panel(0, -20, 245, 664, 154, 301);
  panel(1, 254, 461, 715, 361, 308);
  panel(2, 470, 808, 520, 618, 128);
  panel(3, 817, 1020, 450, 862, 222);
  panel(4, 1029, 1400, 755, 1122, 259);
  c.save();
  c.translate(600, 478);
  c.rotate(-0.064);
  c.fillStyle = ink;
  c.fillRect(-720, 0, 1440, 255);

  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    c.fillStyle = lime;
    for (const [x, y, length, w] of [
      [441, 63, 285, 16],
      [485, 50, 204, 10],
      [470, 93, 132, 12],
    ]) {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + length, y + length * 0.32 - w);
      c.lineTo(x + length, y + length * 0.32 + w);
      c.fill();
    }
    c.restore();
  }
  c.restore();
  function label(text, x, y, size, angle, bg, fg, padding) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.font = "900 " + size + "px Figtree";
    c.letterSpacing = -size * 0.012 + "px";
    c.textAlign = "center";
    c.textBaseline = "middle";
    const w = c.measureText(text).width + padding * 2,
      h = size * 1.17;
    c.fillStyle = bg;
    c.strokeStyle = ink;
    c.lineWidth = 9;
    c.beginPath();
    c.roundRect(-w / 2, -h / 2, w, h, size * 0.12);
    c.fill();
    c.stroke();
    c.fillStyle = fg;
    c.fillText(text, 0, -size * 0.021);
    c.restore();
  }
  label("mybot.wtf", 600, 473, 159, -0.064, lime, ink, 37);
  document.body.replaceChildren(canvas);
  window.cardData = canvas.toDataURL("image/png").split(",")[1];
  return window.cardData.length;
}
