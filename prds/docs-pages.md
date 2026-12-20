# Docs pages

2026-12-20 18:55 UTC

## Problem

The guide lived in a modal over the avatar. A section had no address of its own beyond a fragment, the modal was cramped on phones and there was no room for screenshots. Material breakdown had two sentences.

## What changed

- `src/about.html` is still the one source. Each top-level section is now a page: `/docs.html`, then `/docs/layers.html`, `backgrounds.html`, `camera-voice.html`, `share.html`, `own.html` and `credits.html`.
- `scripts/about-docs.ts` wraps each section in a page and builds `about.md` from the same sections. `llms.txt` lists every page.
- The info button on desktop, the book icon in Edit and Docs under More open `/docs.html`. During a call or chat they open a new tab so the session keeps running.
- Back on a docs page returns to the address you left, including a portrait link.
- Old links forward: `/#about`, `/#docs`, `/#credits`, `/#sources`, `/#share`, `/#costs`, the `ab-` section ids and the `&guide=` form after a portrait link. `/docs` forwards to `/docs.html`.
- Copy look link and Copy embed code moved to Edit → Settings → Share, because they need the live avatar.
- A new Layers page covers Material breakdown: opening it, the seven views, Parts on other styles, and nine screenshots in `public/docs/img/`.

## Layout

- Desktop: page list on the left, one column of text on the right.
- Phones: a sticky menu shows the current page and its place, such as 2 of 7. Tap it to pick another page. Every page ends with previous and next links.
- The page list opens with a small script. Without scripts the previous and next links still work.

## Why .html addresses

Static hosting serves the app for any address without an extension. `/docs/layers` would load the avatar, so pages keep `.html`.

## Checked

- Seven pages at 390 px and 1280 px: no sideways scroll, all nine images load, every internal link answers, tap targets are 44 px or taller.
- The book icon opens the docs and Back returns to `/?style=clay`.
- Eight old links, including `#costs` with a portrait fragment, land on the right page. `#memory` still opens Memory.
- Both share buttons with a stubbed clipboard, plus the manual copy box when the clipboard is refused.
- `tsc --noEmit` and `vite build`.

## Not checked

- The live site. `/docs` forwarding depends on the host answering with the app.
- A physical phone.
- Older scripts that open the About modal (`v61-test.mjs` and earlier) now fail on those steps.
