# Admin dashboard

2026-12-21 05:36 UTC

Wayne can check a spike from his phone, see how much of today's voice or search allowance remains and jump to the exact setting. Keep the editor as the default at /admin. Open /admin#dashboard behind the same sign-in and preserve unsaved edits across both views.

## Design

Use the compact summary and aligned breakdowns of [UI Arc’s metrics screen](https://uiarc.dev/components/screens/metrics-dashboard). Use one shared date column across page loads, chat, recordings, voice replies, minutes, spoken characters, Gemini reservations and Firecrawl credits. A tap or keyboard selection reads the same UTC day across all eight plots. Compare daily counts with bars and consumption with lines. Give each row its own scale. Keep gaps in unrecorded traffic.

Use the face icon's blue and the editor's graphite, slate, mist and paper tones. Reserve the existing amber and red for warnings that also have text. Use Figtree regular and bold at 14, 16, 22 and 32 px, tabular figures and a 4 px spacing unit. Replace individual chart cards with aligned rows, independent filters with one date selector and floating actions with a fixed place for today's limits. Separate the two areas by surface and spacing.

## Checks

Keep today's five limits, blocked requests and current provider balances independent of the selected day. Distinguish valid draft limits from saved ones. Reuse the signed-in seven-day query and balance check. No extra data collection, schema changes or billing actions. Test phone and desktop, keyboard, missing data, warnings, draft recovery, refresh, sign-out and navigation.

## Local verification

2026-12-21 05:44 UTC. BrowserBear passed 13 checks per layout at widths of 320, 375, 390, 521, 721, 768, 844, 1024, 1280 and 1440 px with the light or dark palette. The checks included day changes by keyboard and chart tap, UTC rollover, missing traffic, disabled limits, provider blocks, exact threshold warnings and round trips to the editor. At 1280 × 813 all eight charts fit on screen.

An isolated Convex instance verified sign-in at the dashboard link, draft limits and messages across refresh, a saved limit after reload, browser Back, unavailable provider balances and sign-out cleanup. Both TypeScript checks, the admin and service test suites and a production build passed. The offline preview uses a Dec 21 aggregate snapshot and keeps edits in memory. Production is unchanged.

## Production release plan

2026-12-21 05:51 UTC. Wayne approved publishing the dashboard and saving its patterns for future admin screens. Start from the live mobile film release, ship only the admin frontend and compare every published file. Confirm both entry points respect sign-in, exercise navigation with a signed-in test account and keep production settings unchanged. Record the reusable decisions in `.interface-design/system.md`.

## Production verification

2026-12-21 05:55 UTC. Static release `dc63e660-efdf-49ca-a29a-4c7619b6434d` changed only the admin HTML, JavaScript and CSS from release `5a1a11ba`. All 77 files and the two routes matched the build. The [dashboard](https://mybot.wtf/admin#dashboard) and [editor](https://mybot.wtf/admin) both required sign-in. Signed-out requests for usage and provider balances failed as expected. No backend, settings or billing changes were made.

The production browser had no authenticated session. For signed-in testing, BrowserBear used a copy of the seven live admin assets with only the backend URL changed to an isolated Convex instance. Fifteen checks passed across both views, including day selection, refresh, the shared 12,000-message limit, the editor, shortcuts, browser Back, draft recovery and sign-out. A signed-in check against live account data remains open.

The [admin design patterns](../.interface-design/system.md) are linked from the project design guide and file index.

## Home link

2026-12-21 06:25 UTC. Static release `f44d07b5-d22e-454a-a085-f30266407a2d` added Home to the shared admin navigation. Only the admin HTML, CSS and JavaScript changed. All 77 published files plus `/` and `/admin` matched the build.

Both live admin URLs required sign-in. BrowserBear followed each page’s Home link programmatically and confirmed it landed on `https://mybot.wtf/`. With an isolated signed-in account and the same build pointed at local Convex, the visible Home link opened the app from Dashboard and Usage and limits. Each view kept its own active label and the link had a 44 px target.

## Missing bars

2026-12-22 01:55 UTC. Production rows were intact, but the live dashboard drew no bars and put every dot at the same height. The `/admin` content security policy blocks `style` attributes in HTML strings, and the chart set each `--height` that way. Earlier previews ran without the policy. Heights are now set through the DOM and the policy is unchanged.

BrowserBear loaded the old and new code under the policy from `convex/http.ts` with production totals. The old code reproduced the fault. The new code drew all eight charts, and picking Dec 20 showed that day's totals. `scripts/admin-test.mjs` now fails if an admin file contains a `style` attribute.

2026-12-22 06:42 UTC. Live in static release `b5e95d12-6c46-40b4-b6a5-883853ab3dcb`. Only the admin HTML and JavaScript changed from `146a6b7a`. All 67 files plus `/` and `/admin` matched the build. The signed-in live dashboard was not opened.
