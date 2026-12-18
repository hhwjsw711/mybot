// 1.15.0 Camera mimic maths: neutral calibration, mouth opening, eye widening, glare vs smile, blended feelings.
// 1.25.13: One Euro filters (time-based) replace the per-frame EMA, and every useful blendshape is calibrated per user (neutral + learned peak)
// and retargeted straight onto the avatar's face weights (MimicOut.face).
// Pure code (no DOM, no MediaPipe) so the same maths runs in the page and in scripts/v21-sim.mjs against Riley's labelled take.

import { OneEuro } from "./oneeuro";

export type MimicFeeling = "delighted" | "startled" | "angry" | "deflated";
export const MIMIC_FEELINGS: MimicFeeling[] = ["delighted", "startled", "angry", "deflated"];

/** One raw reading per video frame. Angles are radians in the camera's frame (not mirrored). Ratios are 0..1 (lip gap / mouth width, eyelid gap / eye width). */
export interface Sample {
  yaw: number; pitch: number; roll: number;
  jaw: number; lip: number; eye: number; eyeWide: number; squint: number;
  blinkL: number; blinkR: number; smile: number; browUp: number; browDown: number; frown: number;
}
// An absent measurement is distinct from a measured lip seal, including
// when the lips stayed completely closed throughout calibration.
export type CameraSample = Omit<Sample, "lip"> & { lip: number | undefined };
export const ZERO_SAMPLE: Sample = { yaw: 0, pitch: 0, roll: 0, jaw: 0, lip: 0, eye: 0.3, eyeWide: 0, squint: 0, blinkL: 0, blinkR: 0, smile: 0, browUp: 0, browDown: 0, frown: 0 };

export interface Track { yaw: number; pitch: number; roll: number; blinkL: number; blinkR: number; jaw: number }
export interface MimicOut {
  track: Track;
  /** 0..1 strength of each feeling, already a weighted mix (sum <= 1). Empty when calibrating. */
  mix: Record<MimicFeeling, number>;
  dominant: MimicFeeling | null;
  calibrating: boolean;
  /** raw strengths before the mix is normalised, for tests */
  strength: Record<MimicFeeling, number>;
  mouth: number; wide: number;
  /** 1.25.13: calibrated 0..1 ARKit-style weights in the avatar's frame (mirrored: your left is her right). null while calibrating or without blendshapes. */
  face: Record<string, number> | null;
}

/** The MediaPipe blendshapes that drive the avatar directly (ARKit names, the same keys the engine's face weights use). */
export const RAW_KEYS = ["eyeBlinkLeft", "eyeBlinkRight", "eyeSquintLeft", "eyeSquintRight", "eyeWideLeft", "eyeWideRight", "browDownLeft", "browDownRight", "browInnerUp",
  "browOuterUpLeft", "browOuterUpRight", "cheekSquintLeft", "cheekSquintRight", "mouthSmileLeft", "mouthSmileRight", "mouthFrownLeft", "mouthFrownRight", "jawOpen",
  "mouthPucker", "noseSneerLeft", "noseSneerRight", "mouthPressLeft", "mouthPressRight", "mouthFunnel"] as const;
/** The weight a typical face reaches at full strength, before the user's own peak is learned. */
const PEAK0: Record<string, number> = { eyeBlinkLeft: 0.75, eyeBlinkRight: 0.75, jawOpen: 0.5, mouthSmileLeft: 0.6, mouthSmileRight: 0.6, browInnerUp: 0.5, eyeWideLeft: 0.4, eyeWideRight: 0.4, mouthPucker: 0.6 };
/** The most a relaxed face may count as neutral for each key (never learn a smile or an open mouth as normal). */
const NEUTRAL_MAX: Record<string, number> = { jawOpen: 0.1, eyeBlinkLeft: 0.3, eyeBlinkRight: 0.3, eyeSquintLeft: 0.6, eyeSquintRight: 0.6, cheekSquintLeft: 0.4, cheekSquintRight: 0.4 };
const mirrorKey = (k: string): string => (k.endsWith("Left") ? k.slice(0, -4) + "Right" : k.endsWith("Right") ? k.slice(0, -5) + "Left" : k);
const DEAD = 0.04;

const cl01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const median = (a: number[]): number => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const lipKey = (k: string): boolean => k === "mouthPucker" || k === "mouthFunnel" || k.startsWith("mouthSmile");

// Project the inner lip gap perpendicular to the mouth. A turned or
// protruding lip can slide sideways in the image without actually opening.
export function lipGap(points: { x: number; y: number }[], w: number, h: number): number | undefined {
  const a = points[78], b = points[308], upper = points[13], lower = points[14];
  if (!a || !b || !upper || !lower) return undefined;
  const x = (b.x - a.x) * w, y = (b.y - a.y) * h;
  const width2 = x * x + y * y;
  if (width2 < 1) return undefined;
  const gap = Math.abs(x * (lower.y - upper.y) * h - y * (lower.x - upper.x) * w) / width2;
  return Number.isFinite(gap) ? gap : undefined;
}

