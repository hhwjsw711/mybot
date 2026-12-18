# Mobile talk, Look and Controls

2026-12-17 21:47 UTC

Wayne reported that talking and restoring the hidden dock both failed on the live iPhone page. Reduce the mic icon and button footprint while keeping a finger-sized target. Put Look in the main dock on first load and offer all seven styles without opening More or scrolling the sheet. Use the same controls as the editor to keep shared links, saved styles and keyboard navigation intact.

Verify that actual pointer hits reach Controls, including beside Move. Start iPhone voice input within an activation, respect permission prompts, and avoid losing the first words or sending a turn twice. Keep press and hold, slide cancellation, keyboard, typed fallback and interruption available. Do not change where speech is processed. Cover the browser's delayed start, denied, absent and silent recognition paths separately from the real chat and audio endpoints. Test small phones, landscape and desktop, record any physical-device gap, and confirm the static build on the existing site.

Review Humanoit's hair and skin approach separately. Read source and license terms only. Do not install the companion or import character data.

2026-12-17 21:58 UTC. Include Google's GNM Head and Prediction in the comparison. Look for ways to improve jaw, neck and Copy face motion that preserve the browser's local camera processing.

## Release

2026-12-17 22:09 UTC. Frontend release b1666b44 is live on [Emily 3D](https://secret-bass-765.convex.site/). The button reset let Controls inherit the overlay's disabled pointer events. The browser now hits the button itself. Look uses the editor’s existing choices. The mic starts inside the [touch release](https://webkit.org/blog/13862/the-user-activation-api/) on iOS. A second tap sends the transcript and prepares audio playback. If recognition is unavailable, the page offers typing and explains [Safari’s Siri requirement](https://webkit.org/blog/11648/new-webkit-features-in-safari-14-1/).

The production build passed 362 browser checks. Checked sizes from 320 to 1512 px, then compared every public file, the homepage and the People link with the staged build. Clicked Controls with the panel and joystick flows in a phone-sized Chrome frame. A simulated transcript triggered a real AI reply, captions, mouth movement and ElevenLabs playback. Check microphone permission and audible playback on an actual iPhone separately.

## People comparison

2026-12-17 22:13 UTC. Wayne is fine with visual improvements changing saved looks. Preserve his chosen settings when possible. The two experiments below were isolated from the shipped build. Neither project was installed or run.

- [Humanoit](https://github.com/azakhary/humanoit/blob/eb368a81bb6866d3d20bd413de543d81aac42e5c/src/hair-studio/locks/portrait-strands.js#L35-L56) spends detail at exposed edges. Three local variations on Mina's bob favored a variable taper under the ear with a fuller nape. Extra strands showed little benefit. [Asset terms](https://github.com/azakhary/humanoit/blob/eb368a81bb6866d3d20bd413de543d81aac42e5c/LICENSES.md) differ from the editor license.
- [GNM](https://github.com/google/GNM/blob/8c50a6bcbe1d6288685bf84a17790849b83a9c16/gnm/shape/conversion/openxr/pca_to_openxr/postprocessing/animation_signal_postprocessor.py#L266-L305) selectively smooths the jaw. On synthetic input, a small extra filter after Copy face reduced half-open jaw variation by 39%, 43% and 30% at 15, 30 and 60 fps respectively. Check real dialogue before using this result. [Google's browser example](https://github.com/google/xrblocks/blob/30281f115dcb334c3cb46ecba614fe6a4f6abe73/samples/avatar_lab/gnm/README.md?plain=1#L233-L245) also separates head pose from expressions using stable skull landmarks.

Release files, previous build, checksums, logs, comparison renders, the proposed hair change and the synthetic test are in `../broski-3d-site-shots/2026-12-17-b1666b44/`.
