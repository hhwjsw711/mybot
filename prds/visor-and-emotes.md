# Visor and momentary emotes

2026-12-18 08:43 UTC

Reproduce the iPhone Angry button remaining pressed after a quick gesture. Make quick emotes release reliably on touch, keyboard, interruption, panel dismissal and focus changes. Keep an explicitly selected mood separate and let the user return to neutral.

Create an optional non-realistic Visor look inspired by the supplied photo. Render a polished curved black face, crown studio reflection, inset lenses and a small luminous tile display on the existing animated head. Keep live motion, mood, gesture and speech feedback, saved looks, sharing, the Feelings default and the other seven styles. Check the dock, selector and editor at desktop and phone widths.

Verify in BrowserBear with the agent profile, run type and regression checks, then compare any shipped static assets with the tested archive.

## Release

2026-12-18 08:57 UTC

The quick Angry button was selecting the lasting mood. It now overlays the current expression for 1.5 seconds and releases on a second tap, a competing gesture or mood, closing Emotes, losing focus, or changing style. An explicit mood choice still lasts. The selected chips stay visible when opening the phone editor.

Visor uses a separate head mesh and two WebGL shaders, loaded on first use. At rest two illuminated tiles sit diagonally. Blinks, moods and gestures animate the tiles. The five bars respond to speech and respect the mouth switch. The look has four light colors and a glass shine slider. The URL is `/?style=visor`.

Published static release `9be9745c-ae2b-4fe0-b403-5bbd6107d4ad` to secret-bass-765. The archive is in `../broski-3d-site-shots/2026-12-18-visor`. All 25 SHA-256 hashes matched production, as did the root, People and Visor links. The previous release is archived in `../broski-3d-site-shots/2026-12-18-people-studio`.

The build and TypeScript checks passed. BrowserBear passed 182 desktop, 194 phone, 106 studio and 76 quick emote checks. Visor pixel tests verified motion, blinking, lights, gloss, speech, mouth visibility and settling on both sizes. All 44 People views, 225 neck and shoulder combinations and 131 voice commands passed. The live site restored Warm after both an early second click and a normal timeout. The mobile tests used a 390 × 844 Chrome frame and simulated touch events. Physical iPhone Safari is unverified.
