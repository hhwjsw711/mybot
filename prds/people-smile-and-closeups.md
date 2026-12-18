# People smile and close-up correction

2026-12-18 16:28 UTC

## Problem

The iPhone Smile emote on the copper bob with glasses has pointed black gaps beside a flat band of teeth. A closed kiss and rounded vowel also need more natural lip contours. The phone camera stops before the user can inspect fine details.

## Plan

Reproduce the emote and inspect lip geometry, enamel, lighting and tracking together. Improve the relaxed smile, tune closed and open rounded lips and let the user control how much teeth show when smiling. Preserve speech, existing looks and links. Allow a closer inspection with a reliable return to Full.

## Check

Compare matching views of the reported portrait before and after, then exercise light and dark skin, facial hair, front and angled poses, tracked expressions and speech. Verify the real controls at mobile and desktop sizes and check type safety, browser output and the release.

## Full face check

2026-12-18 16:33 UTC. Check the editor against rendered changes, all ten moods and facial gestures, tracking, yaw, blinks, gaze, jaw articulation and speech. Include older faces, glasses and facial hair. Fix features that have no effect or visibly interfere with another adjustment.

## Outcome

2026-12-18 17:14 UTC. The upper lip's unpigmented inner edge stayed down when the red part lifted. Both now follow the same smile. At a fixed 350 px render height, the dark edge above the front teeth dropped from 9–11 px to at most 4 px on Nola. The same browser test rejects the old mesh movement. Closed hides the teeth in a smile, Natural is the default for existing links, and Broad opens further. Speech and Copy face still drive their own jaw motion.

Copy face uses the gap perpendicular to the line between the mouth corners, adjusted for head pose. A measured closed mouth is distinct from a missing measurement. The People camera magnifies the projection around the pinch or cursor so a close look stays outside the mesh.

Checked 20 broad smiles and ten moods visually. Browser tests covered 50 editor settings, 12 skin tones, 80 portrait and camera combinations, plus 14 synthetic poses fed through the camera callback. Physical iPhone camera and pinch testing remains separate.
