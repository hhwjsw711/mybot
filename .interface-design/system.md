# mybot.wtf admin screens

Use these patterns for signed-in admin tools. The public avatar editor follows [DESIGN.md](../DESIGN.md).

## What the admin needs to see

Make it easy to answer three questions on a phone or laptop. Which activity changed, how close is the site to its limit today, and where can I change that limit? Keep the chart, unit, exact reading and route to the relevant control together.

## Visual system

- Use the self-hosted Figtree family at 400 and 700. Set tabular figures. Use 14 px for dates and secondary labels, 16 px for controls, 22 px for section headings and readings, and 32 px for the dashboard title. Let long labels wrap.
- Reuse the light and dark tokens in [admin.css](../src/admin.css). Use `--paper` for the canvas, `--fill` for related controls and the limits panel, `--ink` for readings and `--copy` for context. Use `--blue` for actions and selection with `--tint` behind the selected day.
- Use a 4 px spacing unit. Leave 8 px between a control and its label, 12 to 16 px within a group and 24 to 36 px between groups. Align related rows on a common grid. Use a shift in surface color to give the limits panel depth. Keep the plots on one continuous surface.
- Give active navigation an 8 px radius, controls 12 px and the limits panel 16 px. Use visible labels with icons, a 2 px focus ring and touch targets of at least 44 × 44 px.

## Navigation and layout

- Place Home first in the signed-in navigation. It opens the main app at `/`. Only the active admin view gets the current-page indicator.

- Keep Usage and limits at `/admin` and Dashboard at `/admin#dashboard`. Use ordinary links with `aria-current="page"`. Keep the same signed-in session, editor and unsaved values when switching. Respect deep links and browser Back.
- Center the dashboard at up to 1280 px wide. Place the trend rows on the left and the current limits and balances on the right. Start with a 180 px label column and a 36 px gap between sections.
- At 1000 px or less, place limits below the plots. At 720 px or less, give navigation its own row and stack the limits. At 520 px or less, put each label and number above its plot. Keep seven dates visible without horizontal scrolling.

## Charts and limits

- Align every series to the same seven UTC dates. Keep date buttons visible while scrolling. A tap on a plot, a date button or the arrow keys selects one day across all rows. Expose the pressed state and selected date to assistive technology. Follow today through midnight unless the admin selected a specific day.
- Use bars for counts and lines for continuous consumption. Use a 68 px plot row with up to 48 px of data height. Scale each row to its peak and show the selected value as text. Distinguish unrecorded days from zero. Leave a gap and show “No data” when the reading is missing.
- Keep today's meter separate from the selected historical day. Show amount, daily limit and percent with a link to the exact input. Label unsaved previews “Draft”. Show “Off” for a disabled limit and “No key” when it requires an unconfigured provider.
- Pair `--near` with a written warning at 80% and `--full` with a limit-reached message at 100%. Show blocked requests with the service, count, latest UTC time and a recovery action. Keep plan balances and check times separate from site allowances. A site edit cannot raise a provider plan.
- Share one data load across views. Preserve drafts during refresh, report errors where the admin is working and clear readings and drafts on sign-out. Keep credentials and raw provider errors out of the UI.

## Before shipping

Check both routes, keyboard navigation, the narrowest phone layout, desktop, light and dark colors, missing readings, disabled services, threshold warnings and the UTC date change. Exercise edits through refresh, save, discard and sign-out in an isolated account. See the [dashboard verification notes](../prds/admin-dashboard.md).
