# Visi controls

2026-12-21 08:43 UTC

Release the Look and Stage tools changes. Retire Material breakdown and its guide, preserving the source for later. Keep Studio light and portrait editing.

Use the shared mood and assistant state for Visi. Keep Visi’s extra expressions and colour options. Show activity as feedback. Silent accent previews must yield to motion, camera, calls, speech and assistant states. Saved characters must never resume a past activity. Validate the desktop and phone controls, sharing and production files.

## Release 18b9fbf7

2026-12-21 08:50 UTC

The 67 files and two entry routes matched mybot.wtf. BrowserBear passed 75 Visi checks at 320, 390 and 1280 px locally and live. Calls and chat used simulated session classes. People opened Studio light and Customize your bot. Both clipboard fallbacks worked.

The local embed test restored the chroma background after Sila intentionally turned it off. All 11 variants passed. The 522 phone and 156 desktop mood and action checks passed across separate runs. The desktop pinch timing check needed a rerun at its original tolerance.

The original Material breakdown controls and guide are preserved in commit `fd2bfbb`. The screenshots remain under public/docs/img for restoration and were excluded from the deployed build.

## Visi link placement

2026-12-21 09:31 UTC

Release `af57e9a2` moves Copy look link below Saved characters for Visi. Switching to Clay returns it to the style picker. The standalone GitHub build passed 84 checks across three desktop and phone widths.
