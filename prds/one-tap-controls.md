# One-tap controls

2026-12-19 05:22 UTC

## Summary

Make a manual preview reversible from any copy of its button. A new, incompatible choice should take effect on the first tap.

## Problem and root cause

Buttons reused the scripted gesture player, which stacks clips and restarts repeated gestures. Sleep consumed the next action. Type saved a fallback mood, then cleared the face after restoring it. A hidden tool could keep driving the avatar and some buttons reported a different selection from the renderer.

## Proposed solution

- Treat a manual gesture as a temporary expression over the selected mood. Repeat to return to that mood. Replace it on another manual gesture, state or mood. Keep automatic blinks and scripted combinations independent.
- Close incompatible trays and stop hidden previews. Preserve compatible camera, Scope and Talk sessions, and do not restart a live input on a second tap. Leave required selections such as style and feature tabs selected. Commands such as Copy still run once per press.
- Apply the facial movement guide's reference → movement → release method to the controls. Test a cleared face separately from Calm. Keep a closed pucker distinct from an open vowel and test both horizontal directions. A physical camera comparison remains separate.

## Files to change

- `src/engine.ts`, `src/main.ts` and `src/studio.ts` handle manual inputs, feedback and tool transitions.
- `src/panel.ts`, `src/portrait-light.ts` and `src/person-ui.ts` manage material, lighting and speech previews.
- `src/emote.ts`, `src/live.ts` and related mode handlers restore the prior selection.
- `src/scope.ts` and `src/tilt.ts` cancel pending input requests. `src/visi-ui.ts` and `src/visi/render.ts` release speech accents.
- BrowserBear regression checks, project docs and outstanding Highlights.

## Edge cases

Do not confuse a scheduled blink with a user press. Do not apply old permission callbacks to a new session. A manual action must not silently end a conversation. A hidden control must not retain a pressed state after a preview expires.

## Verification

- [x] Check tap, repeat, replace, expiry and cross-panel feedback at desktop and phone widths in BrowserBear.
- [x] Verify state, mood, sleep, previews and mode changes including a previously cleared mood. Check simulated mouth tracking, hair and head motion.
- [x] Run the production build, current browser regression suites and whitespace checks. Sync docs and reconcile the open project tasks with evidence.

2026-12-19 05:53 UTC. Local production build and TypeScript checks passed. BrowserBear passed 202 final UI checks across desktop and phone layouts, 183 voice and control checks, 256 full-body checks, 47 simulated Tilt checks and Parts on all nine styles. The People checks covered 21 portraits, 12 skin tones, 26 simulated camera poses, speech and hair. All 225 neck and shoulder combinations passed. The live site is unchanged by this pass.

## What to take from the Astra guide

The supplied guide groups 192 reference cases into five batches. Use the same person, camera and lighting for the 25 core movements first. Compare rest, peak and release. Check which muscles stayed still as well as which moved. A still image of the peak cannot catch a stuck face.

| Movement | What to check in Avatar |
| --- | --- |
| Kiss and round vowel (LM-18, LM-19) | A kiss keeps the lips sealed. A round vowel opens a small gap. Compare both with the jaw relaxed. |
| Pout and sideways pucker | Check the lower lip separately from the jaw. Mirror left and right once. Releasing either side should return to the starting pose. |
| Brows, eyes and smile | A single raised brow or wink should leave the other side relaxed. Check cheek lift and lids with the smile. |
| Speech (VS-01 to VS-16) | Compare sequences as well as held shapes. The original mapping shared one target for “oh”, “oo”, “w”, “sh” and “ch”. The [speech follow-up](speech-articulation.md) separates the vowels, the “w” transition and the softer rounding for “sh” and “ch”. |

For live controls, keep the browser rig in charge of timing. The Blender examples in the guide separate the performance from the final video. Record the visible cheek, jaw and shoulder movement at fixed times and compare those frames before changing the lighting. Stagger the releases during a laugh. An offline video can help as a reference, but cannot verify how fast a tap releases the face.

The movement list is a reference for evaluating the existing browser rig. The automated tests cover selected motions with synthetic inputs. On 2026-12-19 at 06:03 UTC the user confirmed on a physical iPhone that both Blendshapes and Direct rig fit follow lower-lip protrusion and a closed pucker in either direction on the live site.

## Release check

2026-12-19 06:15 UTC. Keep a manual expression selected while Interview Scope finishes starting. Verify that late permission leaves Scope active without restoring automatic mirroring. Build only the selected controls and speech files, verify the prior release and preserve a rollback archive. Push to main, upload the verified static build to secret-bass-765 and compare the production files and behavior. Exclude concurrent Emote work.

2026-12-19 06:19 UTC. Shipped commit 15da093 as static release 4c313ca8. All 206 local UI checks passed, including selecting a mood before Scope acquired its microphone. All 33 live files and 13 entry URLs matched the build. Live Chrome passed 29 checks across phone and desktop widths and verified Parts on all nine styles.
