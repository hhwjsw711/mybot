# Lumi

2026-12-19 19:33 UTC

## Goal

Add a glowing, head-only style and make Flat a finish of Gloss. The style list stays at nine.

## Decisions

- The head is one formula that moves between a sphere and a rounded cube, so Circle and Square morph without swapping models.
- The glow is measured from the head's outline. It follows the shape, the spin and the stretch, and shows on light and dark backgrounds.
- Flat keeps its saved name, `joystick`. Saved looks, `?style=flat` and `?style=joystick` open Gloss with the Flat finish.
- Asking for Gloss by voice gives the glossy finish. Asking for Flat gives Flat.
- Tapping Lumi's head spins it once. A second tap during the turn is ignored, so it always ends facing front. Other styles still smile when tapped.
- Reduced motion skips the entrance and the turn.
- Links carry `shape`, `colour` and `edge`.

## Code

- `src/lumi.ts`, `src/lumi-head.*.glsl` and `src/lumi-glow.*.glsl`
- `scene.setLumi({ shape, colour, glow })`, `scene.spin()` and `scene.setFlat(on)`

## Checks

Run `scripts/v63-test.mjs`. It covers desktop at 1280 × 800 and an emulated iPhone 13. Set `OLD` to an earlier build to compare the eight older looks and Flat with it. Visi runs on its own clock, so its comparison uses the average difference.

## Not checked

- A physical iPhone
- Copy face with a real camera. The test sends simulated face data.
- The picture-in-picture window. The test only confirms that the button is there.
