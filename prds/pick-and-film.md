# Pick and homepage sound

2026-12-21 06:41 UTC

Make the selected avatar easier to spot in Pick. Keep all nine styles in reach, with the same order, keyboard controls and Edit People shortcut. Compare two treatments in the desktop row and phone grid. Use the existing portrait art, Figtree regular and bold at 12 to 14 px, ink on white and a 4 px spacing scale. Limit emphasis to the selected portrait and leave room for the avatar on stage.

Try to play the homepage film with audio on first visit and replay. If autoplay with sound is denied, retry muted with Sound on available. If both attempts are denied, leave Play ready to start with audio. Preserve an explicit mute. Keep reduced motion, Skip, Close, the Pick hint, direct links and the docs player working.

Check the build, both audio policies, playback after a tap, phone and desktop geometry, keyboard focus and the existing first-visit tests. Keep the changes local for review.

## Selected layout

2026-12-21 06:58 UTC

Wayne chose A for #77. Keep all nine names visible with Edit last. The local build uses one row on desktop and two rows on phones. Each avatar takes one tap to select.

## Release and separate Spotlight trial

2026-12-21 07:10 UTC

Ship layout A and sound on top of the verified Moods and Act release. Preserve the first-visit arrow, Agent Rooms audio and admin access. Check production files, mobile and desktop Pick, audio fallback and replay.

For #78, compare the live layout with an offline Spotlight mockup using the same nine avatars. Test swiping, tapping, keyboard navigation, wraparound, cancellation and reduced motion. Keep the trial out of the release until Wayne decides.

## Verified results

2026-12-21 07:17 UTC

Release `b9c76e8a` passed 96 local film checks. All 77 production files plus `/` and `/admin` matched the release. The live picker showed nine names and Edit at 320, 390 and 1280 px. Chrome required Sound on for direct entry and allowed sound after following the guide replay link. The 75 live Moods and Act checks passed.

The offline [Spotlight](https://animatix.dev/resources/spotlight) trial uses still portraits from the app and a local selection preview. The nine-card carousel supports taps, swipes, dots, arrow keys and a named grid. BrowserBear passed 72 checks including simulated touch gestures and reduced motion. Physical phone performance remains unmeasured.

## GitHub build

2026-12-21 09:23 UTC

Wayne kept layout A and chose the Open Graph image for GitHub. The repo includes `public/og.png`. Without the film, the homepage shows the first-visit Pick hint and the guide links to the live tour. The release build uses the sound-first player when both `too-close` and `too-close-wide` have an MP4 and a WebP poster in `public/demo/`. Keep all four files local to the release machine. A deployment built without them would remove playback from that site.
