# Pick on the first visit

2026-12-21 05:55 UTC

Rename the dock’s Look button to Pick. Keep the avatar picker and Edit → Look tab.

2026-12-21 08:03 UTC

Use a people icon for Pick. For new visitors, open each style’s editor once on direct selection. Preserve quick switching for browsers with an existing saved style. Arrow previews and page loads leave the editor closed.

After the first homepage film ends or closes, point to Pick with the red hand-drawn loop Wayne selected. Start here opens the same picker. X and Escape dismiss the hint and return focus to Pick. Keep the hint out of replays, shared looks, calls, embedded views and return visits.

Check the arrow against the button on phones, in landscape and on desktop. Keep both hint targets at least 44 px, respect reduced motion and leave the dock in place.

## Local verification

2026-12-21 06:01 UTC

The production build passed 91 BrowserBear assertions and nine share card checks. For layout checks, a temporary copy allowed the intro to run in same-origin test frames. Across nine widths from 320 to 1240 px, the arrow landed within 0.25 px of the center of Pick. Both tap targets stayed reachable. No physical phone test or deployment.

## Production verification

2026-12-21 06:28 UTC

Static release `601b18ea` preserved the admin Home link and removed the floating Convex badge. All 77 files, both entry routes and nine share cards matched on mybot.wtf. BrowserBear verified the arrow after Skip and full playback. Pick and Start here both opened nine styles. X and Escape dismissed the arrow. It stayed hidden on reload, film replay and a shared avatar link.


## First selection in production

2026-12-21 08:06 UTC

Release `40255842` matched 77 files and both routes on mybot.wtf. BrowserBear verified the people icon and all nine first selections in desktop Chrome. People opened its portrait editor. Picking People again and picking Clay after a reload kept the editor closed. A browser with a saved style and no first-pick history switched to Visi without opening Edit.
