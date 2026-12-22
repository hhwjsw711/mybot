// The two lid edges and the lashes that grow from them. Positions are in meters, in the head space of the People mesh.
import type { PersonParams } from "./person-params";

type V3 = number[];
type Field = ArrayLike<number>;

// Front edge of each lid on the left eye, from the nose outwards. The
// right eye uses the mirrored vertices.
export const UPPER_RIM = [2726, 2765, 2723, 2720, 2717, 2664, 2663, 2669, 2672, 2675, 2678, 2681, 2684];
export const LOWER_RIM = [2729, 2735, 2716, 2713, 2710, 2707, 2704, 2699, 2696, 2693, 2690, 2687];

export function mirrorRim(rim: number[], pos: Field, count: number): number[] {
  return rim.map((v) => {
    let best = v, near = Infinity;
    for (let i = 0; i < count; i++) {
      const d = Math.hypot(pos[i*3] + pos[v*3], pos[i*3+1] - pos[v*3+1], pos[i*3+2] - pos[v*3+2]);
      if (d < near) { near = d; best = i; }
    }
    return best;
  });
}

const at = (f: Field, i: number): V3 => [f[i*3], f[i*3+1], f[i*3+2]];
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0]*k, a[1] + b[1]*k, a[2] + b[2]*k];
const unit = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0]/l, a[1]/l, a[2]/l]; };
const ease = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2*t); };

/** Smooth curve through a field sampled at the rim vertices. s runs from 0 at the nose to 1 at the temple. */
function along(field: Field, rim: number[], s: number): V3 {
  const x = Math.min(rim.length - 1.0001, Math.max(0, s * (rim.length - 1))), i = Math.floor(x), t = x - i;
  const p = [i - 1, i, i + 1, i + 2].map((k) => at(field, rim[Math.min(rim.length - 1, Math.max(0, k))]));
  return [0, 1, 2].map((k) => .5 * (2*p[1][k] + (p[2][k] - p[0][k])*t + (2*p[0][k] - 5*p[1][k] + 4*p[2][k] - p[3][k])*t*t
    + (3*p[1][k] - p[0][k] - 3*p[2][k] + p[3][k])*t*t*t));
}

function heightAt(field: Field, rim: number[], ax: number): number {
  let i = 0;
  while (i < rim.length - 2 && Math.abs(field[rim[i+1]*3]) < ax) i++;
  const a = rim[i], b = rim[i+1], xa = Math.abs(field[a*3]), xb = Math.abs(field[b*3]);
  const t = Math.min(1, Math.max(0, (ax - xa) / (xb - xa || 1)));
  return field[a*3+1] * (1 - t) + field[b*3+1] * t;
}

/**
 * The scanned blink travels a fixed distance, so a small eye overshoots onto the cheek and a large one stays open.
 * Scale the travel along the lid until weight 1 rests the upper edge on the lower one.
 */
export function fitBlink(pos: Field, source: Field, out: Float32Array, upper: number[], lower: number[]): void {
  const xs: number[] = [], ks: number[] = [];
  for (const v of upper) {
    const x = Math.abs(pos[v*3]), travel = -source[v*3+1];
    if (travel < .0012) continue;
    // A quarter of a millimeter of overlap hides the seam.
    const gap = pos[v*3+1] - heightAt(pos, lower, x) + .00025;
    xs.push(x); ks.push(Math.min(1.9, Math.max(.25, gap / travel)));
  }
  for (let i = 0; i < source.length; i += 3) {
    if (!source[i] && !source[i+1] && !source[i+2]) { out[i] = out[i+1] = out[i+2] = 0; continue; }
    const x = Math.abs(pos[i]);
    let j = 0;
    while (j < xs.length - 2 && xs[j+1] < x) j++;
    const t = Math.min(1, Math.max(0, (x - xs[j]) / (xs[j+1] - xs[j] || 1)));
    const k = ks[j] * (1 - t) + ks[j+1] * t;
    for (let c = 0; c < 3; c++) out[i+c] = source[i+c] * k;
  }
}

