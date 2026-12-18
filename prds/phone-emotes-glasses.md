# Phone Emotes and People glasses
2026-12-18 09:10 UTC

## Goal
Fix the layout in the two mobile captures. Keep the portrait clear of Safari chrome and the dock, keep the mobile panel usable without clipped emote choices and preserve the original controls and reachable footer. Check the quick and expanded tray. Fit glasses to the moving realistic face so the brow, forehead and eyes stay clear of the frame when Angry. Keep the expression readable, the head angle natural and the selected mood intact on release.

## Checks
Compare the same orange bob, dark glasses and black top in calm and angry poses. Inspect the front and both sides, with and without glasses. Test portrait and landscape layouts, small screens, tap targets, scrolling and the transition between quick and expanded emotes. Run BrowserBear with the agent profile, TypeScript and regression checks and verify release files if shipped.

## Outcome
2026-12-18 09:23 UTC. Shipped static release 7eee8075. Mobile More shows one group of ten buttons at a time. Opening a tool keeps the stage within the dynamic viewport, with the footer available after dismissal. The realistic pose uses a smaller chin tuck and narrows the lids while allowing the joystick to take over. Frames sit ahead of the brow and fit each head at the temples.

BrowserBear verified the previous and published builds at 430 × 823 with the same portrait and scroll attempt. Only the previous build scrolled 117 pixels and cut the top off the portrait. Checked eight phone sizes and simulated safe areas in Chrome. Physical Safari remains unverified. Comparison and release files are in ../broski-3d-site-shots/2026-12-18-phone-fit.
