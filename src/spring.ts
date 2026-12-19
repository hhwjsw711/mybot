/** Damped spring with fixed substeps, so a slow frame settles the same way as a fast one. */
export class Spring {
  value: number; velocity = 0;
  constructor(v = 0) { this.value = v; }
  step(target: number, dt: number, omega: number, zeta = 1): number {
    const steps = Math.max(1, Math.ceil(dt / (1 / 240))); const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.velocity += (omega * omega * (target - this.value) - 2 * zeta * omega * this.velocity) * h;
      this.value += this.velocity * h;
    }
    return this.value;
  }
}
