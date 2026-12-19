# About modal

## Problem

The home page had an About section and a footer below the stage, so the page scrolled past the avatar. Credits and sources appeared three times: in Panel → Settings, in About and in the footer. Resources and Licenses repeated some of the same links.

## What changed

- One modal, `#about`, holds the guide, backgrounds, camera and voice, sharing, costs, running your own copy, and credits and sources.
- Nothing renders below the stage. The page height equals the window height.
- A small info button sits at the bottom right on desktop. It opens Panel → Settings, then the modal.
- On phones the info button is hidden. About is under More and in Panel → Settings.
- The Visi and Joe Blau notes and the "Site built with Grok Bot and Convex" line moved from the panel and footer into the Credits and sources section.
- Resources and Licenses were folded into the single list in `src/sources.html`.
- `/#share` and `/#costs` open the modal at that section.

## Layout

- Desktop: section list on the left, one readable column on the right, 16px text.
- Phones: full-screen sheet with the sections as a scrolling row of chips.

## Keeping it current

Add new features to `src/about.html` and new links or credits to `src/sources.html`. `vite.config.ts` injects both into `index.html`, so there is one copy of each. Add a nav link in `.ab-nav` when you add a section.

## Checked

- Desktop Chrome at 1280 × 813: the info button opens the panel on Settings and the modal. Section jumps land on the heading and highlight the right nav item. The document does not scroll.
- Phone-sized frame at 390 × 780: the info button is hidden, More → About opens the full-screen modal, text does not overflow sideways.
- `/#costs` opens the modal with the cost estimate expanded.
- `tsc --noEmit` and `vite build` pass.

## Not checked

- A physical iPhone.
- The full browser regression suite.
