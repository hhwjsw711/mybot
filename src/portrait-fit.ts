// Optional Copy face refinement. Pair camera rings with the corresponding
// head.bin vertices. Subdivision keeps their indices through every face edit.
import type { AlignedPoint } from "./mimic";

type Part = "lips" | "lids" | "brows" | "jaw" | "cheeks";
type Rig = { position: Float32Array; shapes: Float32Array[] };
export type FitStats = { ms: number; error: Record<Part, number> };
const anchors: { point: number; vertex: number; part: Part; weight: number }[] = [];
function ring(part: Part, weight: number, points: number[], vertices: number[]): void {
  points.forEach((point, i) => anchors.push({ point, vertex: vertices[i], part, weight }));
}
ring("lips", 1, [61,185,40,39,37,0,267,269,270,409,291,146,91,181,84,17,314,405,321,375],
  [4323,3054,3087,3091,3098,466,460,452,448,415,1774,3078,3190,3204,3124,496,490,586,570,439]);
ring("lips", 1.3, [78,191,80,81,82,13,312,311,310,415,308,95,88,178,87,14,317,402,318,324],
  [3075,3060,3142,3141,3147,520,522,515,516,421,436,3085,3145,3144,3143,523,517,518,519,446]);
ring("lids", 1, [246,161,160,159,158,157,173,7,163,144,145,153,154,155],
  [2681,2672,3628,2664,2717,2720,5170,4414,4416,3638,4419,2709,2712,5167]);
ring("lids", 1, [466,388,387,386,385,384,398,249,390,373,374,380,381,382],
  [18,9,1057,1,54,57,2647,1870,1872,1067,1875,46,49,2644]);
ring("brows", .7, [70,63,105,66,107,46,53,52,65,55], [2878,2877,2875,2859,2862,2834,2833,2831,3748,2836]);
ring("brows", .7, [300,293,334,296,336,276,283,282,295,285], [225,224,222,205,208,179,178,176,1177,181]);
ring("jaw", .7, [148,176,149,150,136,377,400,378,379,365], [4614,4615,4568,4574,4626,2078,2079,2029,2036,2091]);
ring("cheeks", .45, [205,50,117,187,425,280,346,411], [4552,2847,3489,4725,2012,192,908,2195]);

const clip = (n: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, n));
const size = anchors.length * 2;
const shift = 11, jawShift = 12;
const gains = [1.1, 1.3, 1.3, .9, 1, .8, 1, 1, 1, 1, .69, 1, 1];

export class PortraitFit {
  private frames: Float32Array[] = [];
  private rest: Float32Array | null = null;
  private basis = gains.map(() => new Float32Array(size));
  private residual = new Float32Array(size);
  private previous = new Float32Array(size);
  private last = 0;
  stats: FitStats | null = null;

  reset(): void {
    this.frames = []; this.rest = this.stats = null; this.last = 0;
  }

  calibrate(points: AlignedPoint[] | undefined, finished: boolean): void {
    if (points && anchors.every(a => points[a.point])) {
      const frame = new Float32Array(size);
      anchors.forEach(({ point }, i) => { frame[i*2] = points[point].x; frame[i*2+1] = points[point].y; });
      this.frames.push(frame);
    }
    if (!finished || this.frames.length < 8) return;
    const mid = Math.floor(this.frames.length / 2);
    this.rest = this.frames[0].map((_, i) => this.frames.map(f => f[i]).sort((a,b) => a-b)[mid]);
    this.frames = [];
  }

