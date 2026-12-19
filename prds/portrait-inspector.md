# Portrait inspector

2026-12-19 19:29 UTC

Wayne selected A from the five Avatar studies. Define the shared design system in `DESIGN.md` and make a visual reference from the approved desktop and phone views. Keep this pass separate from the app, the avatar renderers and the Lumi branch.

Use the light inspector, named portraits, compact moods and matching dock. Specify how the controls behave in the phone sheet, in short landscape, and when About or the editor opens. Account for the current Talk states and the three Party moves.

Check the design tokens against the selected prototype, lint the guide and verify its token export. Review desktop and phone examples for a visible face, reachable controls and readable type. Leave physical device verification for the app rollout.

## Applying the decision

[DESIGN.md](../DESIGN.md) governs new controls. It replaces the color, type and button treatments in [Pick A v2](pick-a-v2.md). Keep that design's existing input behavior. The selected study opens on Mina to demonstrate the portrait picker. New sessions still start in Feelings.

| Viewport | Panel and stage | Dock and About |
| --- | --- | --- |
| From 900 px | Inset the panel 16 px on the top, right and bottom. Reserve 424 px for the panel and its margins. | Center the dock in the remaining stage. Cap About at the dimensions in the guide, allowing 28 px on each side and 32 px above and below. |
| 710–899 px wide up to 500 px high, or 540–709 px wide up to 439 px high | Use the landscape panel with a 12 px inset. Reserve 334 px. | Use the compact dock at the left. Wrap its buttons below 662 px so each remains easy to tap. |
| Other widths below 900 px | Center a bottom sheet up to 620 px wide. Reduce horizontal padding to 12 px at 360 px and below. | Float the compact dock 12 px above the bottom safe area. Leave 88 px plus the safe area after the last row. About takes the viewport. |

For the sheet, use the dynamic viewport height. Expanded leaves the larger of 180 px and 25% for the face. Middle shows 64% of the height, capped at 540 px. Peek shows 218 px. Clamp both smaller stops to the expanded height. At 375 × 812 the middle stop shows 520 px of the sheet. On shorter phones let the body scroll before shrinking targets.

Use the approved 52 px dock buttons in place of the current 50 px buttons. Keep the existing icon-over-label arrangement and the neutral idle mic. Give touch controls a 44 px target. Use a contrasting 2 px keyboard outline on light and dark fills. Preserve inline mode labels and the live mic waveform.

## App integration checks

- Keep the actual controls in `index.html`, `src/studio.ts` and `src/main.ts`. Share pressed state, focus, camera status and microphone handlers between layouts. Frame the stage through the existing side inset and head region calculations.
- Start the People row with Mina, Darius, Inez, Vera and Sam. Start Mood with Calm, Warm, Curious, Delighted, Thinking, Startled, Angry and Bashful. Read totals and subsequent options from the running app. Expand both lists, choose a later item and fold each list. The selection must remain visible.
- Exercise the editor in `src/person-ui.ts`, including saved looks and Undo. Switch tabs, play each Party loop from both places, switch moves, and tap again to stop. Check that cleared moods stay clear and the automatic blink continues.
- Keep the guide in `src/about.html`, sources in `src/sources.html` and navigation in `src/about.ts`. Verify every section, `/#share`, `/#costs`, Escape, return focus and link copying. Keep the text keyboard clear of Type and check camera, audio and sharing on a physical phone.
- Use the approved study for appearance only. Its camera, clipboard and microphone actions are simulations. Retain the app's real handlers.

## Working app

2026-12-19 20:43 UTC

Apply the approved design to the real Edit controls, dock, floating trays and About dialog. Keep the Avatar header and book shortcut, with Edit as the tool name. Preserve current style choices, real device actions and linked portraits. Match the compact five-portrait and eight-mood view with neutral selection cues and a middle-height phone sheet. Check the section selector, keyboard navigation and focus return in About. Run the production build and exercise the local app with the existing desktop and phone controls before delivery.

## Local verification

2026-12-19 21:09 UTC

At 667 × 375 the sheet left 27 px for scrolling. The side panel gives the same controls 263 px. At 568 × 320 the dock wraps beside the panel. At 320 px wide all nine style choices and ten People feature tabs fit without horizontal overflow.

The production build passed. BrowserBear passed 235 interface checks, 110 avatar checks and 130 simulated voice checks at desktop and phone sizes. Checked all 22 portraits, saved looks, four mouth views, all six About sections, keyboard focus return, sharing links and 54 Party loops. Verified the compact mood list separately with the concurrent Cry change. Physical iPhone camera, audio and system sharing remain unverified for the new layout.

## Release plan

2026-12-19 21:16 UTC

Publish the inspector with the About dialog, Figtree and style previews on main. Keep the separate Cry and SDK drafts local. Compare the current site with the previous main build before publishing. Verify the new static files, entry URLs, health, Edit and About navigation, portrait and mood choices, phone sheet and Party controls against the deployed site.

## Live verification

2026-12-19 21:22 UTC

[Commit c2fa929](https://github.com/waynesutton/agent-life/commit/c2fa9290fb289085d118c40a05e4d51bceda577e) shipped to [Avatar](https://secret-bass-765.convex.site/?style=people) in Convex static release fb864b9d. All 40 files and 31 entry URLs matched the tested build byte for byte. The [health endpoint](https://secret-bass-765.convex.site/api/health) returned the expected Avatar response.

BrowserBear checked People at 1280 × 812, 375 × 812, 667 × 375 and 568 × 320, and Feelings at 1280 × 800 and 390 × 844. The dock, Edit tabs, six About sections and keyboard focus return worked at each size. The phone sheet reached all three heights. The short landscape layouts retained 263 px and 208 px of scrolling space. Saved Hana, the folded mood selection, Edit People camera view, Shuffle and Undo worked. The [Share](https://secret-bass-765.convex.site/#share) and [Costs](https://secret-bass-765.convex.site/#costs) links opened their sections.

The live checks covered all 22 portraits and their links, both jaw angles on 12 skin tones, and 54 Party loops across nine styles. Phone layouts ran in Chrome on a Mac. This pass did not exercise a physical iPhone, microphone, camera or native share sheet.
