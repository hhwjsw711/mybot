# Avatar share preview

2026-12-18 18:26 UTC

Use the approved eight-portrait artwork and “Eight 3D styles. Your expressions.” on the site, share cards, README and GitHub. Keep the full 1200 × 630 PNG, link to the live app and preserve repository visibility.

Link all eight styles by the names shown in Look. Preserve earlier links and saved selections. Verify that social and search metadata agree, that crawlers can fetch the production image, and that GitHub renders the image in the README. Check the repository preview separately.

## mybot.wtf launch

2026-12-21 02:00 UTC

Replace the old style count and Avatar title with mybot.wtf. Use the faces and bold lime type from the approved film. Make the name easy to read on a small feed card. Keep the 1200 × 630 image, version the URL by content and align the app, Open Graph, X and guide metadata. Carry the mark into the editor and docs without changing the controls, the character’s voice or the film. Verify the image and metadata from the public URLs, including a crawler request.

## Released

2026-12-21 02:08 UTC

The [share card](https://mybot.wtf/og.png?v=4e2a3315c8) shows Sylvie, angry Visi, Robin, Lumi and Mei. The homepage, Agent Rooms and seven guide pages use the image. The app is mybot.wtf. Avatar still names the speaking character.

1. Agent: After capturing the square film takes, run `node scripts/og.mjs` from the project root to rebuild the PNG with BrowserBear.
2. Agent: Run `npm run build` and `node scripts/social-card-test.mjs dist` to check the HTML, dimensions and image version.
3. Agent: After an approved release, run `node scripts/social-card-test.mjs dist --live` against its production build. This checks public metadata and compares the image with the release file.