  refine(rig: Rig | undefined, points: AlignedPoint[] | undefined, face: Record<string, number>,
    turn: number, now: number, smoothing: number): void {
    this.stats = null;
    const rest = this.rest;
    if (!rig || !points || !rest || turn >= .56 || !anchors.every(a => points[a.point])) return;
    const start = performance.now(), { position, shapes } = rig;
    const width = rest[20] - rest[0];
    if (width < .35 || width > 1.4) return;
    const scale = clip(1000 * (position[4323*3] - position[1774*3]) / width, 40, 93);
    const lidScale = (i: number) => clip(1000 * (position[anchors[i].vertex*3+1] - position[anchors[i+7].vertex*3+1])
      / Math.max(.04, rest[2*i+15] - rest[2*i+1]), 30, 110);
    const left = lidScale(43), right = lidScale(57);
    const pair = (k: string) => Math.max(face[k+"Left"], face[k+"Right"]);
    const prior = [face.jawOpen, face.eyeBlinkLeft, face.eyeBlinkRight, pair("mouthSmile"), face.browInnerUp,
      pair("eyeSquint"), face.eyeWideLeft, face.eyeWideRight, pair("browDown"), pair("mouthFrown"),
      face.mouthPucker, face.mouthLeft-face.mouthRight, face.jawLeft-face.jawRight];
    if (!prior.every(Number.isFinite)) return;
    const w = [...prior], rows = this.basis, r = this.residual;
    const alpha = this.last ? 1-Math.exp(-Math.max(0, now-this.last) / (9 + smoothing*.65)) : 1;
    this.last = now;
    // Only image-plane displacement is observed. Depth stays with the rig.
    // Re-read positions here so individual face edits keep their own scale.
    for (let i = 0; i < anchors.length; i++) {
      const { point, vertex, part, weight } = anchors[i];
      const unit = part === "lips" ? scale : part === "lids" ? (i < 54 ? left : right) : 63;
      const x = position[vertex*3]*1000;
      for (let axis = 0; axis < 2; axis++) {
        const k = 2*i + axis, j = vertex*3 + axis;
        const target = (rest[k] - (axis ? points[point].y : points[point].x)) * unit;
        if (!Number.isFinite(target) || Math.abs(target) > 44) { this.last = 0; return; }
        this.previous[k] += alpha * (target - this.previous[k]);
        r[k] = this.previous[k] * weight;
        for (let b = 0; b < shift; b++) rows[b][k] = shapes[b][j] * 1000 * gains[b] * weight;
        // The lateral rig and the extra contraction of a sealed kiss live in SKIN_VS.
        rows[shift][k] = axis ? 0 : weight * (part === "lips" ? 9 : part === "cheeks" ? 2 : 0);
        rows[jawShift][k] = axis ? 0 : weight * (part === "jaw" ? 5.5 : part === "lips" ? 5.5*clip(-shapes[0][vertex*3+1]*43) : 0);
        if (!axis && part === "lips") rows[10][k] -= .18*x*weight;
        for (let b = 0; b < rows.length; b++) r[k] -= rows[b][k] * prior[b];
      }
    }

    // Three damped least-squares sweeps. Limit each correction around its
    // calibrated score so an occluded point cannot invent a new expression.
    const confidence = clip((.56-turn)/.42);
    const lower = confidence * (1 - .75*Math.max(w[1],w[2],w[3]));
    const gap = (points[14].y - points[13].y) / width;
    for (let pass = 0; pass < 3; pass++) for (let b = 0; b < rows.length; b++) {
      const signed = b >= shift;
      const facial = b === 0 || b === 3 || b >= 9;
      const reach = (facial ? lower : confidence) * (signed ? .24 : .16);
      if (b === 0 && gap < .035 || b === 10 && face.mouthFunnel > .1 || Math.abs(prior[b]) < .025) continue;
      let norm = 0, dot = 0;
      const row = rows[b];
      for (let k = 0; k < size; k++) { norm += row[k]*row[k]; dot += row[k]*clip(r[k], -5, 5); }
      const damping = 50 + norm * .55;
      const update = (dot + damping*(prior[b]-w[b])) / (norm+damping);
      const value = clip(prior[b] + clip(w[b] + clip(update,-.1,.1) - prior[b], -reach, reach), signed ? -1 : 0);
      for (let k = 0; k < size; k++) r[k] -= (value-w[b])*row[k];
      w[b] = value;
    }
    const setPair = (name: string, b: number) => {
      if (!prior[b]) return;
      for (const side of ["Left","Right"]) face[name+side] = clip(face[name+side] * w[b] / prior[b]);
    };
    face.jawOpen = w[0];
    face.jawExtend = lower * clip((w[0]-.91)/.09) * clip((gap-.55)/.26);
    const blink = (b: number, top: number, bottom: number, scale: number) =>
      prior[b] > .65 && (points[bottom].y-points[top].y)*scale < 2.7 ? Math.max(w[b], .98) : w[b];
    face.eyeBlinkLeft = blink(1,159,145,left); face.eyeBlinkRight = blink(2,386,374,right);
    setPair("mouthSmile",3); face.browInnerUp = w[4]; setPair("eyeSquint",5);
    face.eyeWideLeft = w[6]; face.eyeWideRight = w[7];
    setPair("browDown",8); setPair("mouthFrown",9); face.mouthPucker = w[10];
    face.mouthLeft = clip(w[shift]); face.mouthRight = clip(-w[shift]);
    face.jawLeft = clip(w[jawShift]); face.jawRight = clip(-w[jawShift]);

    const error = { lips: 0, lids: 0, brows: 0, jaw: 0, cheeks: 0 }, count = { ...error };
    anchors.forEach(({part,weight}, i) => {
      error[part] += Math.hypot(r[2*i], r[2*i+1]) / weight; count[part]++;
    });
    for (const part of Object.keys(error) as Part[]) error[part] /= count[part];
    this.stats = { error, ms: performance.now()-start };
  }
}
