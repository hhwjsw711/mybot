# People during speech

2026-12-17 23:40 UTC

Wayne asked what the [Humanoit post](https://x.com/samsom32450/status/2133644258863456284) offers Emily and to ship the latest features. Compare the workspace with production before releasing. Keep saved looks and all seven avatars working.

## Scope

Humanoit checks expressions on the same head that the artist edits. Apply that check to People with and without facial hair. The loose hair taper from the earlier comparison is already in 80e6e07c. Check the remaining Copy face jaw experiment against recorded speech, including the final mouth opening on the avatar. Check movement at different frame rates, calibration and tracking gaps. Avoid changes to voice playback and other styles. No new external runtime, models or assets.

## Verification

Check the TypeScript build, existing controls, looks, hair, mouth and jaw. Compare against the last release. Publish the tested site to secret-bass-765 and verify the served files, entry pages and live behavior. Keep the previous static files for rollback.

## Findings and release

2026-12-17 23:50 UTC. Reviewed [Humanoit’s editing workflow](https://github.com/azakhary/humanoit/tree/577032eaa47d7a0e7d3e17f314a07f1b88553ba8#your-first-character), [how it selects visible strands](https://github.com/azakhary/humanoit/blob/577032eaa47d7a0e7d3e17f314a07f1b88553ba8/src/hair-studio/locks/portrait-strands.js#L15-L72) and its [asset terms](https://github.com/azakhary/humanoit/blob/577032eaa47d7a0e7d3e17f314a07f1b88553ba8/LICENSES.md). It runs with a local desktop companion. Emily keeps its existing browser renderer. No Humanoit software was run or bundled.

The calibrated jaw already combines lip separation with jaw movement. The generic mouth amplified and eased the same signal a second time. People now uses the calibrated input directly when available. The earlier jaw trial from [mobile-talk-and-look.md](mobile-talk-and-look.md) smooths small midrange changes between consecutive camera frames. Fast changes, closures, wide openings and gaps of 100 ms or more bypass the extra smoothing. Generic tracking remains available without a calibrated reading.

Used the app's MediaPipe version to extract mouth readings locally from four [SPECTRE LRS3 samples](https://github.com/filby89/spectre/tree/master/samples/LRS3). The detector returned 153 usable frames out of 158. Replayed the measurements with neutral calibration on Mina and Andre in Chrome. For the same 22 frames where calibrated opening was at most 10%, the rendered jaw exceeded 25% on 11 frames per portrait before the change and zero afterward. Both reached full opening. The live and preview measurements matched exactly. The clips and measurements are outside the shipped files.

Published static build `2176a970-938d-4aed-a351-da4168b2531d` to [Emily 3D](https://secret-bass-765.convex.site/?style=person). No backend changes. Passed the type check, hair and motion tests, 178 desktop and 190 phone-layout browser checks. The first phone tab closed during the suite and the complete phone rerun passed. All 19 files and both entry pages matched the staged build twice. Production passed 12 skin tones at both angles, 11 portrait links and 13 hair choices in motion. Physical webcam and iPhone performance remain untested.

See Threadbear Print `pg_copy_face_closing_the_lips` and `../broski-3d-site-shots/2026-12-17-2176a970/` for the matched screenshots and release evidence. The previous files are in `../broski-3d-site-shots/2026-12-17-80e6e07c/release/`.
