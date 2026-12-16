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