const TERMS = 5;
export interface RimFit { center: number; half: number; solve: number[][] }
/** Least squares for a quartic in x. The lids only travel up and down, so one solve serves every pose. */
export function fitRim(pos: Field, rim: number[], center: number, half: number): RimFit {
  const rows = rim.map((v) => { const t = (Math.abs(pos[v*3]) - center) / half; return Array.from({ length: TERMS }, (_, k) => t ** k); });
  const m = Array.from({ length: TERMS }, (_, r) => [
    ...Array.from({ length: TERMS }, (_, c) => rows.reduce((s, q) => s + q[r]*q[c], r === c ? 1e-6 : 0)),
    ...rows.map((q) => q[r]),
  ]);
  for (let c = 0; c < TERMS; c++) {
    let p = c;
    for (let r = c + 1; r < TERMS; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    [m[c], m[p]] = [m[p], m[c]];
    const d = m[c][c];
    m[c] = m[c].map((v) => v / d);
    for (let r = 0; r < TERMS; r++) if (r !== c) { const f = m[r][c]; m[r] = m[r].map((v, i) => v - f*m[c][i]); }
  }
  return { center, half, solve: m.map((r) => r.slice(TERMS)) };
}
export function rimCurve(fit: RimFit, heights: number[]): number[] {
  return fit.solve.map((row) => row.reduce((s, v, i) => s + v*heights[i], 0));
}

function random(seed: number) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export const LASH_FLOATS = 22;
export interface LashInput {
  pos: Field; blink: Field; squint: Field; wide: Field;
  eyes: { center: V3; upper: number[]; lower: number[] }[];
}

/**
 * One ribbon per lash. The shader turns it to the camera and rolls it with the lid, so each vertex carries the
 * centerline, the lash radius and its offset from the root. Layout matches the hair cards.
 */
export function growLashes(input: LashInput, p: PersonParams): { vertices: Float32Array; indices: Uint32Array } {
  const V: number[] = [], I: number[] = [];
  const length = .55 + .9 * p.lashLength/100, volume = p.lashVolume/100, curl = p.lashCurl/100, mascara = p.mascara/100;
  const SEG = 7;
  input.eyes.forEach(({ center, upper, lower }, eye) => {
    for (const up of [true, false]) {
      const R = random(up ? 911 + eye : 377 + eye);
      const rim = up ? upper : lower;
      const count = Math.round(up ? 96 + 108*volume : 42 + 52*volume);
      // Neighbouring tips lean together. Mascara gathers them further.
      let clump = 0, left = 0, clumpAt = 0;
      for (let i = 0; i < count; i++) {
        if (!left) { left = 2 + Math.floor(R()*3); clump = left; clumpAt = (i + (clump - 1)*.5) / (count - 1); }
        left--;
        const even = i / (count - 1);
        const seed = R(), u = even + (R() - .5)*.9/count;
        // No lashes grow beside the tear duct.
        const s = up ? .15 + .83*u : .22 + .72*u;
        const root = along(input.pos, rim, s), side = Math.sign(root[0]) || 1;
        const out = unit(add(root, center, -1));
        const forward = unit([out[0]*.55, 0, Math.max(.35, out[2])]);
        // The front row sits on the edge, the second a hair above it.
        const row = up ? (i % 3)*.00030 + R()*.00016 : -R()*.00035;
        const base = add(add(root, [0, row, 0]), forward, -.00012);
        const profile = up ? .56 + .44*ease(0, .42, s) - .16*ease(.86, 1, s) : .62 + .38*ease(.2, .75, s) - .15*ease(.85, 1, s);
        const reach = (up ? .0082 : .0043) * length * profile * (.62 + .52*seed) * (i % 7 === 3 ? .66 : 1);
        const fan = (up ? -.36 + 1.12*s : -.34 + .98*s) + (R() - .5)*.26;
        const gather = (clumpAt - even) * (up ? .030 : .026) * (.55 + .85*mascara);
        // Angles above the horizon. Upper lashes leave the lid slightly
        // downwards and sweep up. Lower ones fall and flick out at the tip.
        const wander = (R() - .5)*.34;
        const from = up ? -.10 + .22*curl + .45*wander : -1.12 + wander;
        const to = up ? .42 + 1.12*curl + wander : -.38 + .3*curl + wander;
        const radius = (up ? .000064 : .000041) * (.8 + .4*R()) * (.86 + .28*volume) * (1 + .62*mascara);
        const b = along(input.blink, rim, s), q = along(input.squint, rim, s), w = along(input.wide, rim, s);
        const pts: V3[] = [base];
        for (let k = 1; k <= SEG; k++) {
          const t = (k - .5) / SEG, phi = from + (to - from) * (up ? Math.sin(t * Math.PI/2) : t*t);
          const flat = Math.cos(phi);
          const dir = unit([forward[0]*flat + side*fan*(.35 + .65*t), Math.sin(phi), forward[2]*flat]);
          const next = add(pts[k-1], dir, reach / SEG);
          next[0] += side*gather*2*t/SEG;
          pts.push(next);
        }
        const start = V.length / LASH_FLOATS;
        pts.forEach((pt, k) => {
          const t = k / SEG, tan = unit(add(pts[Math.min(SEG, k+1)], pts[Math.max(0, k-1)], -1));
          const taper = radius * (k ? 1 - .82*t*t : .8);
          for (const edge of [-1, 1])
            V.push(...pt, ...tan, edge, t, seed, up ? 1 : .9, ...b, ...q, ...w, taper, pt[1] - base[1], pt[2] - base[2]);
          if (k < SEG) { const a = start + k*2; I.push(a, a+1, a+2, a+1, a+3, a+2); }
        });
      }
    }
  });
  return { vertices: new Float32Array(V), indices: new Uint32Array(I) };
}
