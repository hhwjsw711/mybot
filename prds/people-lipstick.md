# People lipstick at high zoom

2026-12-19 17:20 UTC

The iPhone close-up shows color spilling past the lower lip and patchy vertical streaks at the bow. Keep pigment on the same part of the moving lips through smiles, speech and turns. Separate color coverage from shine so the user can choose a soft tint or fuller lipstick and keep gloss on bare lips.

Use the supplied smiling and speaking frames as visual references. Compare the same WebGL face, light and angle before and after, then verify different skin tones, lip shapes, saved slots, old links, speech and the phone layout. Keep Hana's existing local changes and leave the SDK draft alone.

## Speech review, 2026-12-19 17:32 UTC

Apply the frame-by-frame review from [Only Human](https://www.nabulines.com/nabuguides/articles/only-human-en.html) to ordinary speech. Check vowel openings, lower-lip contact on F and V, tongue lift on L and full closure on M, B and P. The close-up of Hana revealed a pinch during closure. Keep the jaw shut while reducing how hard the lips press together. Leave captured expressions, audio timing and the other styles unchanged.

## Local result, 2026-12-19 17:41 UTC

Hana wears Petal at 62% coverage and 86% gloss. Previous links default to 70% coverage. Zero coverage matches bare lips at the same gloss. The renderer uses a neutral coordinate on each vertex so a sculpted lip carries its pigment with it. The [PlayCanvas clear coat](https://github.com/playcanvas/engine/blob/main/src/scene/shader-lib/glsl/chunks/standard/frag/clearCoatNormal.js) suggested smoothing the reflected light independently of the underlying texture. The implementation uses the existing WebGL normals.

The local build passed the editor checks at 390 and 1280 pixels, 167 rendering comparisons across 56 controls, 88 speech views for 22 portraits and mouth checks across 12 skin tones. With a fixed camera and matte Ruby on Hana, the area of visible red during M increased from 60% to 87% of its resting area while the jaw stayed shut. The test checks compression on that pose only. A 10-second replay used the same motion and dialogue for 200 frames on both builds. Physical iPhone playback remains unverified.
