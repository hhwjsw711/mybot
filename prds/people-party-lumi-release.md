# People, Party and Lumi release

2026-12-19 19:40 UTC

Ship the updated People hair, 22 portrait previews, Head bob, Sway and Bounce together with the saved Lumi style and Flat finish for Gloss. Keep Feelings as the default. Keep the existing live guide layout, credits and font. Leave the separate About, Figtree, dock, design and SDK work local.

Start from GitHub main and adapt the saved Lumi change to that page. Check both action lists, tap to spin, motion on all hair settings, reduced motion, style order, older Flat links, portrait links and the embed. Use an isolated production build. Publish only static assets to secret-bass-765 and compare every delivered file with the build. Confirm the live UI and health endpoint.

## Candidate checks

2026-12-19 19:46 UTC. Started from GitHub main e73c62c. Adapted 61411e9 to the live guide and added Party actions to the same two lists as Spin. All 33 files and the 19 original entry URLs matched production before release.

Ran the production build and the People, fallback, expression and speech suites. All 19 hair settings and eight fallback cuts passed with and without secondary motion. The two viewport tests exercised 54 combinations of style and move, switching, stopping, Spin, Lumi settings and Gloss finishes. A BrowserBear click on the head triggered one turn. Also checked the Flat, Joystick, Gloss, Orb and Lumi links, and rendered People, Flat and Lumi embeds. A real iPhone and its camera were outside these tests.

## Production verification

2026-12-19 19:53 UTC. [Static release 3b8840f1](https://secret-bass-765.convex.site/?style=person) includes Lumi and the Gloss finish from 3df6831 and the People and Party update from 4abf350. The backend was unchanged. The health endpoint returned success. All 33 built files and 31 page and embed URLs matched production byte for byte.

BrowserBear verified 27 Party combinations at each of 390 and 1280 pixels, including switching and stopping. A click on [Lumi](https://secret-bass-765.convex.site/?style=lumi) spun the head once and settled facing front. Gloss, Flat, Joystick, Orb and Lumi links opened correctly. People, Lumi and Flat embeds rendered without WebGL errors.

All 344 frames of the fixed-clock turn and dance replay matched the production build. Random blinking was held for this comparison. On the live site, 19 hair settings and eight fallback shapes passed motion and reduced-motion checks. Also checked 22 portraits and links, 88 speech views and mouth rendering across 12 skin tones. Phone checks used a browser viewport on the Mac.
