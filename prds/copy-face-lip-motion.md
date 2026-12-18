# Copy face lip movement

2026-12-18 17:40 UTC

## Problem

On iPhone a deliberate pucker is hard to see. Pushing out just the lower lip and sliding pursed lips to either side do not move the portrait.

## Approach

Follow camera measurements through neutral calibration and left/right mirroring to the People mesh. Separate forward motion of the lower lip from a jaw opening or a lip roll. Keep a sideways pucker attached to the cheeks and keep the teeth still. Preserve speech and expressions outside Copy face.

## Verification

Compare front and profile renders. Check a neutral pose, head turns, a kiss, a rounded vowel, each direction, a lower-lip pout and return to rest. Replay synthetic camera frames and check the deployed bundle against the verified build. Leave real iPhone camera feel for on-device review.

## Added scope

2026-12-18 17:42 UTC. Apply the supplied SynthFace notes to a calibrated fit, tracking controls and optional portrait lighting and expression detail. Use the existing head, WebGL renderer and camera. Replace the old product names with Avatar in the README, site, downloads, metadata and chat. Keep saved keys, technical links and attribution intact. Compare the live and local bundles before release.

## Release findings

2026-12-18 18:01 UTC. Production release 56a49b08. Blendshapes remains the default. Both paths use local head alignment and neutral lip measurements. Direct rig fit adds three bounded corrections against the People mesh in the image plane. The same 106 indices follow the subdivided head when sliders change. Unusual proportions can reduce accuracy. The sideways and lower-lip mesh changes apply to realistic People. Other styles keep their own face controls.

On the live site, each mode passed 26 poses, including frames from MediaPipe reading the 3D Nola portrait. The lower lip reached 0.71 and 0.73 on the normalized control in those two runs. The Direct rig fit mean lip distances for the two lateral kisses were 1.55 and 1.75 mm, 0.85 mm for the pout and 0.53 mm for a jaw slide. These measure the fit against the estimated 2D targets. Physical tracking accuracy remains unmeasured. A mild frown can look like a pout.

Desktop browser samples of 33 settled frames including canvas copy had medians of 16.6 ms with the controls off and 17.1 ms with light and wrinkles on. At a phone-sized viewport on the same computer the medians were 16.8 and 16.5 ms. These samples were display-limited. Check both tracking modes under real iPhone and desktop lighting before changing the default. No neural textures, new camera service or hair reconstruction were introduced.

Run `node scripts/mimic-mouth-test.mjs 47481 --detector` with the Vite dev server on 47481 for the detector replay. The replay feeds the detector only rendered canvas pixels. `node scripts/portrait-fit-test.mjs` and `node scripts/lip-motion-test.mjs` run without a browser.
