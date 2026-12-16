// 1.17.0 neck probe helpers shared by v23-test.mjs and v23-neck-before.mjs.
// Renders a fixed head pose twice: once as a mask (head red, body green) and once in colour, then measures in the page:
//   gap   = head-edge pixels with background and then neck (body above rest y -0.80) within a few px straight below: a slit under the jaw
//   seam  = mean colour step across the head/neck boundary (neck pixels only, not shoulders seen past the jaw) (pixels 2 px either side), vs. the head's own step over 4 px
export const DEG = Math.PI / 180;
export const POSES = {
  "front": { yaw: 0, pitch: 0, roll: 0 },
  "tilt-up": { yaw: 0, pitch: 28 * DEG, roll: 0 },
  "tilt-down": { yaw: 0, pitch: -28 * DEG, roll: 0 },
  "three-quarter": { yaw: 40 * DEG, pitch: 0, roll: 0 },
  "turn-max": { yaw: -51 * DEG, pitch: 6 * DEG, roll: -4 * DEG },
  "roll": { yaw: -6 * DEG, pitch: 3 * DEG, roll: 20 * DEG },
  "look-around": { yaw: 35 * DEG, pitch: 15 * DEG, roll: -6 * DEG },
  "down-left": { yaw: -35 * DEG, pitch: -24 * DEG, roll: 8 * DEG, lean: 0.1 },
  "up-lift": { yaw: 20 * DEG, pitch: 22 * DEG, roll: -8 * DEG, lift: 0.06, lean: -0.1 },
};
export const CAMS = {
  "front": [0, 0.06, 5.2],
  "orbit-3q": [0.8, 0.15, 5.2],
  "side": [1.57, 0.06, 5.2],
  "high": [0.3, 1.0, 5.2],
  "low": [-0.4, -0.6, 5.2],
  "close": [0.35, 0.1, 2.6],
};
export async function neckProbe(page, pose, cam) {
  return page.evaluate(async ({ pose, cam }) => {
    const s = window.broski; const raf = () => new Promise((r) => requestAnimationFrame(() => r()));
    s.debugPose = pose; s.setCamera(cam[0], cam[1], cam[2]);
    for (let i = 0; i < 4; i++) await raf();
    s.debugMask = true; await raf(); const m = await s.capture();
    s.debugMask = false; await raf(); const c = await s.capture();
    const W = m.w, H = m.h, M = m.px, C = c.px;
    const hb = s.headBox(); const dpr = W / s.canvas.clientWidth; const unit = (hb.ry / 0.21) * dpr;
    const R = (x, y) => M[(y * W + x) * 4] > 128, G = (x, y) => M[(y * W + x) * 4 + 1] > 128, NK = (x, y) => M[(y * W + x) * 4 + 2] > 128, E = (x, y) => M[(y * W + x) * 4 + 3] < 24;
    const col = (x, y) => { const i = (y * W + x) * 4; const a = Math.max(C[i + 3], 1) / 255; return [C[i] / a, C[i + 1] / a, C[i + 2] / a]; };
    const d3 = (a, b) => (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])) / 3;
    let bnd = 0, seamSum = 0, refSum = 0, refN = 0, gaps = 0; const N = Math.max(4, Math.round(0.03 * unit));
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) {
      if (!R(x, y)) continue;
      for (const [dx, dy] of dirs) {
        if (!NK(x + dx, y + dy)) continue;
        if (R(x - 2 * dx, y - 2 * dy) && NK(x + 3 * dx, y + 3 * dy)) {
          bnd++; seamSum += d3(col(x - 2 * dx, y - 2 * dy), col(x + 3 * dx, y + 3 * dy));
          if (R(x - 7 * dx, y - 7 * dy)) { refSum += d3(col(x - 2 * dx, y - 2 * dy), col(x - 7 * dx, y - 7 * dy)); refN++; }
        }
      }
      // rows are bottom-first: screen-down is y - 1
      if (E(x, y - 1)) { let k = 1; while (k <= N && y - k >= 0 && E(x, y - k)) k++; if (k <= N && y - k >= 0 && NK(x, y - k)) gaps++; }
    }
    return { w: W, h: H, unit: Math.round(unit), boundary: bnd, seam: bnd ? +(seamSum / bnd).toFixed(2) : 0, headRef: refN ? +(refSum / refN).toFixed(2) : 0, gaps };
  }, { pose, cam });
}
export async function release(page) { await page.evaluate(() => { window.broski.debugPose = null; window.broski.resetView(); }); }
// Close-up of the jaw and neck, from the head box (CSS px).
export async function closeup(page, path) {
  const box = await page.evaluate(() => { const r = window.broski.canvas.getBoundingClientRect(); const h = window.broski.headBox(); return { x: r.left + h.x, y: r.top + h.y + window.scrollY, rx: h.rx, ry: h.ry }; });
  const w = box.rx * 3.6, top = box.y - box.ry * 0.5, hgt = box.ry * 3.0;
  await page.screenshot({ path, clip: { x: Math.max(0, box.x - w / 2), y: Math.max(0, top), width: w, height: hgt }, fullPage: true });
}
