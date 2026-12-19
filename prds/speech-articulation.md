# Speech articulation in Avatar

2026-12-19 06:04 UTC

## Goal

Make “oh”, “oo”, “w” and “sh” visibly different in People, and let someone see the differences in the existing silent preview. Keep the camera movements the user confirmed on iPhone intact.

## Approach

The current speech sampler gives these sounds an identical jaw opening and lip shape. Follow the supplied facial movement guide's VS-01 through VS-16 examples. Start with a wider opening for “oh”, a tighter “oo”, a short “w” that releases into its vowel, and a softer protrusion for “sh” and “ch”. Check adjacent consonants and vowel widths against the same neutral pose.

- Update the shared mapping and silent preview in `src/speech-shapes.ts`. Keep existing alignment timestamps, speech strength, amplitude, camera tracking and time between words.
- Extend `scripts/people-motion-test.mjs` and `scripts/people-speech-test.mjs` to check both input paths, the resulting People face and release after speech.
- Sync `task.md`, `files.md`, `changelog.md` and the earlier movement notes.

## Verification

- [x] Compare timed and estimated cues, lip seals, gaps and transitions into the following vowel.
- [x] Check actual People face weights across speech strengths and rendered views in BrowserBear, including silence and a camera pose after speech.
- [x] Run type checks, production build and the relevant control and motion regressions.

## Local results

2026-12-19 06:09 UTC. The production build and both TypeScript projects passed. The tests reproduced a missing pose between “w” and “e” in a 20 ms gap. The sampler now holds the next pose through gaps shorter than 40 ms and leaves a 100 ms pause silent. Timing and caption offsets stay intact. Thinking releases its lip pucker during speech and resumes afterward.

BrowserBear checked 21 portraits in four crops, six sounds at three speaking strengths, 183 voice and control cases and 26 simulated camera poses. The movement checks passed at 15, 30 and 60 fps. A visual comparison of Nola and Zuri used the same lighting and camera for the previous and updated sound cues. The first four columns used to match. OH, OO, W and SH now show distinct openings.

These English speech cues use letter groups, so pronunciation can still vary by word. The physical iPhone confirmation covered the live Copy face movements. Speech checks used simulated playback.

2026-12-19 06:19 UTC. The same checks passed on production release 4c313ca8 for 21 portraits in four camera views. Tested all three speaking styles and verified that Thinking resumed after speech.
