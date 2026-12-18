# People on phones and desktop

2026-12-18 15:50 UTC

## Goal

Keep a way back to the normal camera even after a close crop, spin, browser zoom or hidden controls. Let a second tap clear the active mood on every surface. Keep the mobile panel headings and choices legible. Compare the live People face to the supplied references, including speech, glasses and hair in motion.

## Approach

Check the existing WebGL renderer, source assets, motion and previous experiments before considering a replacement. Review Anyone3D, GNM and the linked demos without executing third-party projects. Improve the parts that work within phone and desktop limits. Preserve links and editable looks where possible.

## Verification

Exercise actual browser controls, narrow and landscape sizes, a close-up and reset, repeated mood selection and head motion. Compare matching portraits and speech frames with the last verified release. Check types, geometry, build, browser tests and WebGL errors. Document limitations and release state.

## Phone tilt

2026-12-18 15:58 UTC. Add an optional phone motion control across styles. Ask for access on a direct tap, center on the current pose, smooth sensor movement and handle rotation or an unavailable sensor. Keep movement local. Test simulated input and recovery without assuming physical iPhone results.

## Portrait presets

2026-12-18 16:02 UTC. Use the supplied photos for styling cues in new editable, original People portraits. Include several face shapes, ages, lip and skin tones, natural parting, waves, silver hair and eyewear. Compare their moods at phone and desktop sizes. Keep existing looks and share links usable.

## Expressions and speech

2026-12-18 16:13 UTC. Add original close-cropped, curly and bearded faces based on the later styling references. Keep the upper teeth planted, improve lower teeth, tongue, lip seals and rounding, and offer adjustable articulation, lip finish, enamel brightness and a silent speech preview. Include the Copy face path in checks for pursed lips and open vowels. Show the starting looks visually in Edit People and keep them editable.

## Decisions and evidence

2026-12-18 16:24 UTC. Keep the editable WebGL head and existing links. All changes run on the client. The portraits are original presets. The reference photos never ship with them.

- [GNM](https://github.com/google/GNM) and [Avatar Lab](https://github.com/google/xrblocks/blob/main/samples/avatar_lab/gnm/README.md) separate head pose from expression. In Copy face, compensate for yaw and pitch in the measured inner lip gap before smoothing it. Combine that aperture with the tracked pucker and funnel weights. A kiss stays closed and a rounded vowel can open. No additional model, camera permission or network request is needed for this change.
- Use the multi-angle checks from [Anyone3D fitting](https://github.com/CharlieDreemur/Anyone3D/blob/main/references/fitting.md) to compare the same face at rest, smiling and opening the jaw. [Pavel’s comparison](https://x.com/ptb_games/status/2133936329981382879) guided the close inspection of hair, lids and skin. Keep the hair attached at the roots and drive the ends with delayed movement during a camera orbit.
- [Shikhar’s example](https://x.com/xikhar/status/2133849848478847445) sets a target for expression quality. It does not establish phone performance. [Epic Pixel Streaming](https://dev.epicgames.com/documentation/en-us/unreal-engine/pixel-streaming-in-unreal-engine) would require a machine running Unreal for the stream. Keep local editing and rendering. No sandbox, paid generation or Meta API was used.
- The lip and tooth detail is still a projection inside the mouth. Steep profiles and very close hairlines can reveal the approximation. Photographic parity with the references is unproven.

## Release checks

2026-12-18 16:24 UTC. Published static release 7a7851be-3f42-4fc2-998b-d43311acdd24 to secret-bass-765. Verified SHA-256 for 26 files and three entry URLs. The previous release is archived separately. No backend changes.

- TypeScript passed for the app and Convex. The build, 131 voice phrases, 315 frame and portrait fits, 225 shoulder and neck combinations, hair geometry and spin tests passed.
- BrowserBear passed 182 desktop, 194 phone layout, 106 studio and 414 emote and camera checks. Verified all 20 portrait links, 12 skin tones and Visor. The live mobile layout showed all 20 portraits. A second Startled tap cleared the mood. Reset view restored Darius from the mouth crop to Full without changing the portrait.
- All 80 live speech cases passed using simulated playback. Closed consonants sealed, the jaw relaxed in gaps and the three articulation strengths were distinct. Simulated camera input distinguished closed pucker, open vowel and a one-sided smile at 15, 30 and 60 fps. Simulated orientation passed 42 checks across eight looks. Real camera, device motion and Safari pinch behavior still need a physical iPhone check.
