// Run with node scripts/glasses-fit-test.mjs. Include the narrowest bridge
// and biggest eyes together to catch lenses merging across the nose.
import assert from "node:assert/strict";
import { glassesMesh, seatEyes, shapeOf } from "../src/person-geo.ts";
import { defaultPerson, portraits } from "../src/person-params.ts";

let checked = 0;
for (const portrait of [defaultPerson(), ...Object.values(portraits)]) {
  for (const extremes of [{}, { eyeSpacing: 0, eyeSize: 100 }, { eyeSpacing: 100, eyeSize: 0 }]) {
    const shape = shapeOf({ ...defaultPerson(), ...portrait, ...extremes });
    seatEyes(shape);
    for (let kind = 1; kind <= 5; kind++) {
      const { frame, lens } = glassesMesh(shape, kind);
      assert.ok(frame.pos.every(Number.isFinite), `Invalid frame geometry for style ${kind}`);
      assert.ok(lens.pos.every(Number.isFinite), `Invalid lens geometry for style ${kind}`);
      for (let i = 0; i < lens.pos.length; i += 3) {
        assert.ok(Math.abs(lens.pos[i]) >= 0.04, `Lens crosses the nose for style ${kind}`);
      }
      checked++;
    }
  }
}
console.log(`Glasses fit passed for ${checked} portrait and frame combinations`);