function portraitJaw(face: Record<string, number>, gap: number): number {
  // The direct mesh has a much larger jaw range than the graphic mouth.
  // A gap near 18% of the width maps to the rig's .27 rounded vowel.
  // A smile exposes the incisors mainly by lifting the upper lip.
  // Release that correction for a full laugh.
  const opening = Math.max(0, gap - .0225);
  const smile = cl01((face.mouthSmileLeft + face.mouthSmileRight) / 1.4);
  return cl01(opening * 1.84 * (1 - .5 * smile * cl01((.36 - opening) / .2)));
}

function roundLips(face: Record<string, number>, m: Sample, c: Sample, measured: boolean): void {
  const pucker = face.mouthPucker, funnel = face.mouthFunnel;
  const round = Math.max(pucker, funnel);
  if (!round) return; // An open jaw alone never makes a round vowel.
  // Narrowed lips and an open O often trigger both scores. Preserve the
  // stronger rounding signal, dividing it by the measured opening.
  const gap = measured ? m.lip - c.lip : .76 * (m.jaw - c.jaw);
  const prior = funnel / (pucker + funnel);
  const t = cl01((gap - .022) / .138);
  const open = t * t * (3 - 2 * t);
  // With no landmark gap, keep the model's distinction unless the jaw opens.
  const share = measured ? .9 * open + .1 * prior : Math.max(open, prior);
  face.mouthPucker = round * (1 - share);
  face.mouthFunnel = round * share;
  // Reject weak, conflicting corner lifts without losing a real half-smile.
  for (const key of ["mouthSmileLeft", "mouthSmileRight"]) {
    face[key] *= 1 - round * cl01((.42 - face[key]) / .28);
  }
}
const KEYS = Object.keys(ZERO_SAMPLE) as (keyof Sample)[];
// 1.25.13 One Euro settings per reading: [minCutoff Hz, beta]. Head angles are radians, ratios are small numbers (higher beta), blinks are fast.
const FILT: Record<keyof Sample, [number, number]> = { yaw: [1.2, 0.9], pitch: [1.2, 0.9], roll: [1.2, 0.9], jaw: [2.2, 2.5], lip: [2.2, 25], eye: [1.6, 25], eyeWide: [1.4, 1.5],
  squint: [1.2, 1.5], blinkL: [4, 4], blinkR: [4, 4], smile: [1.2, 1.5], browUp: [1.2, 1.5], browDown: [1.2, 1.5], frown: [1.2, 1.5] };
const FACE_FILT = (k: string): [number, number] => (k.startsWith("eyeBlink") ? [4, 4] : k === "jawOpen" ? [2.2, 2.5] : [1.4, 1.8]);

export const CAL_SECONDS = 1.5;
const CAL_TRIES = 3;

export class Mimic {
  sm: Sample = { ...ZERO_SAMPLE };
  cal: Sample = { ...ZERO_SAMPLE };
  calibrating = false; calProgress = 0; calibrated = false;
  private buf: Sample[] = []; private calTime = 0; private calTries = 0; private seeded = false;
  private last = -1; private smileGuard = 0;
  private cur: MimicFeeling | null = null; private cand: MimicFeeling | null = null; private since = 0;
  private filt = Object.fromEntries(KEYS.map((k) => [k, new OneEuro(FILT[k][0], FILT[k][1])])) as Record<keyof Sample, OneEuro>;
  private faceFilt = new Map<string, OneEuro>();
  /** Per-user neutral and learned peak for each RAW_KEYS blendshape (test hooks). */
  neutral: Record<string, number> = {}; peak: Record<string, number> = {};
  private rawBuf: Record<string, number>[] = [];
  private lipNoise: Record<string, number> = {};

  private resetWindow(): void {
    this.buf = []; this.rawBuf = [];
    this.calTime = 0; this.calProgress = 0;
  }
  /** Begin sampling the relaxed face. The caller shows "Hold still, calibrating". */
  startCalibration(): void { this.resetWindow(); this.calibrating = true; this.calibrated = false; this.calTries = 0; }
  /** Forget everything when the camera stops or the face is lost for a long time. */
  reset(): void { this.seeded = false; this.last = -1; this.smileGuard = 0; this.cur = null; this.cand = null; this.calibrating = false; this.calibrated = false; this.cal = { ...ZERO_SAMPLE };
    for (const f of Object.values(this.filt)) f.reset(); this.faceFilt.clear(); this.neutral = {}; this.peak = {}; this.lipNoise = {}; this.resetWindow(); }

