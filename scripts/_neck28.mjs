// 1.19.2 neck metrics shared by v28-test.mjs and v28-measure.mjs.
// Front view, neutral pose, mask render (head red, body green). Rows run bottom-first in the capture.
export async function neckMetrics(page, style) {
  await page.goto(page.__base + "?style=" + style, { waitUntil: "networkidle" }); await page.waitForTimeout(700);
  return page.evaluate(async () => {
    const s = window.broski; const raf = () => new Promise((r) => requestAnimationFrame(() => r()));
    s.debugPose = { yaw: 0, pitch: 0, roll: 0 }; s.setCamera(0, 0.0, 5.2);
    for (let i = 0; i < 5; i++) await raf();
    s.debugMask = true; await raf(); const m = await s.capture(); s.debugMask = false; await raf();
    const W = m.w, H = m.h, M = m.px;
    // screen-down rows: row r (0 = top) reads capture row H-1-r
    const R = (x, r) => M[((H - 1 - r) * W + x) * 4] > 128, G = (x, r) => M[((H - 1 - r) * W + x) * 4 + 1] > 128 && !R(x, r);
    // longest run of matching pixels in the row (gaps of up to 2 px allowed), so stray pixels at the edges don't count
    const rowSpan = (f, r) => { let best = null, a = -1, b = -1, gap = 0; for (let x = 0; x <= W; x++) { const on = x < W && f(x, r); if (on) { if (a < 0) a = x; b = x; gap = 0; } else if (a >= 0 && (++gap > 2 || x >= W)) { const w = b - a + 1; if (!best || w > best.w) best = { a, b, w }; a = -1; gap = 0; } } return best; };
    let headTop = -1, headBot = -1, headW = 0, headRow = -1;
    for (let r = 0; r < H; r++) { const sp = rowSpan(R, r); if (!sp) continue; if (headTop < 0) headTop = r; headBot = r; if (sp.w > headW) { headW = sp.w; headRow = r; } }
    const headH = headBot - headTop + 1;
    // neck: narrowest body span from the jaw down to 0.9 head heights below it
    const rows = []; for (let r = headBot + Math.max(4, Math.round(0.03 * headH)); r < Math.min(H, headBot + Math.round(1.6 * headH)); r++) { const sp = rowSpan(G, r); rows.push({ r, w: sp ? sp.w : 0, a: sp ? sp.a : 0, b: sp ? sp.b : 0 }); }
    const lim = rows.filter((x) => x.r <= headBot + Math.round(0.9 * headH) && x.w > 0.1 * headW);
    let neck = lim[0]; for (const x of lim) if (x.w < neck.w) neck = x;
    const hx = neck.w / 2;
    // trapezius slope: the angle below horizontal of the silhouette between the row where the body is as wide as the head and the row
    // where it is 1.6x that. ease = head heights it takes to go from 1.2x the neck's width to the head's width (longer = gentler).
    const after = rows.filter((x) => x.r >= neck.r && x.w > 0);
    const A = after.find((x) => x.w >= headW * 1.0) ?? after[after.length - 1];
    const Bt = after.find((x) => x.r > A.r && x.w >= headW * 1.6); const B = Bt ?? after[after.length - 1];
    const dx = (B.w - A.w) / 2, dy = B.r - A.r;
    const angle = dx > 0 ? Math.atan2(dy, dx) * 180 / Math.PI : 90;
    const E0 = after.find((x) => x.w >= neck.w * 1.2) ?? A; const easeLen = (A.r - E0.r) / headH;
    // sharpest flare: largest growth of half width over a window of 0.06 head heights
    const win = Math.max(3, Math.round(0.06 * headH)); let flare = 0;
    for (let i = 0; i + win < after.length; i++) { const g = (after[i + win].w - after[i].w) / 2 / win; if (g > flare) flare = g; }
    const baseRow = rows.find((x) => x.r >= headBot + Math.round(0.14 * headH)); const widen = baseRow && baseRow.w ? baseRow.w / neck.w : 0;
    const cx = (neck.a + neck.b) / 2, hc = (rowSpan(R, headRow).a + rowSpan(R, headRow).b) / 2;
    return { ratio: +(neck.w / headW).toFixed(3), neckW: neck.w, headW, headH, neckRow: +((neck.r - headBot) / headH).toFixed(2), slopeDeg: +angle.toFixed(1), ease: +easeLen.toFixed(2), reachedHeadWidth: !!Bt, flare: +flare.toFixed(2), widen: +widen.toFixed(2), baseRatio: +((rows.find((x) => x.r >= headBot + 0.55 * headH)?.w ?? 0) / headW).toFixed(2), offsetX: +((cx - hc) / headW).toFixed(3), W, H };
  });
}

// Side view: how far the neck's centre sits in front of the head's centre (fraction of the head's depth; + = forward, toward the face).
export async function neckForward(page, style) {
  await page.goto(page.__base + "?style=" + style, { waitUntil: "networkidle" }); await page.waitForTimeout(600);
  return page.evaluate(async () => {
    const s = window.broski; const raf = () => new Promise((r) => requestAnimationFrame(() => r()));
    s.debugPose = { yaw: 0, pitch: 0, roll: 0 }; s.setCamera(Math.PI / 2, 0.0, 5.2);
    for (let i = 0; i < 5; i++) await raf();
    s.debugMask = true; await raf(); const m = await s.capture(); s.debugMask = false; await raf();
    const W = m.w, H = m.h, M = m.px;
    const R = (x, r) => M[((H - 1 - r) * W + x) * 4] > 128, G = (x, r) => M[((H - 1 - r) * W + x) * 4 + 1] > 128 && !R(x, r);
    const run = (f, r) => { let best = null, a = -1, b = -1, gap = 0; for (let x = 0; x <= W; x++) { const on = x < W && f(x, r); if (on) { if (a < 0) a = x; b = x; gap = 0; } else if (a >= 0 && (++gap > 2 || x >= W)) { const w = b - a + 1; if (!best || w > best.w) best = { a, b, w }; a = -1; gap = 0; } } return best; };
    let top = -1, bot = -1, hw = 0, hc = 0;
    for (let r = 0; r < H; r++) { const sp = run(R, r); if (!sp) continue; if (top < 0) top = r; bot = r; if (sp.w > hw) { hw = sp.w; hc = (sp.a + sp.b) / 2; } }
    const hh = bot - top + 1; const row = bot + Math.round(0.12 * hh); const nk = run(G, row);
    return nk ? { headDepth: hw, neckDepth: nk.w, fwd: +((hc - (nk.a + nk.b) / 2) / hw).toFixed(3), face: "x" } : null;
  });
}
