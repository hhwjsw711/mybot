# Mobile editor labels

2026-12-21 18:34 UTC

In Look, Customize your bot shows slider values without their names on iPhone. Large gaps separate the tracks. Keep each name and value together above its slider, with readable endpoints below. Preserve the portrait, dock, scroll area and saved looks.

Check all People categories and the other Edit tabs for missing text, clipping, unreachable controls and errors at narrow and wide phone sizes. Check landscape and desktop for regressions. Use BrowserBear and build locally.

## Local verification

2026-12-21 18:38 UTC

A shared CSS selector applied Visi’s section margins to People rows, labels and endpoints. Labels inherited the old white text from the dark editor. People now uses the panel text colors and keeps values on the same line as their names. Editor sliders have a 44 px touch area. The Style control drops its decorative icon when it would crowd Customize your bot.

BrowserBear checked all 38 sliders across five layouts from 320 to 1280 px. Separate full-window checks covered all six Edit tabs, including For agents, which the app hides in embedded views. All 38 values responded to input. The build, 84 Visi checks and Call and Duo checks at eight widths passed.

## Production verification

2026-12-21 18:48 UTC

Static release `146a6b7a` is live on mybot.wtf. The isolated baseline matched 69 production URLs before upload. The release changed only editor styles and asset references. All 69 URLs matched the new build after upload.

BrowserBear verified 38 People sliders at 320, 390, 440, 844 and 1280 px. All six Edit tabs opened at 320, 440 and 844 px. The Brow depth readout followed keyboard input from 50 to 51 and back. All 84 Visi checks passed. These were Chrome checks.

2026-12-21 22:31 UTC

Wayne confirmed in Safari on his iPhone that names and values stay aligned while dragging a slider in Customize your bot.