  private finishCalibration(): void {
    const c = {} as Sample;
    for (const k of KEYS) c[k] = median(this.buf.map((b) => b[k]));
    // A baseline must look like a relaxed face: never learn a smile, an open mouth or a frown as "normal".
    c.smile = Math.min(c.smile, 0.3); c.browDown = Math.min(c.browDown, 0.35); c.browUp = Math.min(c.browUp, 0.3); c.frown = Math.min(c.frown, 0.2);
    c.jaw = Math.min(c.jaw, 0.1); c.lip = Math.min(c.lip, 0.045); c.eyeWide = Math.min(c.eyeWide, 0.3); c.squint = Math.min(c.squint, 0.6);
    c.blinkL = Math.min(c.blinkL, 0.3); c.blinkR = Math.min(c.blinkR, 0.3);
    this.cal = c; this.calibrating = false; this.calibrated = true; this.calProgress = 1; this.buf = [];
    // 1.25.13: neutral for every direct blendshape, and a fresh peak (learned upward from a typical face's range as the user makes faces)
    for (const k of RAW_KEYS) {
      const vals = this.rawBuf.map((b) => b[k] ?? 0);
      const n = vals.length ? Math.min(median(vals), NEUTRAL_MAX[k] ?? 0.35) : 0;
      // A few noisy calibration frames should not teach a permanent grimace.
      if (lipKey(k)) this.lipNoise[k] = vals.length ? Math.min(.065, 2 * median(vals.map(v => Math.abs(v - n)))) : 0;
      this.neutral[k] = n; this.peak[k] = Math.max(n + 0.2, Math.min(0.95, n + (PEAK0[k] ?? 0.5)));
    }
    this.rawBuf = [];
  }

