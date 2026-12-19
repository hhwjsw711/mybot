# Mina’s bob in motion

2026-12-19 06:31 UTC

## Goal

Keep the cheeks and jaw visible through turns and speech. Apply the second guide revision from study #51 to the existing Bob cut. Mina and Robin share it. Preserve their saved links, the roots, lighting and strand count.

## Approach

Adjust the existing control points before fitting the ribbons to the skull. Sweep the fringe and shorten the locks beside the chin. Keep the motion shader and the other cuts unchanged. Refresh the portrait picker.

## Verification

Compare both sides against the study, test a sustained orbit with simulated facial input, and check the hair settles. Exercise both Copy face modes and play a clip made with the local recorder. Report desktop measurements separately from physical device coverage. Run these checks locally before release.

## Local results

2026-12-19 06:34 UTC

- Across three head widths, the bob matched the study geometry exactly and kept all original roots. Eight other loose cuts matched their previous geometry. The picker contains 21 refreshed portraits.
- Desktop Chrome rendered 4,639 frames over 60 seconds at 2560 × 1626 with four samples per pixel. The camera swept between both profiles 15 times while simulated tracking drove blinks, jaw movement and head turns. Average throughput was 77.3 fps. The 95th percentile frame interval was 16.7 ms and the longest was 32 ms. Hair settled during a two-second hold. The renderer reported 50,184 hair triangles, zero rebuilds and no WebGL errors.
- Copy face passed 26 poses on Mina and 21 on Robin. Both tracking modes received simulated inputs. MediaPipe also read Mina’s rendered face for neutral, two sideways kisses, a pout and a jaw shift.
- The app recorded a 5.73-second 1280 × 814 MP4 with H.264 video, AAC audio and captions. The test supplied the bundled demo introduction in place of a live voice request. Chrome played all 169 frames with zero dropped frames.
- The production build, TypeScript, hair, lip motion and People movement checks passed. No physical camera or iPhone was used. The [subsequent replay and release](mina-replay.md) cover the production version.
