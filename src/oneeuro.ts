// 1.25.13 One Euro filter (Casiez, Roussel and Vogel, CHI 2012, https://gery.casiez.net/1euro/).
// Time-based low-pass whose cutoff rises with speed: still faces barely jitter, fast moves barely lag.
// Pure code, no DOM, so the same filter runs in the page and in Node tests.

const alphaFor = (cutoff: number, dt: number): number => { const tau = 1 / (2 * Math.PI * cutoff); return 1 / (1 + tau / dt); };

export class OneEuro {
  private x = 0; private dx = 0; private seeded = false;
  /** minCutoff in Hz (lower = smoother when still), beta (higher = less lag when moving), dCutoff for the speed estimate. */
  constructor(public minCutoff = 1.5, public beta = 1, public dCutoff = 1) {}
  /** Filter one reading. dt is in seconds (time since the previous reading). */
  step(v: number, dt: number): number {
    if (!this.seeded || !(dt > 0)) { this.x = v; this.dx = 0; this.seeded = true; return v; }
    const d = (v - this.x) / dt;
    this.dx += (d - this.dx) * alphaFor(this.dCutoff, dt);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += (v - this.x) * alphaFor(cutoff, dt);
    return this.x;
  }
  get value(): number { return this.x; }
  reset(): void { this.seeded = false; this.dx = 0; }
}
