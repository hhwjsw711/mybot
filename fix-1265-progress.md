# fix-1265 progress: 1.25.15 hair realism pass

Ask: Wayne (pt91u) "ok do the hair and let me know what else we can do to make emily better". Ideas from mesh-2-hair (MIT), no code taken; raw WebGL2 kept.
Backup of 1.25.14: /workspace/bak-v12514.

## Astra 6.3
- Model id gpt-6.3-astra, 2 calls via the Responses API. Prompts and replies: research/astra-hair-notes.md and research/astra/.
- Call 1 drafted flowDir, clump guides, the under-layer, the two-lobe highlight shader and the sway spring. Call 2 reviewed the adapted code; adopted: clumps do not join a guide with opposite flow, tied styles biased toward the tie, flat metadata varyings, one sway amplitude per style.
- Tuned by hand afterwards: TRT tint uses the hair colour (Astra's sqrt tint washed brown hair grey), softer part for long hair, under-layer lowered and shortened, long-style under cards cut at the hairline.

## Changes
- src/person-real.ts: scalp flow field, clump guides with convergence, fine under-layer (layer -1), pinned tie/bun cards (layer >= 2), sway spring from head rotation, debug window.__cards (underTris, clumps) and window.__hairSway.
- src/person-real-shaders.ts: HAIR_VS sway, HAIR_FS two-lobe anisotropic highlight, under-layer shading.
- tools/gen_hair.py and public/person-real/hair_strands.webp unchanged.
- scripts/v60-test.mjs new (desktop and iPhone 13, every hair style, before/after, sway, triangle growth, frame time). scripts/v60-probe.mjs is a scratch probe.

## Tests
- v60 desktop after: 56/0. v60 iPhone after: first rerun 55/1 (bob sway settle sampled at 2.5 s while the head was still easing back; desktop settled to 0.49 mm), test wait raised to 5 s, rerun 56/0.
- v55 desktop 65/0, v55 iPhone 66/0. Earlier v55 iPhone aborts ("Execution context was destroyed ... navigation", "browser has been closed") were Vite full page reloads from editing src during the run (vite log 6:42-7:39 PM) and tool-call timeouts killing the browser. No reload code in the site. Not a hair regression.
- v59 desktop 32/0.
- v59 iPhone: 27/2 twice ("a quick tap latches", "second tap sends"), and the 1.25.14 backup on port 4483 failed the same 2. A debug rerun then passed 29/0: the latch did happen (ptt latched, "Tap to send"). After stopping the backup Vite server, the official rerun passed 29/0. live.ts, engine.ts, index.html and style.css are identical to the backup, so the earlier failures were an environment/timing issue in the emulator, not a hair regression.

## Known visual note
- Long, Bob and Waves: a few darker flecks at the crown part remain from the under-layer seen through the part.
- v52: 213 passed, 0 failed.

## Deploy
- Deployed ~9:50 PM PST. Live https://secret-bass-765.convex.site returns 200, bundle index-iKqDuxPA.js (was index-Bk7Zf3ds.js), .env.local anonymous and identical to the backup, no .env.local.anon left. Not retested live in a browser.
