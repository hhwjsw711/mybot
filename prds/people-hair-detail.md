# People hair at close range and in motion

2026-12-19 19:00 UTC

Wayne’s iPhone close-ups show broad blunt tips, bands along the skin and aligned corners where long hair turns over the neck. Use the supplied temple reference to compare the space between a cheek lock, the ear and the hair behind it.

Review the hair resources. Improve the existing WebGL renderer across the full palette, retaining each haircut and the identities of saved portraits. Check the sides, shoulders, hairlines and ends at portrait size and high zoom. Keep the roots stable, let loose lengths respond to turns, Head bob, Sway and Bounce and respect reduced motion. Verify with matched rendered frames, normal playback timing and regression tests. Preserve concurrent Party actions, dock edits and drafts.

## Implementation

The previous fade left the outlines of whole ribbons visible over skin and fabric. The renderer now carries width, length and distance from the tip along each curve. It separates nearby fibres at different lengths and blends them into larger groups as they get smaller on screen. The curves bend at staggered points. Long fringe leaves one ear visible with a short lock in front and the longer hair passing behind the shoulder.

Both renderers use the same damped springs for turns and steps. Each free section responds according to its length and distance from the root. The fitted mesh also blends hanging hair toward the torso near the collar. The scalp, ties and close cuts stay anchored. Reduced motion turns off secondary hair movement. Hair remains made of guided ribbons, so very close views can still reveal groups of strands.

## Verification

2026-12-19 19:34 UTC. The local production build and 13 test runs passed. BrowserBear compared the same pose and timestamp with and without motion. All 16 movable styles responded to a turn, Head bob, Sway and Bounce. Bald, Buzz and Low fade stayed still. There were no hair rebuilds during movement. All eight fallback shapes passed. Run `node scripts/people-hair-motion-test.mjs 4173` on a local preview, then repeat with `--fallback`. The test needs a build with the Party actions.

- Reviewed all 19 settings from front and back, with hats, and across all 22 portraits. Long fringe used 79,968 triangles under the 80,000 limit. Refreshed the picker.
- Checked settling and reversals at 20–120 fps, 225 neck and shoulder combinations, 167 comparisons across 56 controls, portrait links, speech, simulated face tracking, mouth views and expressions.
- Measured two 180-frame Bounce runs per build on the Mac. Both builds had a median interval of 8.3 ms at 780 × 1340 pixels. A physical iPhone remains untested.
- Saved the matching close-ups, 19-cut sheet, portrait sheet and 344-frame recording in `../broski-3d-site-shots/2026-12-19-hair-detail/` relative to the project root.

## References

Reviewed the user's temple and collar close-ups alongside [Sam V2](https://github.com/CharlieDreemur/Anyone3D/releases/tag/sam-showcase-v2) for multi-angle review, [HairFlow-NPR](https://github.com/silkkk0812-ops/HairFlow-NPR) for highlight direction, [Humanoit](https://github.com/azakhary/humanoit/blob/577032eaa47d7a0e7d3e17f314a07f1b88553ba8/src/hair-studio/locks/portrait-strands.js#L65-L104) for strands following a curve and [mesh-2-hair](https://github.com/vibegameengine/mesh-2-hair) for inertia and contact. No external code or assets were imported.
