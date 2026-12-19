# Rename Panel to Edit

2026-12-19 20:35 UTC

Use Edit for the desktop dock button, the same button under More on phones and the editor heading. Align the screen reader labels and guide. Preserve the control IDs, focus behavior, existing page layout and avatar features.

Build from GitHub main so the separate local About and styling changes stay out of this release. Check that Edit opens Settings, the phone sheet expands and collapses, and closing returns focus to the right button. Compare the production files with the tested build, then repeat the controls check on the live site.

## Live verification

2026-12-19 20:37 UTC

[Commit 3048dcf](https://github.com/waynesutton/agent-life/commit/3048dcf98e88b822ef1095c8d56f5a8552c330f5) shipped in Convex static release 4ed77e8b. The only changed build outputs were the main HTML and its JavaScript bundle. All 33 files and 31 entry URLs matched the tested build byte for byte. The [health check](https://secret-bass-765.convex.site/api/health) passed.

In [Feelings](https://secret-bass-765.convex.site/?style=feelings) and [People](https://secret-bass-765.convex.site/?style=people), BrowserBear checked Edit in the desktop dock and More → Edit at phone width. The editor opened, Settings appeared, all three phone sheet sizes had the expected labels and closing returned keyboard focus. The guide used the updated name. The Party regression passed all 54 combinations across nine styles at 390 and 1280 pixels, including checks for switching actions, Lumi controls and Gloss finishes. Both widths ran in Chrome on a Mac.
