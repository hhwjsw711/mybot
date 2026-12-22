# People smiles

2026-12-22 07:54 UTC

Wayne sent five photos of real smiles beside a close-up of ours. He asked for a better default smile, a second smile and a smirk.

## What the photos show

- A fold runs from the nose to just outside the corner of the mouth.
- The teeth get narrower to the sides, with thin lines between them. Their tips almost touch the lower lip.
- The lower lip is a wide arc. Ours was closer to a V.
- With the lips closed, the corners tuck into the cheek. Ours stretched into thin points.

## What changed

- Teeth have their own widths and tips. The shade between them is a thin line, and the enamel is warmer near the gum.
- The lower lip drops at the sides and rises in the middle. The upper lip thins a little as it stretches.
- The cheek folds from the nose to the corner on each side that smiles. Age makes it deeper.
- The scanned smile had a 3 mm step in the cheek that drew a crease towards the ear. It is eased.
- Soft smile and Smirk are moods, so they stay on until you change them. Chat never picks them by itself. Other avatars show a simpler version.
- Act → Smile still shows teeth over Soft smile or Smirk.
- The Closed, Natural and Broad settings stay. Saved looks and links are unchanged.

Moods now has 21 choices. Short phones use six columns where the last row would be cut off.

## Checks

- `node scripts/people-smile-test.mjs <port>` checks the three settings, both new moods, their release and the voice commands.
- `node scripts/people-smile-closeup.mjs <port> <out>` saves matched close-ups.
- The mouth, portrait, speech, lip, motion, Copy face, slider, embed and mood suites pass. The Moods tray fits at ten screen sizes.
- Wayne checked Delighted, Soft smile and Smirk on an iPhone on mybot.wtf on 2026-12-22.

## Release

2026-12-22 08:05 UTC. Live in static release `7a67d0d2-7bb2-4bed-ba82-14a672719122`. It adds the smile work to `8dd9cb73`. All 67 files plus `/` and `/admin` matched the build.

## Limits

- Not checked with a live camera.