  /** Map one filtered blendshape to 0..1 for this user: above their neutral, scaled by the strongest they have shown (learned peak). */
  private scaled(k: string, v: number, pose: number): number {
    const n = this.neutral[k] ?? 0; let pk = this.peak[k] ?? n + (PEAK0[k] ?? 0.5);
    if (v > pk) { pk = Math.min(1, v); this.peak[k] = pk; }
    const dead = lipKey(k) ? DEAD + (this.lipNoise[k] ?? 0) + pose : DEAD;
    return cl01((v - n - dead) / Math.max(0.15, pk - n - dead));
  }
  step(input: CameraSample, now: number, raw?: Record<string, number> | null): MimicOut {
    // Undo foreshortening before smoothing. The perpendicular projection
    // already removed roll and the sideways component of pitch.
    const lip = (input.lip ?? 0) * Math.max(.55, Math.cos(input.yaw)) / Math.max(.7, Math.cos(input.pitch));
    const s = { ...input, lip };
    const dt = this.last < 0 ? 0 : Math.min(0.1, (now - this.last) / 1000); this.last = now;
    // 1.25.13: One Euro per reading (time-based, so 15 fps and 60 fps feel the same). The first frame seeds the filters.
    if (!this.seeded) { this.sm = { ...s }; this.seeded = true; for (const k of KEYS) this.filt[k].step(s[k], 0); } else for (const k of KEYS) this.sm[k] = this.filt[k].step(s[k], dt);
    let fRaw: Record<string, number> | null = null;
    if (raw) {
      fRaw = {};
      for (const k of RAW_KEYS) { let f = this.faceFilt.get(k); if (!f) { const [mc, b] = FACE_FILT(k); f = new OneEuro(mc, b); this.faceFilt.set(k, f); } fRaw[k] = f.step(raw[k] ?? 0, dt); }
    }
    if (this.calibrating) {
      if (Math.max(s.blinkL, s.blinkR) < 0.4) { this.buf.push({ ...s }); if (raw) this.rawBuf.push({ ...raw }); this.calTime += dt; }
      this.calProgress = cl01(this.calTime / CAL_SECONDS);
      if (this.calTime >= CAL_SECONDS && this.buf.length >= 8) {
        const spread = (k: keyof Sample): number => { const v = this.buf.map((b) => b[k]).sort((x, y) => x - y); return v[Math.floor(v.length * 0.9)] - v[Math.floor(v.length * 0.1)]; };
        const still = spread("yaw") < 0.17 && spread("pitch") < 0.17 && spread("jaw") < 0.25;
        if (still || ++this.calTries >= CAL_TRIES) this.finishCalibration();
        else this.resetWindow();
      }
    }
    const c = this.cal, m = this.sm;
    const blink = (v: number, base: number): number => cl01((v - Math.min(base, 0.3) - 0.25) / 0.4);
    // At oblique angles one corner can disappear. Raise the floor for
    // small mouth scores while keeping full-scale expressions reachable.
    const turn = Math.hypot(m.yaw - c.yaw, m.pitch - c.pitch, .4 * (m.roll - c.roll));
    const pose = .14 * cl01((turn - .07) / .55);
    const smileDelta = m.smile - c.smile;
    const smileRel = Math.max(0, smileDelta - pose * cl01((.55 - smileDelta) / .32));
    // 1) mouth: lip gap (inner-lip landmarks) or jawOpen, whichever says "open" more. A toothy smile shows a lip gap but is not an open mouth.
    const jawM = cl01((m.jaw - c.jaw - 0.02) / 0.2), lipM = cl01((m.lip - c.lip - 0.0225) / 0.16);
    const mouth = Math.max(jawM, lipM * (1 - 0.7 * cl01(smileRel * 1.2)));
    // 3) wide eyes: eyelid gap vs neutral, eyeWide blendshapes, or raised brows.
    const wide = Math.max(cl01((m.eye - c.eye - 0.034) / 0.056), cl01((m.eyeWide - c.eyeWide - 0.12) / 0.3), cl01((m.browUp - c.browUp - 0.25) / 0.4));
    this.smileGuard = Math.max(smileRel, this.smileGuard - dt / 0.8);
    const guard = 1 - cl01((this.smileGuard - 0.12) / 0.2);
    const bdRel = m.browDown - c.browDown, sqRel = m.squint - c.squint, chin = (m.pitch - c.pitch) * 57.2958;
    const strength: Record<MimicFeeling, number> = {
      delighted: cl01((smileRel - 0.2) / 0.4),
      startled: wide * (0.5 + 0.5 * mouth) * (1 - cl01(smileRel * 1.2)) * (1 - 0.9 * cl01(sqRel / 0.1)),   // squinting (a glare) is not surprise
      // 4) a glare needs the brows down AND no smile (or a smile that just faded). Squint and a lowered chin make it stronger.
      angry: cl01((bdRel - 0.1) / 0.22) * guard * (0.75 + 0.15 * cl01((sqRel + 0.02) / 0.08) + 0.1 * cl01(chin / 20)),
      deflated: cl01((m.frown - c.frown - 0.12) / 0.3) * (1 - cl01(smileRel * 2)),
    };
    // 5) blend: every feeling contributes by its strength; if they add up to more than 1 they share the face in proportion.
    const mix = { delighted: 0, startled: 0, angry: 0, deflated: 0 } as Record<MimicFeeling, number>;
    let sum = 0;
    for (const f of MIMIC_FEELINGS) { mix[f] = this.calibrating ? 0 : cl01((strength[f] - 0.1) / 0.9); sum += mix[f]; }
    if (sum > 1) for (const f of MIMIC_FEELINGS) mix[f] /= sum;
    // dominant feeling for the caption: enters above 0.45, stays above 0.2, switches only if another is clearly stronger and holds 250 ms
    if (this.cur && strength[this.cur] < 0.2) { this.cur = null; this.cand = null; }   // leaving a feeling is immediate; entering one waits 250 ms
    let best: MimicFeeling | null = null, bv = 0;
    for (const f of MIMIC_FEELINGS) if (strength[f] > bv) { bv = strength[f]; best = f; }
    let want: MimicFeeling | null = this.cur && strength[this.cur] >= 0.2 && !(best && best !== this.cur && strength[best] > strength[this.cur] + 0.15) ? this.cur : bv >= 0.45 ? best : null;
    if (this.calibrating) want = null;
    if (want !== this.cand) { this.cand = want; this.since = now; }
    else if (want !== this.cur && now - this.since > 250) this.cur = want;
    const track: Track = this.calibrating
      ? { yaw: 0, pitch: 0, roll: 0, blinkL: blink(m.blinkR, c.blinkR), blinkR: blink(m.blinkL, c.blinkL), jaw: 0 }
      // Broski is a mirror: yaw and roll flip, and your left eye is the one on the right of a mirror.
      : { yaw: -(m.yaw - c.yaw), pitch: -(m.pitch - c.pitch), roll: -(m.roll - c.roll), blinkL: blink(m.blinkR, c.blinkR), blinkR: blink(m.blinkL, c.blinkL), jaw: mouth };
    let face: Record<string, number> | null = null;
    if (fRaw && !this.calibrating) {
      face = {};
      for (const k of RAW_KEYS) face[mirrorKey(k)] = this.scaled(k, fRaw[k], pose);
      roundLips(face, m, c, input.lip !== undefined);
      face.jawOpen = input.lip === undefined ? Math.max(face.jawOpen, mouth) : portraitJaw(face, m.lip - c.lip);
    }
    return { track, mix, dominant: this.cur, calibrating: this.calibrating, strength, mouth, wide, face };
  }
}
