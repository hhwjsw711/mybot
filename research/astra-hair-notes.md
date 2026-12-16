# Astra hair notes (1.25.15 hair realism pass)

Model: gpt-6.3-astra (found by listing /v1/models and grepping for astra / 6.3). Two calls through the Responses API. No keys are stored here.
Ideas only from mesh-2-hair (MIT); none of its code was used. Astra output was treated as a draft, reviewed, adapted into our own raw WebGL2 code and tested.

## What was adopted from call 1 (draft of the generator, shaders and sway)
- flowDir: scalp flow with an off-centre crown whorl, a soft side part and low-frequency coherent variation. Tuned by us: long hair parts more softly (0.35 instead of 1.15) and the fringe sweeps back, not forward; tied styles push front roots up and back.
- makeClumps: spatial-hash clump guides; cards in a clump share direction and length and converge toward the guide curve toward the tip. The ponytail tail gets its own clump hash.
- makeUnder: fine, thinner under-layer marked by layer -1, capped at +24% triangles. Tuned by us: lies lower so it is seen only in gaps, shorter on long and tied styles, and long-style under cards that would run past the hairline onto the forehead are cut there.
- Hair shaders: two-lobe anisotropic highlight (R tight and white, TRT broader, shifted the other way along the strand, broken up by per-strand noise), lobes by squaring instead of pow(), ordered smoothstep edges, safe normal fallback. Tuned by us: the TRT tint uses the hair colour itself (Astra's sqrt tint washed brown hair grey), lobe strengths lowered.
- Sway: CPU spring from the relative rotation between head matrices, one vec3 uniform, weighted by t^2 from root to tip, none for lashes, the under-layer or pinned tie/bun cards (layer >= 2).

## What was adopted from call 2 (review)
- Clumps never join a guide whose flow runs the other way (dot > 0.35), so locks do not cross the part.
- Tied styles: the arc from root to tie is biased toward the tie.
- flat card metadata varyings.
- One sway amplitude per style (removed the per-card 0.9-1.1 factor) so clumped cards stay together.

## Not adopted
- Call 2 item 1 (depth ordering): already handled by the existing alpha-to-coverage pass plus alpha-over pass; Astra did not see the draw code.
- Under-layer ellipsoid curvature fix: the under-layer now sits on the real scalp, so not needed.
- Highlight visibility term and early-out for under/lash fragments: tuned by hand instead; frame time did not regress.

## Call 1 prompt
~~~
You are helping improve real-time hair for a small raw-WebGL2 avatar (no three.js, no WebGPU). The head is ~0.2 units tall (metres-ish scale), y up, +z is the face direction. Hair is strand CARDS (camera-independent ribbons, 2 verts per strand point) built on the CPU in TypeScript from the subdivided scalp mesh, rendered with a 512x512 strand atlas (R=alpha, G=per-strand shade), alpha-to-coverage pass then an alpha 'over' pass. Styles: bald, buzz, short, curly (short cards) and bob, long, waves, ponytail, bun (longHair()). It must stay fast on iPhone (WebGL2, mobile GPU) and the CPU rebuild runs only when a slider moves.

Goal for this pass, borrowing IDEAS (not code) from the MIT mesh-2-hair project:
1. A smooth flow-field direction across the scalp (crown whorl, a side part, fringe sweeping forward/sideways, low-frequency coherent variation), shared by all styles.
2. Clumped cards (strands in a clump share direction/length and converge toward the clump guide toward the tip) plus a finer, thinner, darker under-layer close to the scalp that fills gaps.
3. Two-lobe anisotropic highlight along the strand (Marschner-style R lobe shifted toward the root, white and tight; TRT lobe shifted toward the tip, tinted and broader, broken up by per-strand noise), using the vertex tangent aT.
4. A small secondary-motion sway on head turns and nods: a CPU spring on head angular velocity giving one vec3 uniform in head-local space, applied in the vertex shader weighted root (0) to tip (1) by aUV.y, larger for long styles, zero for lashes, cheap.

Please return: (a) a TypeScript flowDir(p, nn, style) function and a clump helper that plug into the code below (same helper names: add, scl, sub, dot, cross, norm, tang, sstep, R()), (b) the under-layer generation, (c) replacement HAIR_VS and HAIR_FS GLSL ES 3.00 keeping the same attributes, uniforms and the two-pass alpha scheme (add uniforms uSway vec3 and uSwayAmt float), (d) the CPU spring code for uSway given the head model matrix each frame. Be concise, code first, short notes after. Keep triangle count growth under ~30%.

=== current card generator (TypeScript) ===
function hairline(p: V3, ey: number) { const ax = Math.abs(p[0]); const hf = ey + 0.062 + 0.012 * sstep(0.02, 0.065, ax) - 0.004 * sstep(0, 0.03, ax); let hl = hf + (-0.055 - hf) * sstep(0.045, -0.06, p[2]); hl = hl + (ey - 0.012 - hl) * sstep(0.055, 0.075, ax) * sstep(0.075, 0.04, p[2]) * sstep(-0.01, 0.03, p[2]); return p[1] - hl; }
// 1.25.10 long hair (Wayne pt73u "add a few long women hair options in Realistic"): Bob, Long, Waves, Ponytail, Bun as strand cards that
// drape over the head ellipsoid, clear the face and neck, and fall behind the shoulders (body proxies measured from the mesh).
type CardFn = (pts: V3[], side: V3[], widths: number[], rnd: number, layer: number) => void;
function longHair(card: CardFn, R: () => number, ey: number): void {
  const st = hairStyle;
  let shY = -1; for (let i = 0; i < NF; i++) { const x = Math.abs(fpos[i * 3]); if (x > 0.13 && x < 0.16) shY = Math.max(shY, fpos[i * 3 + 1]); }
  if (shY < -0.9) shY = ey - 0.2;
  let zMin = 1, zMax = -1, rx = 0.05; for (let i = 0; i < NF; i++) { const y = fpos[i * 3 + 1]; if (y < shY - 0.02 && y > shY - 0.09) { zMin = Math.min(zMin, fpos[i * 3 + 2]); zMax = Math.max(zMax, fpos[i * 3 + 2]); rx = Math.max(rx, Math.abs(fpos[i * 3])); } }
  const cz = zMin < zMax ? (zMin + zMax) / 2 : -0.01, rz = zMin < zMax ? Math.max(0.03, (zMax - zMin) / 2) : 0.08;
  let ncz = 0, nc = 0, nr = 0.045; for (let i = 0; i < NF; i++) { const y = fpos[i * 3 + 1]; if (y < ey - 0.135 && y > ey - 0.155) { ncz += fpos[i * 3 + 2]; nc++; } } ncz = nc ? ncz / nc : -0.02;
  for (let i = 0; i < NF; i++) { const y = fpos[i * 3 + 1]; if (y < ey - 0.135 && y > ey - 0.155) nr = Math.max(nr, Math.min(0.07, Math.hypot(fpos[i * 3], fpos[i * 3 + 2] - ncz))); }
  const backZ = (x: number, lf: number): number => { const fx = Math.min(1, Math.abs(x) / (rx + 0.01)); return cz - rz * Math.sqrt(Math.max(0, 1 - fx * fx)) - 0.005 - lf; };
  const keep = (p: V3, lf: number): V3 => {
    let q = pushOut(p, lf);
    if (q[2] > HC[2] + 0.012 && q[1] < ey + 0.03 && q[1] > ey - 0.14 && Math.abs(q[0]) < 0.074 + lf) q = [Math.sign(q[0] || 1) * (0.074 + lf), q[1], q[2]];
    if (q[1] < ey - 0.06 && q[1] > shY - 0.02) { const dx = q[0], dz = q[2] - ncz; const l = Math.hypot(dx, dz) || 1; const want = nr + 0.005 + lf; if (l < want) q = [dx / l * want, q[1], ncz + dz / l * want]; }
    if (q[1] < shY + 0.012) { const zb = backZ(q[0], lf); if (q[2] > zb) q = [q[0], q[1], zb]; }
    return q;
  };
  const outN = (p: V3): V3 => norm(sub(p, [0, Math.min(p[1], HC[1]), p[1] < shY ? cz : HC[2]]));
  const strand = (pts: V3[], w: number, rnd: number, layer: number): void => {
    const side: V3[] = [], wid: number[] = []; const S = pts.length;
    for (let k = 0; k < S; k++) { const t = k / (S - 1); const d = norm(k < S - 1 ? sub(pts[k + 1], pts[k]) : sub(pts[k], pts[k - 1])); side.push(norm(cross(outN(pts[k]), d))); wid.push(w * (1 - 0.4 * t * t) * (0.8 + R() * 0.4)); }
    card(pts, side, wid, rnd, layer);
  };
  const ellZ = (y: number, out: number): number => HC[2] - HR[2] * Math.sqrt(Math.max(0, 1 - ((y - HC[1]) / HR[1]) ** 2)) - out;
  const tie: V3 = st === "bun" ? [0, ey + 0.075, ellZ(ey + 0.075, 0.022)] : [0, ey + 0.025, ellZ(ey + 0.025, 0.004)];
  const toTie = st === "ponytail" || st === "bun";
  const layers = toTie ? [0.0012, 0.0028] : st === "bob" ? [0.0015, 0.0045, 0.0075, 0.0105] : [0.0015, 0.0045, 0.0075, 0.0105, 0.0135];
  for (let f = 0; f < m; f++) {
    const vs = [Q[f * 4], Q[f * 4 + 1], Q[f * 4 + 2], Q[f * 4 + 3]]; const c = scl(vs.reduce((s, v) => add(s, fp3(v)), [0, 0, 0]), 0.25);
    if (hairline(c, ey) < -0.004) continue;
    const area = Math.hypot(...cross(sub(fp3(vs[2]), fp3(vs[0])), sub(fp3(vs[3]), fp3(vs[1])))) * 0.5;
    const per = area * (toTie ? 16000 : 7500); let cnt = Math.floor(per) + (R() < per % 1 ? 1 : 0);
    while (cnt-- > 0) {
      const u = R(), v = R(); const lerp4 = (g: (i: number) => V3) => add(add(scl(g(vs[0]), (1 - u) * (1 - v)), scl(g(vs[1]), u * (1 - v))), add(scl(g(vs[2]), u * v), scl(g(vs[3]), (1 - u) * v)));
      const p0 = lerp4(fp3); const nn = norm(lerp4(fn3));
      const hl = hairline(p0, ey); if (hl < 0) continue; if (Math.abs(p0[0]) > 0.055 && p0[1] < ey + 0.012 && p0[2] < 0.03) continue;
      for (let li = 0; li < layers.length; li++) {
        if (li > 0 && R() < 0.25) continue;
        const lift = layers[li]; const pts: V3[] = [];
        if (toTie) {
          const S = 8; for (let k = 0; k < S; k++) { const t = k / (S - 1); const e = t * t * (3 - 2 * t); pts.push(pushOut(add(scl(p0, 1 - e), scl(add(tie, [(R() - 0.5) * 0.004, (R() - 0.5) * 0.004, 0]), e)), lift * (1 - 0.6 * t) + 0.0006)); }
          strand(pts, 0.011, R(), li / Math.max(1, layers.length - 1)); continue;
        }
        const sx = Math.sign(p0[0]) || (R() < 0.5 ? -1 : 1);
        const front = sstep(-0.02, 0.05, p0[2]);
        let d = tang(norm([sx * (0.3 + 0.55 * front), -1 + 0.5 * front, -0.25 - 0.3 * front]), nn);
        const endY = st === "bob" ? ey - 0.115 - R() * 0.012 : ey - 0.30 - R() * 0.05;
        const total = Math.max(0.03, (p0[1] - endY) * (st === "bob" ? 1.3 : 1.12) + 0.02);
        const S = st === "bob" ? 10 : 15; const seg = total / (S - 1);
        let p = keep(add(p0, scl(nn, lift * 0.3)), lift * 0.4);
        const phase = R() * 6.283;
        for (let k = 0; k < S; k++) { const t = k / (S - 1);
          pts.push(p);
          d = norm(add(d, [0, -0.45 - 0.6 * t, 0]));
          if (st !== "bob" && p[1] < ey - 0.02) { const zb = backZ(p[0], lift); if (p[2] > zb - 0.01) d = norm(add(d, [0, 0, -(p[2] > ncz - 0.01 ? 1.3 : 0.7) * sstep(ey - 0.02, ey - 0.11, p[1])])); }
          if (st === "bob" && t > 0.7) d = norm(add(d, [-Math.sign(p[0] || sx) * 0.5, 0.1, 0]));
          const np = keep(add(p, scl(d, seg)), lift * (0.7 + 0.3 * t));
          d = norm(sub(np, p)); p = np; }
        if (st === "waves") for (let k = 1; k < S; k++) { const t = k / (S - 1); const dd = norm(sub(pts[k], pts[k - 1])); const sd = norm(cross(outN(pts[k]), dd)); pts[k] = add(pts[k], scl(sd, 0.0075 * Math.sin(k * 1.35 + phase) * sstep(0.12, 0.4, t))); }
        strand(pts, st === "bob" ? 0.012 : 0.0135, R(), li / (layers.length - 1));
      } } }
  if (st === "ponytail") {
    const ax = norm([0, -0.35, -1]); const ux = [1, 0, 0], vx = norm(cross(ax, ux));
    for (let c = 0; c < 340; c++) { const a = R() * 6.283, r = Math.sqrt(R()) * 0.011; const o = add(scl(ux, Math.cos(a) * r), scl(vx, Math.sin(a) * r));
      const S = 13, Lt = 0.24 + R() * 0.06; let p = add(tie, o); let d = norm(add(ax, scl(o, 25))); const pts: V3[] = [];
      for (let k = 0; k < S; k++) { const t = k / (S - 1); pts.push(p); d = norm(add(d, [o[0] * 6 * (1 - t), -0.5 - 0.7 * t, 0])); const np = keep(add(p, scl(d, Lt / (S - 1))), 0.002 + r * 0.3); d = norm(sub(np, p)); p = np; }
      strand(pts, 0.011, R(), 0.6 + 0.4 * (r / 0.011)); }
  }
  if (st === "bun") {
    const rb = 0.027;
    for (let c = 0; c < 320; c++) { const axis = norm([R() - 0.5, R() - 0.5, R() - 0.5]); const u0 = norm(cross(axis, Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), v0 = cross(axis, u0);
      const r = rb * (0.75 + R() * 0.3); const th0 = R() * 6.283; const S = 11; const pts: V3[] = [];
      for (let k = 0; k < S; k++) { const th = th0 + k / (S - 1) * 4.2; pts.push(add(tie, add(scl(u0, Math.cos(th) * r), scl(v0, Math.sin(th) * r)))); }
      card(pts, pts.map(() => axis), pts.map((_, k) => 0.011 * (1 - 0.3 * k / (S - 1))), R(), 0.4 + 0.6 * (r / rb)); }
  }
}
// head proxy ellipsoid for card collision
const HC = [0, 0.035, -0.008], HR = [0.079, 0.112, 0.1];
function pushOut(p: V3, minLift: number) { const d = [(p[0]-HC[0])/HR[0], (p[1]-HC[1])/HR[1], (p[2]-HC[2])/HR[2]]; const l = Math.hypot(d[0], d[1], d[2]); const want = 1 + minLift / 0.09; if (l < want && p[1] > -0.06) return [HC[0] + d[0]/l*want*HR[0], HC[1] + d[1]/l*want*HR[1], HC[2] + d[2]/l*want*HR[2]]; return p; }
function buildCards() {
  const V: number[] = [], I: number[] = []; const R = rng(1234);
  const card = (pts: V3[], side: V3[], widths: number[], rnd: number, layer: number, bd: V3 = [0, 0, 0], bq: V3 = [0, 0, 0], bw: V3 = [0, 0, 0]) => { const b = V.length / 19; const S = pts.length;
    for (let k = 0; k < S; k++) { const t = k / (S - 1); const T = norm(k < S - 1 ? sub(pts[k+1], pts[k]) : sub(pts[k], pts[k-1]));
      for (const sgn of [-1, 1]) { const p = add(pts[k], scl(side[k], sgn * widths[k] * 0.5)); V.push(p[0], p[1], p[2], T[0], T[1], T[2], sgn < 0 ? 0 : 1, t, rnd, layer, bd[0], bd[1], bd[2], bq[0], bq[1], bq[2], bw[0], bw[1], bw[2]); } }
    for (let k = 0; k < S - 1; k++) { const a = b + k*2; I.push(a, a+1, a+3, a, a+3, a+2); } };
  const ey = eyes.L[1];
  const LONG = ["bob", "long", "waves", "ponytail", "bun"].includes(hairStyle);
  if (LONG) longHair(card, R, ey);
  if (hairStyle !== "bald" && !LONG) {
    const medium = hairStyle === "medium", buzz = hairStyle === "buzz", curly = hairStyle === "curly";
    const crown = [0, 0.125, -0.045];
    const layers = medium ? [0.002, 0.005, 0.009, 0.013] : buzz ? [0.0005, 0.0011] : curly ? [0.0012, 0.0028, 0.0045] : [0.0008, 0.0018, 0.003];
    for (let f = 0; f < m; f++) {
      const vs = [Q[f*4], Q[f*4+1], Q[f*4+2], Q[f*4+3]]; const c = scl(vs.reduce((s, v) => add(s, fp3(v)), [0,0,0]), 0.25);
      if (hairline(c, ey) < -0.004) continue;
      const area = Math.hypot(...cross(sub(fp3(vs[2]), fp3(vs[0])), sub(fp3(vs[3]), fp3(vs[1])))) * 0.5;
      const per = area * (medium ? 9000 : buzz ? 52000 : 36000); let cnt = Math.floor(per) + (R() < per % 1 ? 1 : 0);
      while (cnt-- > 0) {
        const u = R(), v = R(); const lerp4 = (g: (i: number) => V3) => add(add(scl(g(vs[0]), (1-u)*(1-v)), scl(g(vs[1]), u*(1-v))), add(scl(g(vs[2]), u*v), scl(g(vs[3]), (1-u)*v)));
        const p0 = lerp4(fp3); const nn = norm(lerp4(fn3));
        const hl = hairline(p0, ey); if (hl < 0) continue; if (Math.abs(p0[0]) > 0.055 && p0[1] < ey + 0.012 && p0[2] < 0.03) continue;
        const edge = sstep(0, 0.012, hl);
        for (let li = 0; li < layers.length; li++) {
          if (li === layers.length - 1 && R() < 0.45) continue;
          let dir = tang(norm(sub(p0, crown)), nn);
          const front = sstep(0.02, 0.07, p0[2]) * sstep(ey + 0.03, ey + 0.09, p0[1]);
          dir = tang(add(add(dir, scl([0, -1, 0], medium ? 0.9 : 0.45)), scl([0.0, -0.4, 1], front * (medium ? 0.4 : 0.9))), nn);
          const clumpJ = medium ? (R() - 0.5) * 0.5 : (Math.sin(p0[0] * 240 + p0[2] * 170) + Math.sin(p0[1] * 290 - p0[0] * 130 + 1.7)) * (curly ? 0.7 : 0.32) + (R() - 0.5) * (curly ? 0.6 : 0.14);
          dir = tang(add(dir, scl(cross(nn, dir), clumpJ)), nn);
          const L = (medium ? (0.045 + R() * 0.035) * (1 - 0.55 * front) : (buzz ? 0.0032 + R() * 0.0022 : curly ? 0.013 + R() * 0.008 : 0.010 + R() * 0.009)) * (0.55 + 0.45 * edge) * (li === 0 ? 0.8 : 1);
          const S = medium ? 7 : 4; const pts: V3[] = [], side: V3[] = [], wid: number[] = [];
          let p = add(p0, scl(nn, layers[li] * 0.3)); let d = dir; const lift = layers[li]; const R0 = 0.092;
          for (let k = 0; k < S; k++) { const t = k / (S - 1);
            const lifted = add(p, scl(nn, lift * Math.min(1, t * 3 + 0.2))); const pp = medium ? pushOut(lifted, lift * (0.6 + 0.4 * t)) : lifted; pts.push(pp);
            side.push(norm(cross(nn, d))); wid.push((medium ? 0.011 : buzz ? 0.0032 : 0.0042) * (1 - 0.45 * t) * (0.8 + R() * 0.4));
            const g = medium ? [0, -1, 0] : [0, 0, 0]; d = norm(add(d, scl(g, 0.45 * t)));
            if (curly) d = tang(add(d, scl(cross(nn, d), k % 2 ? 0.95 : -0.95)), nn);
            p = add(p, scl(d, L / (S - 1))); if (!medium) { p = sub(p, scl(nn, (L / (S - 1)) ** 2 * (k + 1) / R0)); d = tang(d, nn); } }
          card(pts, side, wid, R(), li / (layers.length - 1));
        } } }
  }
  hairCount = I.length; lashStart = I.length;
  // lash cards along the lid edge (fine vertex v == coarse vertex point v, so they follow blink)
  for (const sd of ["L", "R"] as const) { const lp = meta.loops[sd]; const ec = sd === "L" ? eyes.L : eyes.R;
    for (const [ids, up] of [[lp.up, 1], [lp.lo, 0]] as [number[], number][]) {
      const pts0 = ids.map(i => fp3(i)); const cnt = up ? 60 : 26;
      for (let c = 0; c < cnt; c++) { const s = (c + R() * 0.6) / cnt * (pts0.length - 1); const i0 = Math.floor(s), fr = s - i0; const i1 = Math.min(i0 + 1, pts0.length - 1);
        const root = add(scl(pts0[i0], 1 - fr), scl(pts0[i1], fr)); const along = norm(sub(pts0[i1], pts0[Math.max(0, i1 - 1)] ) );
        const out = norm(sub(root, [ec[0], ec[1], ec[2]])); const tpos = s / (pts0.length - 1); const prof = Math.sin(Math.PI * (0.12 + 0.8 * tpos));
        const L = (up ? 0.0068 : 0.0026) * (0.4 + 0.6 * prof) * (0.85 + R() * 0.3);
        let d = norm(add(scl(out, up ? 0.25 : 0.15), up ? [0, 0.3, 1] : [0, -0.55, 1]));
        const er = ec[3]; const pts: V3[] = [], side: V3[] = [], wid: number[] = []; let p = add(add(root, scl(out, 0.0004)), up ? [0, -0.2 * er, 0.07 * er] : [0, 0.03 * er, 0.05 * er]);
        for (let k = 0; k < 4; k++) { const t = k / 3; pts.push(p); side.push(along); wid.push((up ? 0.0017 : 0.0012) * (1 - 0.3 * t));
          d = norm(add(d, [0, up ? 0.3 : -0.1, -0.08])); p = add(p, scl(d, L / 3)); }
        const lerpI = (g: (i: number) => V3): V3 => add(scl(g(ids[i0]), 1 - fr), scl(g(ids[i1]), fr));
        card(pts, side, wid, R(), up ? 1 : 0.9, lerpI(bl3), lerpI(sq3), lerpI(sw3));
      } } }
  lashCount = I.length - lashStart;
  gl.bindVertexArray(hvao); gl.bindBuffer(gl.ARRAY_BUFFER, hvb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, hib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(I), gl.DYNAMIC_DRAW);
  (window as any).__cards = { style: hairStyle, hairTris: hairCount / 3, lashTris: lashCount / 3, verts: V.length / 19 };
}

=== current hair shaders ===
export const HAIR_VS = /* glsl */ `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aT; layout(location=2) in vec2 aUV; layout(location=3) in vec2 aM;
layout(location=4) in vec3 aB; layout(location=5) in vec3 aQ; layout(location=6) in vec3 aW; uniform mat4 uVP; uniform mat4 uM; uniform vec2 uBlink2; uniform float uSq; uniform vec2 uSurp2; uniform float uLash; out vec3 vP; out vec3 vT; out vec2 vUV; out vec2 vM; out float vFade;
void main(){float bl=aP.x>0.0?uBlink2.x:uBlink2.y; vec3 p=aP+aB*bl+aQ*uSq+aW*(aP.x>0.0?uSurp2.x:uSurp2.y);
  float upL=step(0.95,aM.y)*uLash; p+=vec3(0.0,-0.0062,0.0018)*aUV.y*bl*upL;   // 1.25.10: upper lashes fold down onto the closed lid
  vFade=1.0-smoothstep(0.55,0.95,bl)*upL*0.85;   // and fade as the lid shuts, so a closed eye reads as one clean lash line
  vP=p;vT=aT;vUV=aUV;vM=aM;gl_Position=uVP*uM*vec4(p,1.0);}`;

export const HAIR_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vP; in vec3 vT; in vec2 vUV; in vec2 vM; in float vFade;
uniform vec3 uCam; uniform vec3 uHair; uniform sampler2D uStr; uniform float uLash; uniform float uSolid; uniform vec4 uHi; uniform float uLong; out vec4 o;
${NOISE}
void main(){
  // 1.25.10 long cards: mirror-repeat the dense middle of the strand atlas along the card so long hair stays full to the tips
  float tv=mix(vUV.y,0.2+0.3*abs(fract(vUV.y*1.8)*2.0-1.0),uLong*(1.0-uLash));
  vec4 s=texture(uStr,vec2(vUV.x*0.5+vM.x*0.5,tv));
  float a=s.r*smoothstep(0.0,0.06,vUV.y)*smoothstep(0.0,0.3,vUV.x)*smoothstep(1.0,0.7,vUV.x)*smoothstep(1.0,mix(0.75,0.93,uLong),vUV.y);
  a=min(1.0,a*mix(1.0,1.5,uLong*(1.0-uLash)));
  a=mix(a,min(1.0,s.r*1.4*smoothstep(1.0,0.5,vUV.y)*smoothstep(0.0,0.2,vUV.x)*smoothstep(1.0,0.8,vUV.x)),uLash)*vFade;
  if(a<0.12) discard;
  if(uSolid>0.5){ o=vec4(0.0,0.0,0.0,smoothstep(0.12,0.45,a)); return; }   // 1.25.10: soft alpha (blended "over") so strand edges never add light over the page
  vec3 V=normalize(uCam-vP); vec3 T=normalize(vT);
  vec3 head=normalize(vP-vec3(0.0,0.03,-0.01));
  vec3 N=normalize(head-dot(head,T)*T);
  float shade=mix(0.84,0.97,s.g)*mix(0.94,1.04,vM.x);
  float root=mix(0.6,1.0,smoothstep(0.0,mix(0.5,0.12,uLong),vUV.y))*mix(0.78,1.0,vM.y);
  vec3 alb=uHair*shade*root;
  alb=mix(alb,uHi.rgb*shade*mix(0.75,1.0,root),uHi.w*step(0.6,fract(vM.x*7.31))*0.8*(1.0-uLash));
  vec3 col=vec3(0.0); vec3 Ls[3]=vec3[3](L0,L1,L2); vec3 Cs[3]=vec3[3](C0,C1,C2);
  for(int i=0;i<3;i++){ vec3 L=Ls[i]; float ndl=dot(N,L); vec3 H=normalize(L+V);
    vec3 T1=normalize(T+N*0.08), T2=normalize(T-N*0.12);
    float t1=dot(T1,H), t2=dot(T2,H);
    float s1=pow(sqrt(max(1.0-t1*t1,0.0)),120.0)*0.03*smoothstep(0.35,0.85,a);
    float s2=pow(sqrt(max(1.0-t2*t2,0.0)),28.0)*0.25*smoothstep(0.2,0.7,a);
    float vis=clamp(ndl*0.5+0.5,0.0,1.0);
    float sk=mix(1.0,0.55,uLong); s1*=sk; s2*=sk;
    col+=Cs[i]*(alb*vis*0.26+(vec3(s1)*mix(vec3(1.0),normalize(uHair+0.01)*1.2,0.6)+alb*s2*1.2)*vis*root*(1.0-uLash*0.95));
  }
  col+=alb*hemi(N)*0.32*root;
  col=aces(col);
  o=vec4(fxA(pow(col,vec3(1.0/2.2))),a);
}`;


~~~

## Call 1 reply
```ts
// (a) Shared scalp flow. All distances are in head-local units.
// Assumes nn is normalized and tang(v,n) returns a normalized projection.

function flowDir(p: V3, nn: V3, style: string): V3 {
  const x = p[0], y = p[1], z = p[2];
  const tied = style === "ponytail" || style === "bun";
  const long = tied || style === "bob" || style === "long" || style === "waves";

  // Slightly off-centre crown.
  const dx = x - 0.009, dz = z + 0.043;
  const r2 = dx * dx + dz * dz;
  const ir = 1 / Math.sqrt(r2 + 0.000036);

  const top = sstep(0.25, 0.85, nn[1]);
  const front = sstep(0.005, 0.065, z);
  const whorl = Math.exp(-r2 / 0.0018) * top;

  // Part curves gently from the crown toward the forehead.
  const partX = -0.018 + 0.009 * Math.sin(24 * z + 0.4);
  const partSide = Math.tanh((x - partX) / 0.008);
  const part = top * sstep(-0.055, 0.015, z);

  let d: V3 = [
    dx * ir * 0.82 - dz * ir * whorl * 1.35,
    -0.38 - 0.85 * (1 - top),
    dz * ir * 0.82 + dx * ir * whorl * 1.35
  ];

  // Split away from the part, then sweep the fringe.
  d[0] += part * partSide * 1.15;
  d[0] += front * (long ? 0.34 : 0.48);
  d[2] += front * (long ? 0.12 : 0.75);

  if (long) {
    d[0] += 0.65 * front * partSide;
    d[2] -= 0.45 * (1 - top);
    d[1] -= 0.35;
  }

  if (tied) {
    d[2] -= 1.25;
    d[1] += style === "bun" ? 0.65 : 0.25;
  }

  // Continuous, low-frequency directional variation. No per-root RNG.
  const noise =
    0.14 * Math.sin(67 * x + 31 * z + 19 * y) +
    0.09 * Math.sin(48 * y - 39 * x + 51 * z + 1.7);

  // Safe projection near the whorl's singularity.
  d = sub(d, scl(nn, dot(d, nn)));
  if (dot(d, d) < 1e-8)
    d = cross(nn, Math.abs(nn[0]) < 0.8 ? [1, 0, 0] : [0, 0, 1]);

  d = norm(d);
  return norm(add(d, scl(cross(nn, d), noise)));
}
```

### Clump helper

Use actual sampled scalp roots as guides, with a small spatial hash to find nearby guides across quad boundaries. Each guide owns its direction, length random, wave phase and one reference curve per layer.

```ts
type HairGuide = {
  p: V3;
  n: V3;
  dir: V3;
  len: number;                // shared [0,1) length random
  phase: number;
  curves: (V3[] | undefined)[];
};

function makeClumps(style: string, R: () => number) {
  const buzz = style === "buzz";
  const curly = style === "curly";
  const long = ["bob", "long", "waves", "ponytail", "bun"].includes(style);

  const radius = buzz ? 0.0035 : curly ? 0.006 :
                 long ? 0.014 : 0.0065;
  const inv = 1 / radius;
  const grid = new Map<number, HairGuide[]>();

  // Head-local coordinates, comfortably inside this packing range.
  const key = (x: number, y: number, z: number) =>
    (x + 256) * 262144 + (y + 256) * 512 + z + 256;

  function get(p: V3, n: V3): HairGuide {
    const ix = Math.floor(p[0] * inv);
    const iy = Math.floor(p[1] * inv);
    const iz = Math.floor(p[2] * inv);

    let best: HairGuide | undefined;
    let bestD = radius * radius;

    for (let x = ix - 1; x <= ix + 1; x++)
      for (let y = iy - 1; y <= iy + 1; y++)
        for (let z = iz - 1; z <= iz + 1; z++) {
          const bucket = grid.get(key(x, y, z));
          if (!bucket) continue;

          for (const g of bucket) {
            const q = sub(p, g.p);
            const d = dot(q, q);
            if (d < bestD && dot(n, g.n) > 0.92) {
              best = g;
              bestD = d;
            }
          }
        }

    if (best) return best;

    const g: HairGuide = {
      p, n,
      dir: flowDir(p, n, style),
      len: R(),
      phase: R() * Math.PI * 2,
      curves: []
    };

    const k = key(ix, iy, iz);
    const bucket = grid.get(k);
    if (bucket) bucket.push(g);
    else grid.set(k, [g]);

    return g;
  }

  function direction(g: HairGuide, p: V3, n: V3): V3 {
    const local = flowDir(p, n, style);
    const d = tang(add(scl(g.dir, 0.82), scl(local, 0.18)), n);
    return tang(add(d, scl(cross(n, d), (R() - 0.5) * 0.12)), n);
  }

  function converge(
    g: HairGuide,
    li: number,
    pts: V3[],
    project?: (p: V3, t: number) => V3
  ): void {
    const ref = g.curves[li];

    // The first generated card in each layer becomes its guide curve.
    if (!ref) {
      g.curves[li] = pts.slice();
      return;
    }

    if (ref.length !== pts.length) return;

    const strength = buzz ? 0.24 : curly ? 0.54 : long ? 0.68 : 0.52;

    for (let k = 1; k < pts.length; k++) {
      const t = k / (pts.length - 1);
      const w = strength * sstep(0.08, 1, t);
      const q = add(pts[k], scl(sub(ref[k], pts[k]), w));
      pts[k] = project ? project(q, t) : q;
    }
  }

  return { get, direction, converge };
}
```

### Short-card integration

Inside `buildCards()`, after `const ey = eyes.L[1]`:

```ts
// Independent RNG keeps guide creation from perturbing root sampling.
const clumps = makeClumps(hairStyle, rng(8173));
const under = makeUnderLayer(hairStyle, rng(5197));
```

Immediately after the existing root rejection tests, before the layer loop:

```ts
const guide = clumps.get(p0, nn);
under.addRoot(p0, nn, guide.dir);
```

Replace the existing `crown` direction, `clumpJ` and `L` calculation with:

```ts
let dir = clumps.direction(guide, p0, nn);

const front = sstep(0.02, 0.07, p0[2]) *
              sstep(ey + 0.03, ey + 0.09, p0[1]);

// Most length variation belongs to the guide, not individual cards.
const lr = guide.len * 0.88 + R() * 0.12;

const L = (
  medium ? (0.045 + lr * 0.035) * (1 - 0.55 * front) :
  buzz   ? 0.0032 + lr * 0.0022 :
  curly  ? 0.013  + lr * 0.008 :
           0.010  + lr * 0.009
) * (0.55 + 0.45 * edge) * (li === 0 ? 0.8 : 1);
```

Keep your point generation. For curly hair, optionally replace its alternating turn with a guide-dependent curl:

```ts
if (curly) {
  const turn = 0.88 * Math.sin(guide.phase + k * 2.35);
  d = tang(add(d, scl(cross(nn, d), turn)), nn);
}
```

Immediately before the short-card `card(...)` call:

```ts
clumps.converge(
  guide, li, pts,
  medium
    ? (q, t) => pushOut(q, lift * (0.6 + 0.4 * t))
    : undefined
);

// Rebuild ribbon axes after convergence.
for (let k = 0; k < S; k++) {
  const T = norm(sub(pts[Math.min(S - 1, k + 1)],
                     pts[Math.max(0, k - 1)]));
  let w = norm(cross(nn, T));
  if (k && dot(w, side[k - 1]) < 0) w = scl(w, -1);
  side[k] = w;
}

card(pts, side, wid, R(), li / (layers.length - 1));
```

### Long-card integration

Extend the function signature and call:

```ts
function longHair(
  card: CardFn,
  R: () => number,
  ey: number,
  clumps: ReturnType<typeof makeClumps>,
  under: ReturnType<typeof makeUnderLayer>
): void {
  // Existing body...
}
```

```ts
if (LONG) longHair(card, R, ey, clumps, under);
```

After the long-hair root rejection tests, before the layer loop:

```ts
const guide = clumps.get(p0, nn);
under.addRoot(p0, nn, guide.dir);
```

Replace the initial direction, `endY` and `phase` calculations in the non-tied branch:

```ts
const sx = Math.sign(p0[0]) || 1;
const front = sstep(-0.02, 0.05, p0[2]);

const field = clumps.direction(guide, p0, nn);

// Retain some of the original face-clearing bias.
const drape = tang(norm([
  sx * (0.3 + 0.55 * front),
  -1 + 0.5 * front,
  -0.25 - 0.3 * front
]), nn);

let d = tang(add(scl(field, 0.76), scl(drape, 0.24)), nn);

const lr = guide.len * 0.90 + R() * 0.10;
const endY = st === "bob"
  ? ey - 0.115 - lr * 0.012
  : ey - 0.30 - lr * 0.05;

const phase = guide.phase + (R() - 0.5) * 0.32;
```

Keep `total`, `seg`, gravity, collision and waves as before. Directly before the non-tied `strand(...)` call:

```ts
clumps.converge(guide, li, pts,
  (q, t) => keep(q, lift * (0.7 + 0.3 * t)));
```

For the tied branch, replace the existing straight root-to-tie interpolation with a flow-biased arc:

```ts
if (toTie) {
  const S = 8;
  const field = clumps.direction(guide, p0, nn);

  const target = add(tie, [
    (R() - 0.5) * 0.004,
    (R() - 0.5) * 0.004,
    0
  ]);

  for (let k = 0; k < S; k++) {
    const t = k / (S - 1);
    const e = t * t * (3 - 2 * t);

    let q = add(scl(p0, 1 - e), scl(target, e));

    // Zero at both endpoints; strongest near the root.
    q = add(q, scl(field, 0.028 * 4 * t * (1 - t) * (1 - t)));

    pts.push(pushOut(q, lift * (1 - 0.6 * t) + 0.0006));
  }

  clumps.converge(guide, li, pts,
    (q, t) => pushOut(q, lift * (1 - 0.6 * t) + 0.0006));

  // Layer >= 2 marks a pinned scalp-to-tie card.
  strand(pts, 0.011, R(), 2 + li / Math.max(1, layers.length - 1));
  continue;
}
```

For the ponytail itself, group neighbouring bundle roots using a separate guide hash. Add this inside `if (st === "ponytail")`, before its card loop:

```ts
const tailClumps = makeClumps("short", rng(9341));
```

Replace the tail length and initial direction:

```ts
const tg = tailClumps.get(add(tie, o), ax);
const go = sub(tg.p, tie);

const S = 13;
const Lt = 0.24 + (tg.len * 0.9 + R() * 0.1) * 0.06;

let p = add(tie, o);
let d = norm(add(ax, scl(add(scl(go, 0.8), scl(o, 0.2)), 25)));
const pts: V3[] = [];
```

Before the tail's `strand(...)` call:

```ts
tailClumps.converge(tg, 0, pts,
  q => keep(q, 0.002 + r * 0.3));
```

For bun loops, change the final layer argument to `2.4 + 0.6 * (r / rb)` so they remain pinned.

## (b) Budgeted under-layer

Three points per ribbon, four triangles. Reuse accepted root samples rather than traversing the mesh again. A negative layer value identifies under-hair without changing the vertex format.

```ts
function makeUnderLayer(style: string, R: () => number) {
  type Root = { p: V3; n: V3; d: V3 };
  const roots: Root[] = [];

  const buzz = style === "buzz";
  const long = ["bob", "long", "waves", "ponytail", "bun"].includes(style);

  function addRoot(p: V3, n: V3, d: V3) {
    roots.push({ p, n, d });
  }

  function emit(card: CardFn, baseTriangles: number): void {
    if (!roots.length || style === "bald") return;

    // Hard cap: no more than +24% triangles.
    const budget = Math.floor(baseTriangles * 0.24 / 4);

    // Long styles have relatively few roots and many segments.
    // Avoid spending the entire triangle budget on overlapping under-hair.
    const count = Math.min(
      budget,
      Math.floor(roots.length * (long ? 2.0 : buzz ? 0.45 : 0.85))
    );

    // Shuffle so a truncated budget remains spatially distributed.
    for (let i = roots.length - 1; i > 0; i--) {
      const j = Math.floor(R() * (i + 1));
      [roots[i], roots[j]] = [roots[j], roots[i]];
    }

    for (let i = 0; i < count; i++) {
      const { p, n, d } = roots[i % roots.length];

      const dir = tang(add(d, scl(cross(n, d), (R() - 0.5) * 0.34)), n);
      const side = norm(cross(n, dir));

      const L = buzz ? 0.0024 + R() * 0.0012 :
                long ? 0.014  + R() * 0.007 :
                       0.007  + R() * 0.004;

      const w = buzz ? 0.0020 : long ? 0.0065 : 0.0031;

      const offset = (R() - 0.5) * w * 1.3;
      const root = add(p, scl(side, offset));

      const pts: V3[] = [];
      const sides: V3[] = [];
      const widths: number[] = [];

      for (let k = 0; k < 3; k++) {
        const t = k * 0.5;
        const dist = L * t;

        // Local curvature approximation, with a small positive stand-off.
        const lift = (buzz ? 0.00023 : 0.00042)
                   + (buzz ? 0.00026 : 0.00062) * t;

        let q = add(root, scl(dir, dist));
        q = add(q, scl(n, lift - dist * dist / (2 * 0.092)));

        // Prefer the sampled scalp for short styles; long cards already
        // use the ellipsoid proxy and can benefit from its collision.
        pts.push(long ? pushOut(q, lift) : q);
        sides.push(side);
        widths.push(w * (1 - 0.48 * t));
      }

      card(pts, sides, widths, R(), -1);
    }
  }

  return { addRoot, emit };
}
```

Insert immediately **before** `hairCount = I.length; lashStart = I.length;`:

```ts
const baseHairTris = I.length / 3;
under.emit(card, baseHairTris);

hairCount = I.length;
lashStart = I.length;
```

The existing 19-float vertex layout is unchanged:

| `aM.y` | Meaning |
|---|---|
| `-1` | Dark under-layer |
| `0 … 1` | Normal card layer |
| `2 … 3` | Pinned scalp-to-tie or bun card |
| `0.9 / 1` with `uLash=1` | Existing lower/upper lashes |

## (c) Replacement shaders

These retain head-local lighting, the existing `${NOISE}` lighting helpers, atlas addressing, lash deformation and coverage/over passes.

```ts
export const HAIR_VS = /* glsl */ `#version 300 es
precision highp float;

layout(location=0) in vec3 aP;
layout(location=1) in vec3 aT;
layout(location=2) in vec2 aUV;
layout(location=3) in vec2 aM;
layout(location=4) in vec3 aB;
layout(location=5) in vec3 aQ;
layout(location=6) in vec3 aW;

uniform mat4 uVP;
uniform mat4 uM;
uniform vec2 uBlink2;
uniform float uSq;
uniform vec2 uSurp2;
uniform float uLash;

// Head-local displacement, in the same units as aP.
uniform vec3 uSway;
uniform float uSwayAmt;

out vec3 vP;
out vec3 vT;
out vec2 vUV;
out vec2 vM;
out float vFade;

void main() {
  float bl = aP.x > 0.0 ? uBlink2.x : uBlink2.y;
  float su = aP.x > 0.0 ? uSurp2.x : uSurp2.y;

  vec3 p = aP + aB * bl + aQ * uSq + aW * su;

  float upL = step(0.95, aM.y) * uLash;

  p += vec3(0.0, -0.0062, 0.0018) * aUV.y * bl * upL;
  vFade = 1.0 - smoothstep(0.55, 0.95, bl) * upL * 0.85;

  float under = 1.0 - step(-0.5, aM.y);
  float pinned = step(1.5, aM.y);
  float freeHair = (1.0 - uLash) * (1.0 - pinned) * (1.0 - under);

  // Quadratic bend: fixed roots and zero root slope.
  float t = aUV.y;
  float bend = t * t;

  // Small card-to-card variation, not independent flutter.
  float stiffness = 0.90 + 0.20 * aM.x;

  p += uSway * (uSwayAmt * freeHair * bend * stiffness);

  vP = p;
  vT = aT;
  vUV = aUV;
  vM = aM;

  gl_Position = uVP * uM * vec4(p, 1.0);
}`;
```

```ts
export const HAIR_FS = /* glsl */ `#version 300 es
precision highp float;

in vec3 vP;
in vec3 vT;
in vec2 vUV;
in vec2 vM;
in float vFade;

uniform vec3 uCam;
uniform vec3 uHair;
uniform sampler2D uStr;
uniform float uLash;
uniform float uSolid;
uniform vec4 uHi;
uniform float uLong;

out vec4 o;

${NOISE}

// Approximate sin(theta)^128 and sin(theta)^32 using squaring.
// Input is the tangent/half-vector cosine.
vec2 hairLobes(float r, float trt) {
  vec2 b = max(vec2(0.0), 1.0 - vec2(r*r, trt*trt));

  b *= b; // ^2
  b *= b; // ^4
  b *= b; // ^8
  b *= b; // ^16

  b.x *= b.x; // ^32
  b.x *= b.x; // ^64

  return b;
}

void main() {
  float t = vUV.y;
  float x = vUV.x;

  float under = 1.0 - step(-0.5, vM.y);
  float pinned = step(1.5, vM.y);
  float layer = clamp(vM.y - 2.0 * pinned, 0.0, 1.0);

  float longCard = uLong * (1.0 - uLash) * (1.0 - under);

  // Mirror-repeat dense atlas region for long ribbons.
  float tv = mix(
    t,
    0.2 + 0.3 * abs(fract(t * 1.8) * 2.0 - 1.0),
    longCard
  );

  vec2 uv = vec2(x * 0.5 + vM.x * 0.5, tv);
  vec2 strand = texture(uStr, uv).rg;

  // Explicitly ordered smoothstep edges: reversed edges are undefined.
  float edge = smoothstep(0.0, 0.30, x)
             * (1.0 - smoothstep(0.70, 1.0, x));

  float rootFade = smoothstep(0.0, mix(0.06, 0.025, under), t);
  float tipFade = 1.0 - smoothstep(mix(0.75, 0.93, longCard), 1.0, t);

  float a = strand.r * rootFade * edge * tipFade;

  a *= mix(1.0, 1.5, longCard);
  a *= mix(1.0, 1.18, under);
  a = min(1.0, a);

  float lashA = strand.r * 1.4
              * (1.0 - smoothstep(0.5, 1.0, t))
              * smoothstep(0.0, 0.2, x)
              * (1.0 - smoothstep(0.8, 1.0, x));

  a = mix(a, min(1.0, lashA), uLash) * vFade;

  if (a < 0.12) discard;

  // Existing depth/alpha-to-coverage pass.
  // No lighting, tangent normalization or extra texture reads here.
  if (uSolid > 0.5) {
    o = vec4(0.0, 0.0, 0.0, smoothstep(0.12, 0.45, a));
    return;
  }

  vec3 V = normalize(uCam - vP);
  vec3 T = normalize(vT);

  // Outward-facing strand normal, independent of ribbon winding.
  vec3 head = vP - vec3(0.0, 0.035, -0.008);
  vec3 N = head - T * dot(head, T);

  // Safe fallback if radial direction is parallel to the tangent.
  if (dot(N,N) < 1e-8) {
    N = cross(T, abs(T.y) < 0.9
                ? vec3(0.0, 1.0, 0.0)
                : vec3(1.0, 0.0, 0.0));
  }

  N = normalize(N);

  // Atlas G is per-strand variation; M.x is per-card variation.
  float fiber = clamp(strand.g, 0.0, 1.0);
  float cardNoise = fract(vM.x * 17.37 + 0.13);
  float breakup = mix(0.62, 1.24, fiber)
                * mix(0.88, 1.12, cardNoise);

  float shade = mix(0.80, 1.02, fiber)
              * mix(0.94, 1.04, vM.x);

  float root = mix(
    0.62, 1.0,
    smoothstep(0.0, mix(0.45, 0.12, longCard), t)
  );

  root *= mix(0.78, 1.0, layer);

  vec3 base = uHair;

  float dyed = uHi.w
             * step(0.6, fract(vM.x * 7.31))
             * 0.8
             * (1.0 - uLash)
             * (1.0 - under);

  base = mix(base, uHi.rgb, dyed);

  vec3 alb = base * shade * root;
  alb *= mix(1.0, 0.62, under);

  // T runs root -> tip.
  // Opposite longitudinal shifts separate the R and TRT peaks.
  float jitter = (fiber - 0.5) * 0.045
               + (cardNoise - 0.5) * 0.018;

  float shiftR   =  0.085 + jitter;
  float shiftTRT = -0.155 + jitter * 1.4;

  // Shifted tangents are constant across the light loop.
  vec3 TR   = normalize(T + N * shiftR);
  vec3 TTRT = normalize(T + N * shiftTRT);

  // TRT carries pigment; R is achromatic relative to the light.
  vec3 pigment = sqrt(max(base, vec3(0.0)));
  vec3 tintTRT = mix(vec3(0.045), pigment, 0.92);

  float specMask = smoothstep(0.22, 0.78, a)
                 * mix(0.55, 1.0, layer)
                 * mix(1.0, 0.12, under)
                 * mix(1.0, 0.05, uLash)
                 * mix(1.0, 0.72, longCard)
                 * root;

  vec3 col = vec3(0.0);
  vec3 Ls[3] = vec3[3](L0, L1, L2);
  vec3 Cs[3] = vec3[3](C0, C1, C2);

  for (int i = 0; i < 3; ++i) {
    vec3 L = Ls[i];
    vec3 H = normalize(L + V);

    float ndl = dot(N, L);
    float vis = clamp(ndl * 0.5 + 0.5, 0.0, 1.0);

    vec2 lobes = hairLobes(dot(TR, H), dot(TTRT, H));

    // R: narrow white reflection.
    float R = 0.105 * lobes.x * mix(0.82, 1.12, fiber);

    // TRT: wider, pigment-coloured, broken into individual fibers.
    float TRT = 0.22 * lobes.y * breakup;

    vec3 spec = vec3(R) + tintTRT * TRT;

    col += Cs[i] * (
      alb * vis * 0.26 +
      spec * vis * specMask
    );
  }

  col += alb * hemi(N) * 0.32;

  col = aces(col);

  // Straight alpha for the existing over pass.
  o = vec4(fxA(pow(max(col, vec3(0.0)), vec3(1.0 / 2.2))), a);
}`;
```

## (d) Head-local angular-velocity spring

Extract the relative rotation between consecutive head matrices, ignoring translation and scale. Drive a damped displacement spring opposite the rotational motion.

```ts
class HairSway {
  // Previous normalized model-matrix columns.
  private prev: V3[] | null = null;

  private pos = new Float32Array(3);
  private vel = new Float32Array(3);
  private omega = new Float32Array(3);

  reset(): void {
    this.prev = null;
    this.pos.fill(0);
    this.vel.fill(0);
    this.omega.fill(0);
  }

  update(M: ArrayLike<number>, dt: number): Float32Array {
    // WebGL column-major model matrix.
    const X = norm([M[0], M[1], M[2]]);
    const Y = norm([M[4], M[5], M[6]]);
    const Z = norm([M[8], M[9], M[10]]);

    const old = this.prev;
    this.prev = [X, Y, Z];

    // First frame, tab resume or discontinuous timing.
    if (!old || !Number.isFinite(dt) || dt <= 0 || dt > 0.1) {
      this.pos.fill(0);
      this.vel.fill(0);
      this.omega.fill(0);
      return this.pos;
    }

    const [PX, PY, PZ] = old;

    // D = transpose(previousRotation) * currentRotation.
    // Extract the axis-angle vector from its antisymmetric part.
    const sx = 0.5 * (dot(PZ, Y) - dot(PY, Z));
    const sy = 0.5 * (dot(PX, Z) - dot(PZ, X));
    const sz = 0.5 * (dot(PY, X) - dot(PX, Y));

    const sinA = Math.hypot(sx, sy, sz);
    const cosA = Math.max(-1, Math.min(1,
      0.5 * (dot(PX, X) + dot(PY, Y) + dot(PZ, Z) - 1)
    ));

    const angle = Math.atan2(sinA, cosA);

    // Treat large discontinuities as pose changes, not physical motion.
    if (angle > 0.65) {
      this.pos.fill(0);
      this.vel.fill(0);
      this.omega.fill(0);
      return this.pos;
    }

    const scale = sinA > 1e-6 ? angle / (sinA * dt) : 1 / dt;
    const filter = 1 - Math.exp(-25 * dt);

    const clampOmega = (w: number) => Math.max(-7, Math.min(7, w));

    this.omega[0] += (clampOmega(sx * scale) - this.omega[0]) * filter;
    this.omega[1] += (clampOmega(sy * scale) - this.omega[1]) * filter;
    this.omega[2] += (clampOmega(sz * scale) - this.omega[2]) * filter;

    const wx = this.omega[0];
    const wy = this.omega[1];
    const wz = this.omega[2];

    // Approximate inertial lag at a point behind and below the head.
    // target = -responseTime * cross(omega, lever)
    // lever = [0, -0.075, -0.105]
    const responseTime = 0.032;

    const tx = responseTime * (0.105 * wy - 0.075 * wz);
    const ty = responseTime * (-0.105 * wx);
    const tz = responseTime * (0.075 * wx);

    // Bound displacement before spring integration.
    const mag = Math.hypot(tx, ty, tz);
    const limit = mag > 0.014 ? 0.014 / mag : 1;

    // ~3 Hz, slightly underdamped.
    const frequency = 19.0; // radians / second
    const damping = 0.78;

    const k = frequency * frequency;
    const c = 2 * damping * frequency;

    // Semi-implicit Euler with bounded substeps.
    const steps = Math.max(1, Math.ceil(dt * 120));
    const h = dt / steps;

    for (let j = 0; j < steps; j++) {
      for (let i = 0; i < 3; i++) {
        const target = (i === 0 ? tx : i === 1 ? ty : tz) * limit;
        const acc = k * (target - this.pos[i]) - c * this.vel[i];

        this.vel[i] += acc * h;
        this.pos[i] += this.vel[i] * h;
      }
    }

    return this.pos;
  }
}

function hairSwayAmount(style: string): number {
  switch (style) {
    case "bald":     return 0;
    case "buzz":     return 0.012;
    case "short":    return 0.065;
    case "curly":    return 0.085;
    case "medium":   return 0.24;
    case "bob":      return 0.48;
    case "long":     return 0.85;
    case "waves":    return 0.95;
    case "ponytail": return 1.0;
    case "bun":      return 0;
    default:         return 0.1;
  }
}
```

Uniform setup and per-frame use:

```ts
// Once, after linking.
const sway = new HairSway();

const locSway = gl.getUniformLocation(hairProgram, "uSway");
const locSwayAmt = gl.getUniformLocation(hairProgram, "uSwayAmt");

// Once per animation frame, NOT once per render pass.
// dt is in seconds. headModel is uM, not VP * M.
const displacement = sway.update(headModel, dt);

gl.useProgram(hairProgram);
gl.uniform3fv(locSway, displacement);
gl.uniform1f(locSwayAmt, hairSwayAmount(hairStyle));

// Draw both hair passes using the same displacement.
// uLash already disables motion in the vertex shader.
```

## Implementation notes

- **Triangle budget:** Clumping adds zero triangles. Under-hair adds at most 24%, excluding lashes. The actual increase for long styles should be substantially smaller.
- **Mobile GPU:** One atlas lookup per fragment, no additional textures, no extra vertex attributes, no noise function evaluations, and no specular `pow()` calls. Both shifted tangents are calculated outside the light loop.
- **Coverage:** Keep the existing MSAA alpha-to-coverage depth pass and straight-alpha over pass. The replacement fixes the reversed `smoothstep` edges, which are technically undefined in GLSL ES.
- **Highlight model:** This is a two-lobe longitudinal approximation, not a full Marschner scattering evaluation. The starting values to tune are `shiftR`, `shiftTRT`, `0.105` and `0.22`. It assumes `aT` points from root to tip.
- **Motion:** Pinned cards, under-hair and lashes receive zero displacement. The spring is deliberately small because GPU-displaced tips do not participate in CPU shoulder/neck collisions. The shader retains the rest tangent for lighting; at these displacements the approximation avoids needing a per-card length attribute.
- **Coordinate space:** As in your current shader, `uCam`, `L0…L2` and `aT` must agree in head-local space. The spring assumes a non-sheared head model matrix and ignores its translation.

I would start by tuning **clump radius and convergence before increasing density**. Those two controls will have the largest effect on whether the result reads as coherent locks of hair rather than independently scattered ribbons.
## Call 2 prompt
~~~
Review this hair realism pass for a raw WebGL2 avatar (mobile/iPhone target). Below are (1) the diff of the card generator, and (2) the new hair shaders. Judge visual quality and correctness and performance. Reply briefly: at most 8 concrete, prioritized issues or improvements, each with the exact code change suggested. Look for: GLSL ES 3.00 bugs, depth/alpha ordering issues, misplaced under-layer, flow direction bugs, sway artifacts, highlight energy.

=== generator diff ===
@@ -179,3 +179,3 @@
 type CardFn = (pts: V3[], side: V3[], widths: number[], rnd: number, layer: number) => void;
-function longHair(card: CardFn, R: () => number, ey: number): void {
+function longHair(card: CardFn, R: () => number, ey: number, clumps: Clumps, under: Under): void {
   const st = hairStyle;
@@ -214,2 +214,3 @@
       const hl = hairline(p0, ey); if (hl < 0) continue; if (Math.abs(p0[0]) > 0.055 && p0[1] < ey + 0.012 && p0[2] < 0.03) continue;
+      const guide = clumps.get(p0, nn); under.addRoot(p0, nn, guide.dir);
       for (let li = 0; li < layers.length; li++) {
@@ -218,4 +219,6 @@
         if (toTie) {
-          const S = 8; for (let k = 0; k < S; k++) { const t = k / (S - 1); const e = t * t * (3 - 2 * t); pts.push(pushOut(add(scl(p0, 1 - e), scl(add(tie, [(R() - 0.5) * 0.004, (R() - 0.5) * 0.004, 0]), e)), lift * (1 - 0.6 * t) + 0.0006)); }
-          strand(pts, 0.011, R(), li / Math.max(1, layers.length - 1)); continue;
+          const S = 8; const field = clumps.direction(guide, p0, nn); const target = add(tie, [(R() - 0.5) * 0.004, (R() - 0.5) * 0.004, 0]);
+          for (let k = 0; k < S; k++) { const t = k / (S - 1); const e = t * t * (3 - 2 * t); const q = add(add(scl(p0, 1 - e), scl(target, e)), scl(field, 0.012 * 4 * t * (1 - t) * (1 - t))); pts.push(pushOut(add(q, scl(nn, 0.0008 * (1 - t))), lift * (1 - 0.6 * t) + 0.0006)); }   // flow-biased arc to the tie, lifted off the scalp over the under-layer
+          clumps.converge(guide, li, pts, (q, t) => pushOut(q, lift * (1 - 0.6 * t) + 0.0006));
+          strand(pts, 0.011, R(), 2 + li / Math.max(1, layers.length - 1)); continue;   // layer >= 2: pinned, no sway
         }
@@ -223,4 +226,5 @@
         const front = sstep(-0.02, 0.05, p0[2]);
-        let d = tang(norm([sx * (0.3 + 0.55 * front), -1 + 0.5 * front, -0.25 - 0.3 * front]), nn);
-        const endY = st === "bob" ? ey - 0.115 - R() * 0.012 : ey - 0.30 - R() * 0.05;
+        const drape = tang(norm([sx * (0.3 + 0.55 * front), -1 + 0.5 * front, -0.25 - 0.3 * front]), nn);   // keeps the face clear
+        const fw = 0.76 - 0.4 * front; let d = tang(add(scl(clumps.direction(guide, p0, nn), fw), scl(drape, 1 - fw)), nn);
+        const lr = guide.len * 0.9 + R() * 0.1; const endY = st === "bob" ? ey - 0.115 - lr * 0.012 : ey - 0.30 - lr * 0.05;
         const total = Math.max(0.03, (p0[1] - endY) * (st === "bob" ? 1.3 : 1.12) + 0.02);
@@ -228,3 +232,3 @@
         let p = keep(add(p0, scl(nn, lift * 0.3)), lift * 0.4);
-        const phase = R() * 6.283;
+        const phase = guide.phase + (R() - 0.5) * 0.32;
         for (let k = 0; k < S; k++) { const t = k / (S - 1);
@@ -237,2 +241,3 @@
         if (st === "waves") for (let k = 1; k < S; k++) { const t = k / (S - 1); const dd = norm(sub(pts[k], pts[k - 1])); const sd = norm(cross(outN(pts[k]), dd)); pts[k] = add(pts[k], scl(sd, 0.0075 * Math.sin(k * 1.35 + phase) * sstep(0.12, 0.4, t))); }
+        clumps.converge(guide, li, pts, (q, t) => keep(q, lift * (0.7 + 0.3 * t)));
         strand(pts, st === "bob" ? 0.012 : 0.0135, R(), li / (layers.length - 1));
@@ -241,5 +246,8 @@
     const ax = norm([0, -0.35, -1]); const ux = [1, 0, 0], vx = norm(cross(ax, ux));
+    const tail = makeClumps("short", rng(9341));
     for (let c = 0; c < 340; c++) { const a = R() * 6.283, r = Math.sqrt(R()) * 0.011; const o = add(scl(ux, Math.cos(a) * r), scl(vx, Math.sin(a) * r));
-      const S = 13, Lt = 0.24 + R() * 0.06; let p = add(tie, o); let d = norm(add(ax, scl(o, 25))); const pts: V3[] = [];
+      const tg = tail.get(add(tie, o), ax); const go = sub(tg.p, tie);
+      const S = 13, Lt = 0.24 + (tg.len * 0.9 + R() * 0.1) * 0.06; let p = add(tie, o); let d = norm(add(ax, scl(add(scl(go, 0.8), scl(o, 0.2)), 25))); const pts: V3[] = [];
       for (let k = 0; k < S; k++) { const t = k / (S - 1); pts.push(p); d = norm(add(d, [o[0] * 6 * (1 - t), -0.5 - 0.7 * t, 0])); const np = keep(add(p, scl(d, Lt / (S - 1))), 0.002 + r * 0.3); d = norm(sub(np, p)); p = np; }
+      tail.converge(tg, 0, pts, (q) => keep(q, 0.002 + r * 0.3));
       strand(pts, 0.011, R(), 0.6 + 0.4 * (r / 0.011)); }
@@ -251,3 +259,3 @@
       for (let k = 0; k < S; k++) { const th = th0 + k / (S - 1) * 4.2; pts.push(add(tie, add(scl(u0, Math.cos(th) * r), scl(v0, Math.sin(th) * r)))); }
-      card(pts, pts.map(() => axis), pts.map((_, k) => 0.011 * (1 - 0.3 * k / (S - 1))), R(), 0.4 + 0.6 * (r / rb)); }
+      card(pts, pts.map(() => axis), pts.map((_, k) => 0.011 * (1 - 0.3 * k / (S - 1))), R(), 2.4 + 0.6 * (r / rb)); }   // pinned bun loops
   }
@@ -257,2 +265,83 @@
 function pushOut(p: V3, minLift: number) { const d = [(p[0]-HC[0])/HR[0], (p[1]-HC[1])/HR[1], (p[2]-HC[2])/HR[2]]; const l = Math.hypot(d[0], d[1], d[2]); const want = 1 + minLift / 0.09; if (l < want && p[1] > -0.06) return [HC[0] + d[0]/l*want*HR[0], HC[1] + d[1]/l*want*HR[1], HC[2] + d[2]/l*want*HR[2]]; return p; }
+// ---- 1.25.15 hair realism pass (Wayne pt91u). Ideas from mesh-2-hair (MIT, three.js WebGPU; no code taken) and a gpt-6.3-astra draft
+// (research/astra-hair-notes.md), rewritten here: a scalp flow field, clump guides that strands converge to, a fine dark under-layer, and a
+// head-turn sway spring. All CPU work runs only on rebuild; the sway is one vec3 uniform.
+const LONGS = ["bob", "long", "waves", "ponytail", "bun"];
+function flowDir(p: V3, nn: V3, style: string): V3 {
+  const x = p[0], y = p[1], z = p[2];
+  const tied = style === "ponytail" || style === "bun", long = tied || LONGS.includes(style);
+  const dx = x - 0.009, dz = z + 0.043; const r2 = dx * dx + dz * dz; const ir = 1 / Math.sqrt(r2 + 0.000036);   // crown, slightly off centre
+  const top = sstep(0.25, 0.85, nn[1]), front = sstep(0.005, 0.065, z), whorl = Math.exp(-r2 / 0.0018) * top;
+  const partX = -0.018 + 0.009 * Math.sin(24 * z + 0.4); const partSide = Math.tanh((x - partX) / 0.008); const part = top * sstep(-0.055, 0.015, z);   // a soft side part
+  const d: V3 = [dx * ir * 0.82 - dz * ir * whorl * 1.35, -0.38 - 0.85 * (1 - top), dz * ir * 0.82 + dx * ir * whorl * 1.35];
+  d[0] += part * partSide * 1.15 + front * (long ? 0.2 : 0.48); d[2] += front * (long ? -0.25 : 0.75);   // long hair parts off the face, short fringe sweeps forward
+  if (long) { d[0] += 0.65 * front * partSide; d[2] -= 0.45 * (1 - top); d[1] -= 0.35; }
+  if (tied) { d[2] -= 1.25; d[1] += (style === "bun" ? 0.65 : 0.25) + 1.6 * front; }   // front roots go up and back ("back" alone projects down the forehead)
+  const noise = 0.14 * Math.sin(67 * x + 31 * z + 19 * y) + 0.09 * Math.sin(48 * y - 39 * x + 51 * z + 1.7);   // low-frequency, coherent between neighbours
+  let q = sub(d, scl(nn, dot(d, nn))); if (dot(q, q) < 1e-8) q = cross(nn, Math.abs(nn[0]) < 0.8 ? [1, 0, 0] : [0, 0, 1]);
+  q = norm(q); return norm(add(q, scl(cross(nn, q), noise)));
+}
+type Guide = { p: V3; n: V3; dir: V3; len: number; phase: number; curves: (V3[] | undefined)[] };
+function makeClumps(style: string, R: () => number) {
+  const buzz = style === "buzz", curly = style === "curly", long = LONGS.includes(style);
+  const radius = buzz ? 0.0035 : curly ? 0.006 : long ? 0.010 : 0.0065, inv = 1 / radius; const grid = new Map<number, Guide[]>(); let count = 0;
+  const key = (x: number, y: number, z: number): number => (x + 256) * 262144 + (y + 256) * 512 + z + 256;
+  const get = (p: V3, n: V3): Guide => {
+    const ix = Math.floor(p[0] * inv), iy = Math.floor(p[1] * inv), iz = Math.floor(p[2] * inv); let best: Guide | undefined, bestD = radius * radius;
+    for (let a = ix - 1; a <= ix + 1; a++) for (let b = iy - 1; b <= iy + 1; b++) for (let c = iz - 1; c <= iz + 1; c++) { const bk = grid.get(key(a, b, c)); if (!bk) continue;
+      for (const g of bk) { const q = sub(p, g.p); const dd = dot(q, q); if (dd < bestD && dot(n, g.n) > 0.92) { best = g; bestD = dd; } } }
+    if (best) return best;
+    const g: Guide = { p, n, dir: flowDir(p, n, style), len: R(), phase: R() * Math.PI * 2, curves: [] }; count++;
+    const k = key(ix, iy, iz); const bk = grid.get(k); if (bk) bk.push(g); else grid.set(k, [g]); return g;
+  };
+  const direction = (g: Guide, p: V3, n: V3): V3 => { const d = tang(add(scl(g.dir, 0.82), scl(flowDir(p, n, style), 0.18)), n); return tang(add(d, scl(cross(n, d), (R() - 0.5) * 0.12)), n); };
+  // the first card of a clump (per layer) is its guide; later cards pull toward it toward the tip, so locks read as locks
+  const converge = (g: Guide, li: number, pts: V3[], project?: (q: V3, t: number) => V3): void => {
+    const ref = g.curves[li]; if (!ref) { g.curves[li] = pts.slice(); return; } if (ref.length !== pts.length) return;
+    const e = sub(ref[ref.length - 1], pts[pts.length - 1]); if (dot(e, e) > (long ? 0.0009 : 0.00004)) return;   // guide went another way (round the neck): stay free
+    const s = buzz ? 0.24 : curly ? 0.54 : long ? 0.68 : 0.52;
+    for (let k = 1; k < pts.length; k++) { const t = k / (pts.length - 1); const q = add(pts[k], scl(sub(ref[k], pts[k]), s * sstep(0.08, 1, t))); pts[k] = project ? project(q, t) : q; }
+  };
+  return { get, direction, converge, count: () => count };
+}
+type Clumps = ReturnType<typeof makeClumps>;
+// fine, thin, darker short cards close to the scalp that fill the gaps between locks (layer -1 marks them for the shader); capped at +24% triangles
+function makeUnder(style: string, R: () => number) {
+  const roots: { p: V3; n: V3; d: V3 }[] = []; const buzz = style === "buzz", long = LONGS.includes(style), tied = style === "ponytail" || style === "bun"; let tris = 0;
+  const addRoot = (p: V3, n: V3, d: V3): void => { roots.push({ p, n, d }); };
+  const emit = (card: CardFn, baseTris: number): void => {
+    if (!roots.length || style === "bald") return;
+    const count = Math.min(Math.floor(baseTris * 0.24 / 4), Math.floor(roots.length * (long ? 2.0 : buzz ? 0.45 : 0.85)));
+    for (let i = roots.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); const tmp = roots[i]; roots[i] = roots[j]; roots[j] = tmp; }
+    for (let i = 0; i < count; i++) { const { p, n, d } = roots[i % roots.length];
+      const dir = tang(add(d, scl(cross(n, d), (R() - 0.5) * 0.34)), n); const side = norm(cross(n, dir));
+      const L = buzz ? 0.0024 + R() * 0.0012 : tied ? 0.009 + R() * 0.005 : long ? 0.02 + R() * 0.01 : 0.007 + R() * 0.004; const w = buzz ? 0.002 : tied ? 0.0045 : long ? 0.0075 : 0.0031;
+      const root = add(p, scl(side, (R() - 0.5) * w * 1.3)); const pts: V3[] = [], sides: V3[] = [], wid: number[] = [];
+      for (let k = 0; k < 3; k++) { const t = k * 0.5, dist = L * t; const lift = (buzz ? 0.00006 : 0.0001) + (buzz ? 0.0001 : 0.00014) * t;   // below every main card's lift, above the skin
+        const q = add(add(root, scl(dir, dist)), scl(n, lift - dist * dist / (2 * 0.092))); pts.push(q); /* on the real scalp, under the proxy-pushed cards: seen only through the gaps */ sides.push(side); wid.push(w * (1 - 0.48 * t)); }
+      card(pts, sides, wid, R(), -1); tris += 4; }
+  };
+  return { addRoot, emit, tris: () => tris };
+}
+type Under = ReturnType<typeof makeUnder>;
+// head-turn sway: relative rotation between frames -> filtered angular velocity -> inertial lag of a point behind the head -> ~3 Hz spring
+const SWAY_AMT: Record<string, number> = { bald: 0, buzz: 0.012, short: 0.065, curly: 0.085, bob: 0.48, long: 0.85, waves: 0.95, ponytail: 1.0, bun: 0 };
+const sway = { prev: null as V3[] | null, t: -1, pos: [0, 0, 0], vel: [0, 0, 0], om: [0, 0, 0] };
+function swayUpdate(M: ArrayLike<number>, time: number): number[] {
+  const s = sway; if (time === s.t) return s.pos;   // drawn twice in one frame (picture in picture): same value
+  const dt = time - s.t; s.t = time;
+  const X = norm([M[0], M[1], M[2]]), Y = norm([M[4], M[5], M[6]]), Z = norm([M[8], M[9], M[10]]); const old = s.prev; s.prev = [X, Y, Z];
+  const zero = (): number[] => { s.pos = [0, 0, 0]; s.vel = [0, 0, 0]; s.om = [0, 0, 0]; return s.pos; };
+  if (!old || !(dt > 0) || dt > 0.1) return zero();
+  const [PX, PY, PZ] = old; const sx = 0.5 * (dot(PZ, Y) - dot(PY, Z)), sy = 0.5 * (dot(PX, Z) - dot(PZ, X)), sz = 0.5 * (dot(PY, X) - dot(PX, Y));
+  const sinA = Math.hypot(sx, sy, sz), cosA = Math.max(-1, Math.min(1, 0.5 * (dot(PX, X) + dot(PY, Y) + dot(PZ, Z) - 1))); const ang = Math.atan2(sinA, cosA);
+  if (ang > 0.65) return zero();   // a jump (reset, new pose) is not motion
+  const k0 = sinA > 1e-6 ? ang / (sinA * dt) : 1 / dt, f = 1 - Math.exp(-25 * dt), cl = (w: number): number => Math.max(-7, Math.min(7, w));
+  s.om = [s.om[0] + (cl(sx * k0) - s.om[0]) * f, s.om[1] + (cl(sy * k0) - s.om[1]) * f, s.om[2] + (cl(sz * k0) - s.om[2]) * f];
+  const rt = 0.032; let tg = [rt * (0.105 * s.om[1] - 0.075 * s.om[2]), rt * (-0.105 * s.om[0]), rt * (0.075 * s.om[0])];
+  const mag = Math.hypot(tg[0], tg[1], tg[2]); if (mag > 0.014) tg = tg.map((v) => v * 0.014 / mag);
+  const w0 = 19, kk = w0 * w0, c = 2 * 0.78 * w0, steps = Math.max(1, Math.ceil(dt * 120)), h = dt / steps;
+  for (let j = 0; j < steps; j++) for (let i = 0; i < 3; i++) { s.vel[i] += (kk * (tg[i] - s.pos[i]) - c * s.vel[i]) * h; s.pos[i] += s.vel[i] * h; }
+  return s.pos;
+}
 function buildCards() {
@@ -265,3 +354,4 @@
   const LONG = ["bob", "long", "waves", "ponytail", "bun"].includes(hairStyle);
-  if (LONG) longHair(card, R, ey);
+  const clumps = makeClumps(hairStyle, rng(8173)), under = makeUnder(hairStyle, rng(5197));
+  if (LONG) longHair(card, R, ey, clumps, under);
   if (hairStyle !== "bald" && !LONG) {
@@ -280,10 +370,10 @@
         const edge = sstep(0, 0.012, hl);
+        const guide = clumps.get(p0, nn); under.addRoot(p0, nn, guide.dir);
         for (let li = 0; li < layers.length; li++) {
           if (li === layers.length - 1 && R() < 0.45) continue;
-          let dir = tang(norm(sub(p0, crown)), nn);
+          let dir = clumps.direction(guide, p0, nn);   // 1.25.15: the shared scalp flow (crown whorl, side part, fringe) replaces the radial crown + jitter
           const front = sstep(0.02, 0.07, p0[2]) * sstep(ey + 0.03, ey + 0.09, p0[1]);
-          dir = tang(add(add(dir, scl([0, -1, 0], medium ? 0.9 : 0.45)), scl([0.0, -0.4, 1], front * (medium ? 0.4 : 0.9))), nn);
-          const clumpJ = medium ? (R() - 0.5) * 0.5 : (Math.sin(p0[0] * 240 + p0[2] * 170) + Math.sin(p0[1] * 290 - p0[0] * 130 + 1.7)) * (curly ? 0.7 : 0.32) + (R() - 0.5) * (curly ? 0.6 : 0.14);
-          dir = tang(add(dir, scl(cross(nn, dir), clumpJ)), nn);
-          const L = (medium ? (0.045 + R() * 0.035) * (1 - 0.55 * front) : (buzz ? 0.0032 + R() * 0.0022 : curly ? 0.013 + R() * 0.008 : 0.010 + R() * 0.009)) * (0.55 + 0.45 * edge) * (li === 0 ? 0.8 : 1);
+          if (medium) dir = tang(add(add(dir, scl([0, -1, 0], 0.9)), scl([0.0, -0.4, 1], front * 0.4)), nn);
+          const lr = guide.len * 0.88 + R() * 0.12;
+          const L = (medium ? (0.045 + lr * 0.035) * (1 - 0.55 * front) : (buzz ? 0.0032 + lr * 0.0022 : curly ? 0.013 + lr * 0.008 : 0.010 + lr * 0.009)) * (0.55 + 0.45 * edge) * (li === 0 ? 0.8 : 1);
           const S = medium ? 7 : 4; const pts: V3[] = [], side: V3[] = [], wid: number[] = [];
@@ -294,4 +384,6 @@
             const g = medium ? [0, -1, 0] : [0, 0, 0]; d = norm(add(d, scl(g, 0.45 * t)));
-            if (curly) d = tang(add(d, scl(cross(nn, d), k % 2 ? 0.95 : -0.95)), nn);
+            if (curly) d = tang(add(d, scl(cross(nn, d), 0.88 * Math.sin(guide.phase + k * 2.35) + (k % 2 ? 0.45 : -0.45))), nn);
             p = add(p, scl(d, L / (S - 1))); if (!medium) { p = sub(p, scl(nn, (L / (S - 1)) ** 2 * (k + 1) / R0)); d = tang(d, nn); } }
+          clumps.converge(guide, li, pts, medium ? (q, t) => pushOut(q, lift * (0.6 + 0.4 * t)) : undefined);
+          for (let k = 0; k < S; k++) { const T = norm(sub(pts[Math.min(S - 1, k + 1)], pts[Math.max(0, k - 1)])); let w = norm(cross(nn, T)); if (k && dot(w, side[k - 1]) < 0) w = scl(w, -1); side[k] = w; }
           card(pts, side, wid, R(), li / (layers.length - 1));
@@ -299,2 +391,3 @@
   }
+  const baseTris = I.length / 3; under.emit(card, baseTris);
   hairCount = I.length; lashStart = I.length;
@@ -318,3 +411,3 @@
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, hib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(I), gl.DYNAMIC_DRAW);
-  (window as any).__cards = { style: hairStyle, hairTris: hairCount / 3, lashTris: lashCount / 3, verts: V.length / 19 };
+  (window as any).__cards = { style: hairStyle, hairTris: hairCount / 3, underTris: under.tris(), clumps: clumps.count(), lashTris: lashCount / 3, verts: V.length / 19 };
 }
@@ -405,3 +498,3 @@
     for (const [e, s] of [[eyes.L, 1], [eyes.R, -1]] as [number[], number][]) { gl.uniform3f(pEye.u("uC"), e[0], e[1], e[2] - e[3] * 0.04); gl.uniform1f(pEye.u("uR"), e[3] * 0.985); gl.uniform1f(pEye.u("uSide"), s); gl.drawElements(gl.TRIANGLES, eyeIdx.length, gl.UNSIGNED_SHORT, 0); }
-    gl.useProgram(pHair.p); common(pHair); gl.uniform2f(pHair.u("uBlink2"), expr[1], expr[2]); gl.uniform1f(pHair.u("uSq"), ex2[0]); gl.uniform1f(pHair.u("uLong"), ["bob", "long", "waves", "ponytail", "bun"].includes(hairStyle) ? 1 : 0); gl.uniform2f(pHair.u("uSurp2"), ex2[1], ex2[2]);
+    gl.useProgram(pHair.p); common(pHair); gl.uniform2f(pHair.u("uBlink2"), expr[1], expr[2]); gl.uniform1f(pHair.u("uSq"), ex2[0]); gl.uniform1f(pHair.u("uLong"), ["bob", "long", "waves", "ponytail", "bun"].includes(hairStyle) ? 1 : 0); const sw = swayUpdate(Mh, F.time), swa = SWAY_AMT[hairStyle] ?? 0.1; gl.uniform3f(pHair.u("uSway"), sw[0], sw[1], sw[2]); gl.uniform1f(pHair.u("uSwayAmt"), swa); (window as any).__hairSway = { x: sw[0], y: sw[1], z: sw[2], amt: swa }; gl.uniform2f(pHair.u("uSurp2"), ex2[1], ex2[2]);
     const hi = HIGHLIGHT[p.highlight]; const hil = hi ? hexLin(hi) : [0, 0, 0]; gl.uniform4f(pHair.u("uHi"), hil[0], hil[1], hil[2], hi ? 1 : 0);

=== new hair shaders ===
export const HAIR_VS = /* glsl */ `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aT; layout(location=2) in vec2 aUV; layout(location=3) in vec2 aM;
layout(location=4) in vec3 aB; layout(location=5) in vec3 aQ; layout(location=6) in vec3 aW; uniform mat4 uVP; uniform mat4 uM; uniform vec2 uBlink2; uniform float uSq; uniform vec2 uSurp2; uniform float uLash;
uniform vec3 uSway; uniform float uSwayAmt;   // 1.25.15: head-local lag from the CPU spring, and how much this style moves
out vec3 vP; out vec3 vT; out vec2 vUV; out vec2 vM; out float vFade;
void main(){float bl=aP.x>0.0?uBlink2.x:uBlink2.y; vec3 p=aP+aB*bl+aQ*uSq+aW*(aP.x>0.0?uSurp2.x:uSurp2.y);
  float upL=step(0.95,aM.y)*uLash; p+=vec3(0.0,-0.0062,0.0018)*aUV.y*bl*upL;   // 1.25.10: upper lashes fold down onto the closed lid
  vFade=1.0-smoothstep(0.55,0.95,bl)*upL*0.85;   // and fade as the lid shuts, so a closed eye reads as one clean lash line
  // sway: roots fixed, tips follow (t^2), none for lashes, the under-layer or pinned tie/bun cards (layer -1 and >= 2)
  float freeHair=(1.0-uLash)*step(-0.5,aM.y)*(1.0-step(1.5,aM.y));
  p+=uSway*(uSwayAmt*freeHair*aUV.y*aUV.y*(0.9+0.2*aM.x));
  vP=p;vT=aT;vUV=aUV;vM=aM;gl_Position=uVP*uM*vec4(p,1.0);}`;

export const HAIR_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vP; in vec3 vT; in vec2 vUV; in vec2 vM; in float vFade;
uniform vec3 uCam; uniform vec3 uHair; uniform sampler2D uStr; uniform float uLash; uniform float uSolid; uniform vec4 uHi; uniform float uLong; out vec4 o;
${NOISE}
// 1.25.15 two-lobe strand highlight: sin^128 (R, tight, white) and sin^32 (TRT, broad, pigment tinted) by squaring, no pow()
vec2 lobes(float r,float trt){vec2 b=max(vec2(0.0),1.0-vec2(r*r,trt*trt)); b*=b; b*=b; b*=b; b*=b; b.x*=b.x; b.x*=b.x; return b;}
void main(){
  float t=vUV.y, x=vUV.x;
  float under=1.0-step(-0.5,vM.y), pinned=step(1.5,vM.y), layer=clamp(vM.y-2.0*pinned,0.0,1.0);
  float lc=uLong*(1.0-uLash)*(1.0-under);
  // 1.25.10 long cards: mirror-repeat the dense middle of the strand atlas along the card so long hair stays full to the tips
  float tv=mix(t,0.2+0.3*abs(fract(t*1.8)*2.0-1.0),lc);
  vec4 s=texture(uStr,vec2(x*0.5+vM.x*0.5,tv));
  float edge=smoothstep(0.0,0.3,x)*(1.0-smoothstep(0.7,1.0,x));   // ordered edges (reversed smoothstep is undefined in GLSL ES)
  float a=s.r*smoothstep(0.0,mix(0.06,0.025,under),t)*edge*(1.0-smoothstep(mix(0.75,0.93,lc),1.0,t));
  a=min(1.0,a*mix(1.0,1.5,lc)*mix(1.0,1.18,under));
  float la=min(1.0,s.r*1.4*(1.0-smoothstep(0.5,1.0,t))*smoothstep(0.0,0.2,x)*(1.0-smoothstep(0.8,1.0,x)));
  a=mix(a,la,uLash)*vFade;
  if(a<0.12) discard;
  if(uSolid>0.5){ o=vec4(0.0,0.0,0.0,smoothstep(0.12,0.45,a)); return; }   // 1.25.10: soft alpha (blended "over") so strand edges never add light over the page
  vec3 V=normalize(uCam-vP); vec3 T=normalize(vT);
  vec3 head=vP-vec3(0.0,0.035,-0.008); vec3 N=head-T*dot(head,T);
  N=dot(N,N)<1e-8?cross(T,abs(T.y)<0.9?vec3(0.0,1.0,0.0):vec3(1.0,0.0,0.0)):N; N=normalize(N);
  float fiber=clamp(s.g,0.0,1.0), cn=fract(vM.x*17.37+0.13);
  float breakup=mix(0.62,1.24,fiber)*mix(0.88,1.12,cn);
  float shade=mix(0.82,1.0,fiber)*mix(0.94,1.04,vM.x);
  float root=mix(0.62,1.0,smoothstep(0.0,mix(0.45,0.12,lc),t))*mix(0.78,1.0,layer);
  vec3 base=mix(uHair,uHi.rgb,uHi.w*step(0.6,fract(vM.x*7.31))*0.8*(1.0-uLash)*(1.0-under));
  vec3 alb=base*shade*root*mix(1.0,0.72,under);   // the under-layer is darker: depth between the locks
  float j=(fiber-0.5)*0.045+(cn-0.5)*0.018;
  vec3 TR=normalize(T+N*(0.085+j)), TT=normalize(T+N*(-0.155+j*1.4));   // opposite shifts split the two peaks along the strand
  vec3 tint=mix(vec3(0.045),sqrt(max(base,vec3(0.0))),0.92);
  float sm=smoothstep(0.22,0.78,a)*mix(0.55,1.0,layer)*mix(1.0,0.12,under)*mix(1.0,0.05,uLash)*mix(1.0,0.72,lc)*root;
  vec3 col=vec3(0.0); vec3 Ls[3]=vec3[3](L0,L1,L2); vec3 Cs[3]=vec3[3](C0,C1,C2);
  for(int i=0;i<3;i++){ vec3 L=Ls[i]; vec3 H=normalize(L+V); float vis=clamp(dot(N,L)*0.5+0.5,0.0,1.0);
    vec2 lb=lobes(dot(TR,H),dot(TT,H));
    vec3 sp=vec3(0.09*lb.x*mix(0.82,1.12,fiber))+tint*(0.16*lb.y*breakup);
    col+=Cs[i]*(alb*vis*0.26+sp*vis*sm);
  }
  col+=alb*hemi(N)*0.32;
  col=aces(col);
  o=vec4(fxA(pow(max(col,vec3(0.0)),vec3(1.0/2.2))),a);
}`;


~~~

## Call 2 reply
The clumping, shared flow field and split highlights are good upgrades. The biggest risks are **depth ordering, under-layer placement and mobile fragment cost**. I’d prioritize these eight changes:

1. **P0 — Prevent translucent cards from occluding subsequent cards.** The draw state isn’t shown, but depth-writing fragments with `a=0.12` can create obvious holes. For an MSAA framebuffer, use alpha-to-coverage for hair instead of ordinary blending:
   ```ts
   gl.enable(gl.DEPTH_TEST);
   gl.depthMask(true);
   gl.disable(gl.BLEND);
   gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
   // draw hair
   gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
   ```
   Restore the previous state before drawing lashes. Verify `gl.getParameter(gl.SAMPLES) > 1`; otherwise use a cutout depth prepass plus blended color pass.

2. **P0 — Under-layer curvature is inaccurate.** The fixed `0.092` radius ignores scalp shape, and the lateral root jitter isn't curvature-corrected. This can bury or expose cards. Replace the `const q = ...` calculation with local ellipsoid curvature:
   ```ts
   const v = sub(add(root, scl(dir, dist)), p);
   const invR2 = HR.map(r => 1 / (r * r));
   const curvature = v.reduce((s, x, j) =>
     s + x * x * invR2[j], 0);
   const grad = Math.hypot(...p.map((x, j) =>
     (x - HC[j]) * invR2[j]));
   const q = add(add(p, v),
     scl(n, lift - curvature / (2 * Math.max(grad, 1e-6))));
   ```
   Prefer actual scalp-mesh projection if available; this remains a proxy approximation.

3. **P1 — Tied hair can initially flow away from the tie.** The generic backward/downward field is especially problematic on the rear scalp. In `toTie`, replace the `field` declaration:
   ```ts
   const toward = sub(tie, p0);
   const projected = sub(toward, scl(nn, dot(toward, nn)));
   const flow = clumps.direction(guide, p0, nn);
   const field = dot(projected, projected) > 1e-8
     ? tang(add(scl(norm(projected), 0.75), scl(flow, 0.25)), nn)
     : flow;
   ```

4. **P1 — Clumps can cross the part and reverse local flow.** The guide contributes 82% even when the local field points oppositely. In `get()`, compute:
   ```ts
   const localDir = flowDir(p, n, style);
   ```
   Then change the guide acceptance test to:
   ```ts
   if (dd < bestD && dot(n, g.n) > 0.92 &&
       dot(localDir, g.dir) > 0.35)
   ```
   Reuse `dir: localDir` when creating a new guide.

5. **P1 — Sway separates otherwise coherent locks.** Independent per-card amplitude produces up to 2.8 mm of differential displacement at maximum sway. Replace the VS displacement with:
   ```glsl
   float sw = aUV.y * aUV.y;
   p += uSway * (uSwayAmt * freeHair * sw);
   ```
   If variation is desired, supply a shared clump random value rather than `aM.x`.

6. **P1 — Reduce highlight energy, especially on dark hair.** Three lights, wrapped visibility and additive lobes can create a silvery plastic sheen. Start with:
   ```glsl
   vec3 sp = vec3(0.060 * lb.x * mix(0.82,1.12,fiber))
           + tint * (0.105 * lb.y * breakup);
   float specVis = smoothstep(-0.15,0.65,dot(N,L));
   col += Cs[i] * (alb * vis * 0.26 + sp * specVis * sm);
   ```
   Tune against actual light intensities. The existing lobe squaring correctly produces sin¹²⁸ and sin³².

7. **P1 — Skip expensive specular work on under-cards and lashes.** Their highlights are already heavily suppressed. Insert immediately after computing `alb`, before `j`:
   ```glsl
   if (under > 0.5 || uLash > 0.5) {
     vec3 diff = C0 * clamp(dot(N,L0)*0.5+0.5,0.0,1.0)
               + C1 * clamp(dot(N,L1)*0.5+0.5,0.0,1.0)
               + C2 * clamp(dot(N,L2)*0.5+0.5,0.0,1.0);
     vec3 c = aces(alb * (diff*0.26 + hemi(N)*0.32));
     o = vec4(fxA(pow(max(c,vec3(0.0)),vec3(1.0/2.2))),a);
     return;
   }
   ```
   Particularly worthwhile on iPhone if the under-layer increases overdraw substantially.

8. **P2 — Make card metadata explicitly non-interpolated.** Tiny interpolation differences can cause discontinuities in `fract()`-based randomization and highlight selection. Change both declarations:
   ```glsl
   // VS
   flat out vec2 vM;
   // FS
   flat in vec2 vM;
   ```
   This assumes each triangle has constant card metadata, as intended.

**GLSL ES 3.00 verdict:** No definite compilation error in the shown shader code, assuming `${NOISE}` supplies the referenced functions and lighting constants. The more significant mobile risk is fragment overdraw, not the CPU spring or the lobe arithmetic.