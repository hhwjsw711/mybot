# People controls, rendering and live conversation

2026-12-18 07:38 UTC

The Mac working tree built all 19 files of release 8d397005, including index-DXX5AIx5.js. Work from that source. The user subsequently approved shipping to production. Verify locally with simulated turns first, check the Convex diff and caps, then verify the published files and the new route.

## Controls

Check each panel and style for ineffective choices. Show Edit People as the primary action, distinguish camera framing from editing, and limit dependent options to what is visible. A realistic person always has a mouth. Keep the other looks’ preference. Mood should immediately affect the face, including during a state. Preserve active conversations, capture, saved looks and links. Retain the current Bricolage Grotesque, charcoal and sage, 12/13/15/20px scale and restrained pressed feedback.

## Rendering

Compare Humanoit’s shader and expression design with the hands example. Use the current moving mesh for a reversible material breakdown in Look. Check angry brows, lips, jaw and speech at rest and in motion, with different faces and cameras. Verify that loose hair follows movement without displacing roots. Use the existing WebGL2 scene and owned assets.

## Voice

One tap starts an echo-cancelled mic and locally served Silero speech detection. Keep listening between turns, support interruption, mute and pause, and retain typing and the prior recognition fallback. Send only bounded mono speech clips to a guarded Convex Scribe route. Persist only usage counts. Keep existing conversation, playback, lip motion and commands. Verify permissions, multiple turns, cancellation, echo, backgrounding and failures with isolated desktop and mobile browser cases. Verify real model loading separately and document remaining hardware checks.

## Control audit and release · 2026-12-18 08:36 UTC

| Area | Available | When a control is unavailable |
| --- | --- | --- |
| Look | Gloss, Clay, Feelings, Flat and Orb use the shared colour and surface choices. Visi has its own controls. People uses Edit People. | Hide generic surface and colour settings on Visi and People. Only Feelings has Melt. The background layer takes priority over a flat background colour. |
| Edit People | Camera view controls the crop. Feature tabs select a suitable crop. Saved slots, sharing and randomize remain available. | Hat colour needs a hat and direction needs a baseball cap. Frame and tint need glasses. Highlights need hair, facial hair length needs a beard and hair colour needs a recipient. The editor gives the reason. |
| Material breakdown | On the detailed People model, compare Final, Mesh, Normals, Colour, Shadows and Light. The mesh uses the triangles of the moving skin. | Hide for other styles. Closing Look, switching styles or opening the editor restores Final. Reduced motion starts on Mesh with playback paused. |
| Act and Mood | Emotes fit beside the model on desktop. A phone opens to the quick row. A mood releases a staged assistant state. | Copy face and Demo take over expressions. State previews and voice tests wait until chat ends. Moods can still change during a conversation. |
| Settings and voice | The People mouth is always visible. Other styles retain the last mouth preference. Talk opens one stream. End releases it. Typing remains available. | Keep the older recognition controls as a fallback if live capture is unavailable. Permission errors explain how to recover. Pausing or switching apps suspends input. |

## Research decisions

- [Avatar Forcing](https://arxiv.org/abs/2601.00664v2) conditions the listener on incoming speech and motion. The [published implementation](https://github.com/TaekyungKi/AvatarForcing) covers inference from clips. Emily uses the first confirmed speech event to signal attention before transcription. The nod has a cooldown and respects tracking and reduced motion.
- [GNM Head](https://github.com/google/GNM) separates identity, expression and rotation and models the eyes, teeth and tongue. People limits jaw travel separately from expressions and preserves closures during speech. For future evaluation, fit recorded clips offline with [GNM Prediction](https://github.com/google/GNM/blob/main/gnm/prediction/README.md), then compare lip closure, neutral drift and jaw jitter against its OpenXR output. The 1.9 GB predictor is unsuited to a first load on a phone.
- [Humanoit](https://github.com/azakhary/humanoit) and its [hands view](https://velvet-centrifuge-production.up.railway.app/hands) informed the rendering passes. [mesh-2-hair](https://github.com/vibegameengine/mesh-2-hair) informed the earlier guide-based hair. Updated the existing renderer’s strand response by length and cut while keeping roots fixed. No avatar packages, models or external likenesses were imported.
- [Browser VAD](https://github.com/ricky0123/vad) runs only when needed. The model, worklet, ONNX runtime and WASM are served locally. After roughly 800 ms of silence a bounded mono WAV goes to the existing Convex deployment and [ElevenLabs Scribe](https://elevenlabs.io/docs/api-reference/speech-to-text/convert). A stronger signal for 320 ms interrupts playback. The app stores usage counters only. Limit each turn to 30 seconds, with a minimum charge of two seconds against 12 requests per minute, 600 seconds per client over 24 hours and 1,800 seconds per UTC day across the site. STT_DISABLED or TTS_DISABLED suspends transcription.

## Verification

The original Mac checkout reproduced every file of 8d397005 including index-DXX5AIx5.js. GitHub main at 4293873 was behind the live site. The updated functions and static release ccc4e1ec-5c6a-47b2-b2a0-e523690fec14 are on secret-bass-765. The 25 file hashes, homepage and People link match the tested archive. The source and production build are archived alongside the screenshots in ../broski-3d-site-shots/2026-12-18-people-studio/.

- Strict client and Convex type checks, production build, dependency audit and whitespace check passed. The project has no separate lint command.
- BrowserBear passed 374 regression and 104 new checks on desktop and simulated phone layouts. The 10 legacy Playwright scripts listed in the brief were not run. BrowserBear covered the current app using the repository’s browser policy.
- 25 transcription cases, 130 command phrases, 225 neck and shoulder combinations, hair response at 24–120 fps, and voice and motion checks passed.
- In production, 11 portraits in four crops passed the speech checks. No dark jaw seam pixels appeared at either sampled angle on 12 skin tones. Gesture and audio sampling are separate from physical camera capture.
- One Talk click, two demo speech segments on a synthetic audio stream, six successful provider calls and two returns to Listening. The production app took 2.6 and 2.3 seconds from end of detection to playback, with audio muted for testing. End stopped the track.
- Check on physical iPhone Safari with five consecutive turns, speaker echo, interruption, app switch, permission denial and lip sync. See Threadbear Print pg_emily_3d_people_in_conversation for the live recording and phone views.
