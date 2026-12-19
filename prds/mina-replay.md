# Compare Mina before and after a change

2026-12-19 07:30 UTC

## Goal

Replay the same ten seconds on two builds. Keep the camera, light, portrait, sound and expressions in sync so a change to hair, skin or speech is easy to see. Keep the comparison out of the visitor’s download.

## Approach

Use BrowserBear to run the existing WebGL renderer at fixed 50 ms steps. Show both profiles, a blink, a speaking smile, a brow raise and a squint before resting. Use the bundled introduction and its audio levels for speech. Save paired frames and a labeled video with one audio track. Avoid camera, microphone and voice service requests.

## Release checks

Compare a build to itself first. Review the same frames on the current production build and the revised bob. Verify the local regression suites, archive the previous production files and compare the uploaded build to the tested files. The timed replay checks appearance. Measure real-time rendering separately.

## Repeat the comparison

From the repository root with Node 24, BrowserBear and FFmpeg installed, save each build in its own directory. Use the same environment settings for both builds. Change one thing between builds.

```sh
study=$(mktemp -d)
npm run build -- --outDir "$study/before"
# Apply one change, then capture the result.
npm run build -- --outDir "$study/after"
node scripts/mina-replay.mjs "$study/before" "$study/after" "$study/take"
```

Review `take/mina.mp4` and compare the numbered WebP files and `poses.json` on each side. For the next change use the last build as the new baseline and choose a fresh output directory. Pass the same build twice to check reproducibility. The script uses BrowserBear’s agent profile and closes its tabs.

## Bob comparison

2026-12-19 07:37 UTC

The same build produced identical frames in all 200 pairs. With the new haircut, all 200 pairs changed while the pose logs matched to six decimal places. The locks clear more of Mina’s jaw at 1.95 and 4.40 seconds. The fringe sweeps sideways above her eyes during the smile at 5.80 seconds. Both builds drew 50,184 hair triangles with zero mesh rebuilds. The 20 fps export uses estimated mouth cues and the bundled voice track. See [the sustained turn test](mina-bob.md) for real-time performance.

## Production verification

2026-12-19 07:40 UTC

Static release `4844c6c2` shipped the Bob cut and portrait picker from `50b024e`. The replay stays in the development scripts. All 33 production files and 19 entry URLs matched the tested build. BrowserBear captured Mina again from the production link. All 200 WebP frames and the pose log matched the local result exactly.

The local checks covered 434 interface and voice cases, 199 hands-free and panel cases, 560 Emote checks, 126 zoom checks and 164 rendered comparisons across 55 editor settings. Live checks covered all 21 portrait links, 12 skin tones, 84 speech views and 90 expression and release cases. Phone layouts, tracking and microphone input were simulated. The release left the backend unchanged.
