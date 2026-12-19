# People portrait release

2026-12-19 17:56 UTC

Give Hana a softer part with a visible root direction, fine strands at the temples and less uniform face-framing locks. Inspect the front and both sides under fixed lighting, at rest and in motion. Keep the fringe away from the eyes and preserve the other haircuts.

Tune coverage and shine for the existing portraits, keeping their individual color choices and natural finishes. Refresh all 22 picker images. Leave custom saved looks and earlier share links usable.

Verify the production build, speech, lip editing, camera tracking, long hair and existing controls. Preserve unrelated local work. Push the People changes to main, publish the tested static files once and compare the live site with the build. Check the production editor and a replay with the same camera path.

2026-12-19 18:00 UTC

Check how long hair responds to movement and looks up close. Keep roots attached, vary the weight and recovery of locks by length and let the free ends hang under gravity. Check turns in both directions, sudden stops, a held tilt, reduced motion, different frame rates and the limits on geometry. Compare matching replays with the previous local version.

## Local review, 2026-12-19 18:14 UTC

Hana's fringe rises from an offset part. Short groups break up the hairline and longer locks turn past the temples. Long, Waves and Long fringe separate closer to the shoulders. In profile this reduced the exposed wedge of neck seen in the first comparison.

Hair now bends along each guide. Both sides of a ribbon share the same rest tip. The ends have a damped swing, and head tilt moves hanging sections toward world vertical. The existing reduced motion preference disables the extra movement. The model uses guides and a shoulder surface, so a few strands can still overlap at extreme angles.

The portrait picker and Zuri example use the same lip values as the editor. Bare looks keep their natural pigment. Existing links keep their stored gloss and default to 70% coverage when the field is absent. The new sheet uses version 22.

Checked 200 pairs of frames with identical turns, tilts and speech. No hair mesh rebuilt during either replay. Long fringe uses 79,128 triangles against the existing 80,000 limit. The hair tests cover 20 to 120 frames per second with a simulated clock. This does not measure phone performance.

## Live review, 2026-12-19 18:21 UTC

[Release 08d4684f](https://secret-bass-765.convex.site/?style=person#p=AQAlOgAyOScSIkQyRAFMMk0BAgAqMh0eLxMLEgAAAAAAAAAaMgAAAEoYADIyJzJWMgEBHy1AMlI-) was built from 6cfd690. All 33 files and 19 entry URLs matched. In Chrome, the 200 live frames of the same turn and speech sequence were byte-identical to the local release render.

With the camera held still after a turn, the hair continued to move and settled. With reduced motion enabled, the image stayed still immediately after release. Checked the Hana and Zuri links, 22 portraits, 88 speech views, 12 skin tones, lip editing, saved slots and sharing at 390 and 1280 pixels. Physical iPhone playback was not tested.
