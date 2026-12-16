# Visi vs Emily: face tracking, feelings, and what to borrow

Written 2026-12-15 (Pacific). Research only. No source files were edited.
Our code: /workspace/broski-3d-site (line numbers are from 1.25.11 as read today, and another worker is editing, so they may shift).
Visi clone: /workspace/research-visi/visi (commit a33c738, v0.2.0). Measurement script: /workspace/research-visi/measure/track.mjs.

## 0. The one thing to know first

**Visi does not track faces or detect emotions.** It is the other half of the problem.

- Visi is an *output* library: an animated, abstract blob face for an AI agent. The agent (or your app) says "feel curious" or "now speaking", and visi draws it.
- There is no camera code, no model, no landmarks, no blendshapes and no emotion classifier in the repo. I grepped all 5,368 lines of src/. The README says so directly: "What the agent feels is decided outside visi."
- The X post says the same thing: "a face for your AI agent. Hook it up to ElevenLabs or OpenAI Realtime ... your agent can control its expressions and gestures."
- So "how does visi copy faces" has the answer: **it doesn't**. Our Copy face is already far ahead of it on tracking. Visi is only useful to us for the agent-to-face side: the emotion model, easing, tool schema and gaze.

## 1. What visi is

| Item | Fact (verified in repo) |
|---|---|
| Repo | https://github.com/joshkim456/visi, MIT, "visi-react" v0.2.0 on npm (npm modified 2026-12-12) |
| Author | Josh Kim, a 19-year-old in London with 111 followers. The post is from 2026-12-15 and has about 299 likes and 11k views |
| Form | React 18/19 component `<Visi visi={store}/>` plus a framework-free core (src/core, no React or DOM in most files) |
| Render | One WebGL fragment shader (ray-stepped solid head over neck and shoulders), transparent canvas, DPR capped at 2, one rAF loop |
| Characters | 7 figures (keeper, visitor, sprout, sentinel, lantern, flame, warden) from 8 heads and 7 bodies. Abstract and not human |
| Feelings | 11 named: calm, warm, curious, unsure, delighted, startled, angry, deflated, docile, disdainful, neutral |
| Emotion space | **PAD** (pleasure, arousal, dominance, -1..1). Seven cube corners plus centre, each a hand-made look. Any point blends the nearest looks with inverse-distance weights (power 4). See src/core/pad.ts |
| Activities | idle, listening, thinking, speaking, working. Set **separately** from feeling, so thinking + curious works |
| Gestures | 15 "accents" (soft-nod, hard-nod, shake, tilt, glance, lean-in, take...). Pre-timed with `lead`. `voice(level)` moves the head with speech volume |
| Gaze | `target` = a ref or {x,y}. Eyes move first, then head, then shoulders, and it follows the element as the page moves |
| Agent tool | `expressTool(visi)` returns {name, description, JSON schema, run}. The model passes pleasure/arousal/dominance (+ hold + gesture). The description gives the model the 11 landmarks on the three axes. `run` never throws and returns a string for the tool result |
| Easing | Per-channel critically-damped springs with sub-steps (4 per 1/60 s at least). Eyes 1.5x speed, shapes 1.15x (slight overshoot, damping 0.7), colours 0.8x. "Eyes first, colours last." Default 0.7 s, range 0.2 to 2 s |
| Size | src is 5.4k lines. I built it: dist is 436 KB on disk, 231 KB JS unminified (78 KB gzip of unminified; a minified size was not measured). Zero runtime deps, React is a peer dep |
| Tests | 3 Node scripts (accents, feel easing, calls) pass. `npm test` printed "all passed" |
| Browser/iPhone | WebGL only. Nothing in the repo claims iPhone numbers, and it makes no fps claims. I did not measure its render fps (no GPU on the box) |

Maturity: days old, one author, v0.2.0, so it is not something to depend on. Its **ideas** are good.

## 2. How our Copy face and feelings work today (read from source)

### Tracking (src/camhub.ts, src/live.ts, src/mimic.ts)
- **Model**: MediaPipe Tasks Vision FaceLandmarker, pinned 0.10.14 from jsDelivr, float16 model from Google Storage (camhub.ts:5-6, 63-72).
  - Outputs: 478 landmarks, 52 ARKit-style blendshapes and a 4x4 head transform matrix.
  - Settings: GPU delegate, falls back to CPU. numFaces 1, VIDEO mode.
  - Download sizes (HEAD requests): model 3.76 MB, wasm 2.0 MB, bundle 34 KB. About **5.8 MB** on first use, from two third-party CDNs.
- **Camera**: one shared stream via CamHub, 640x480 ideal, facingMode user. Detection runs in a rAF loop on the **main thread**, only for new video frames (`v.currentTime !== lastT`) and only while a feature is subscribed (camhub.ts:79-93). Mimic and Interview Scope share it.
- **Privacy**: all on-device. No video is uploaded. The caption and guide say so. Only the WASM, the model and the JS bundle are fetched from CDNs.
- **Signals** (live.ts `readSample`, ~L183): collapsed to **14 numbers**: yaw, pitch, roll (from the matrix), jawOpen, lip gap and eyelid gap (from landmarks 13/14, 78/308, 159/145...), eyeWide, squint, blinkL/R, smile, browUp, browDown, frown.
- **Calibration** (mimic.ts `startCalibration/finishCalibration`): a 1.5 s relaxed-face median, with clamps so a smile, open mouth or frown is never learned as neutral. It restarts if the head moves (3 tries). Only those 14 numbers are calibrated.
- **Smoothing**: a fixed per-video-frame EMA (mimic.ts `EASE`, alpha 0.3 to 0.7). That is **frame-rate dependent**, because the same alpha means different time constants at 30 and 15 fps. It is then smoothed again in the engine: `trackW` at dt*6 (engine.ts:1199) and the face lerp `fk = 1-exp(-dt*14)` (engine.ts:1187).
- **Emotion classification** (mimic.ts `step`): **4 hand-written rules**, not a model.
  - delighted = smile above neutral.
  - startled = wide eyes x mouth, and not a smile, and not a squint.
  - angry = brow down, and no smile in the last 0.8 s ("smileGuard"). Squint and a lowered chin add to it.
  - deflated = mouth frown.
  - They form a weighted mix. The caption's dominant feeling enters at 0.45 for 250 ms and leaves below 0.2. There is nothing for calm, warm, curious, unsure or thinking. There is no fear, disgust or contempt.
- **Retarget** (the weak point):
  - live.ts `onFace` -> `scene.setTracking({yaw,pitch,roll,blinkL,blinkR,jaw})` (engine.ts:906). That is head, blinks and mouth only.
  - It also calls `scene.setFeelingMix(mix)` (engine.ts:875), which blends the 4 canned face poses (FACES, engine.ts:664) and rebuilds the ARKit-style weights `fw` in `computeWeights` (engine.ts:1066).
  - Realistic reads `fw` (person-real.ts draw, ~L342-375, 11 morphs listed at L100: jawOpen, blinkL/R, smile, browUp, squint, surpL/R, browDown, frown, pucker).
  - **So the avatar never sees your real smile amount, your real brow raise, one brow up, a squint, a pucker or a sneer.** All of those were measured by MediaPipe and thrown away. The face you see is "your 4-feeling guess, canned pose" plus your head, blinks and mouth.
- **Emote with me / feelings** (src/emote.ts, src/mood.ts): text, not camera. It is a lexicon of weighted words plus emoji, emoticons, caps, intensifiers and negation (mood.ts `analyze`). The result is a feeling plus a gesture. Voice chat (convex/http.ts L81-93) asks the LLM for {reply, feeling, gesture}, with 10 feelings and 12 gestures.
- **Performance on iPhone**: nothing is measured in the repo. The README and changelog have no tracker fps or latency numbers. Detection and render share the main thread.
- **My measurement** (live site, headless Chrome on this box, software GL, the 1995 Jobs fake camera, 480x360 video, 8 s): `detectForVideo` p50 **148 ms**, p95 177 ms, max 188 ms, about **6.5 fps**. That is slow because this is a CPU-only box with no GPU delegate. It is **not an iPhone number**. Treat it only as proof that detect is a synchronous, main-thread cost large enough to stall rendering on a weak device. A real iPhone 13 number needs a device run.

## 3. Side by side

| | Emily (ours) | Visi |
|---|---|---|
| Job | Read the user's face and mirror it, plus feelings and emotes | Show an agent's feeling |
| Face tracking | Yes, MediaPipe FaceLandmarker, 478 pts, 52 blendshapes, head matrix | None |
| Emotion detection | 4 hand-rule feelings from 14 signals, hysteresis, blended | None. It is told what to feel |
| Emotion model | 10 named feelings, no continuous space | PAD cube, 11 named, any point blends |
| Retarget | Head, blinks, jaw direct. Everything else via 4 canned poses | n/a |
| Smoothing | Per-frame EMA, then 2 exp lerps. Frame-rate dependent. No overshoot | Time-based critically damped springs, staggered per channel |
| Latency | Unmeasured. Main-thread detect. Double smoothing adds lag | n/a. Easing default 0.7 s (a stylistic choice, not a tracking latency) |
| iPhone | Works. Unmeasured | WebGL only, unmeasured |
| Privacy | On-device. CDN fetches only | No camera, no audio. Nothing to leak |
| License | Our code. MediaPipe is Apache 2.0 | MIT |
| Agent link | LLM returns {reply, feeling, gesture}. The user's face is **not** given to the LLM | `expressTool` PAD + gesture. Also no user-face input |
| Look | Human (Realistic), blob (Feelings), 8 other styles | Abstract blob figures |

## 4. Pros and cons of using visi

**Pros**
- It has a clean, small, MIT-licensed emotion vocabulary (PAD) that works for both the agent and a tracker.
- Spring easing with per-channel speed ("eyes first") feels alive, and it is a 30-line idea.
- The agent tool pattern (a schema with landmarks in the description, and `run` that never throws) is a good way to get LLMs to drive a face.
- Gaze at a UI target is a real UX win.

**Cons**
- It cannot make Emily track faces better. It has no tracking.
- It is a React component with a different renderer and art style. Taking the package would add React for no gain on Realistic or Feelings. We have our own raw WebGL2.
- It is v0.2.0 and days old, and no one has vetted it. Pinning a dependency on that is risky.
- Its feelings overlap ours (we already have melt/ball, thinking, speaking, activity separate from feeling).

## 5. UX, AX, DX

**UX (what the user feels)**
- Right now Copy face feels like "head follows me, mouth and eyes follow me, face jumps between 4 moods". Direct blendshape passthrough would make a smirk, one raised brow, a squint, a pucker or a sneer appear on Emily, which is the visible "wow".
- Visi's idea of eyes leading the head, plus slight overshoot, makes expressions read as intentional instead of laggy.
- Show a tiny status line while the tracker works (calibrating, tracking, face lost). We have that. Add a debug HUD for ms/fps.

**AX (how an agent or voice assistant uses it)**
- Today the LLM never knows the user is smiling or frowning. The tracker's 14 signals and 4 feelings are local only. **The biggest AX unlock is feeding the user's expression to the chat model.** Send one short label such as "user looks: smiling, brows raised (PAD 0.6, 0.3, 0.2)" with each chat turn. No video leaves the device.
- Expose the signal for other agents on the page: a `broski:emotion` CustomEvent (like `broski:heard`/`broski:ear` in live.ts) and `window.broskiLive.emotion()` returning {feeling, pad, confidence, signals}.
- Give the model a visi-style express schema: pleasure/arousal/dominance + hold + gesture, with the named landmarks in the description. Today it picks from 10 labels.
- Honesty rule for copy: "looks like", never "is feeling". Facial expression is not a reliable read of inner emotion. Interview Scope already follows this and says "Inconclusive".

**DX (developer experience)**
- Keep the tracking math pure (as mimic.ts is: no DOM, no MediaPipe) so scripts/v21-sim.mjs can replay a labelled take. That is a strength. Keep it.
- Add a `?trackdebug=1` overlay (detect ms, fps, end-to-end lag, the 52 raw weights, calibrated values) so tuning and iPhone testing stop being guesses. The voice loop has `?voicedebug=1` already.
- Visi's feel-test style (a pure-Node test that prints how far each channel has got at fixed times) is a good pattern for our easing changes.

## 6. Ideas to borrow or build, ranked (impact / effort)

Effort: S = under half a day, M = 1 to 2 days, L = 3 or more days.

| # | Idea | Impact | Effort | Where in our code | Verdict |
|---|---|---|---|---|---|
| 1 | **Direct blendshape retarget** to the avatar while Copy face is on. Calibrate all the useful blendshapes (smile L/R, brow inner/outer/down, squint, wide, cheekSquint, frown, pucker, sneer, mouthPress, jaw, eyeLook) with per-user neutral and a per-user gain (learn the user's max over the session). Merge them into `fw` over the feelings mix. | **Highest.** It is the visible gap: real smirks, brows, squints | M (wiring) + M (morph tuning) | live.ts `readSample` (~L183) to return a full weights object. `Mimic` (mimic.ts) gets `weights` with calibration and gain. engine.ts new `setRawFace(w)`, merged in `computeWeights` (L1066) when `trackW>0`. person-real.ts reads `W` already. May need extra morphs in head.bin (`EXPR` at L100): noseSneer, mouthPress, one-sided smile | **ADD (first)** |
| 2 | **Latency pass**: (a) drive detection with `requestVideoFrameCallback` instead of polling currentTime in rAF, (b) replace the fixed per-frame EMA with a time-based **One Euro filter** (low lag when you move fast, low jitter when still), (c) drop the second and third smoothing stage for tracked channels, (d) optionally run the landmarker in a Worker so render never blocks, (e) cap camera at 30 fps | **High.** "Fastest" is mostly this | S to M (a to c), M (d) | camhub.ts `loop` (L79). mimic.ts `EASE` and `step`. engine.ts L1187 (`fk`) and L1199 (`trackW`). Measure first with idea 7 | **ADD** (a to c now, d after measuring on a real iPhone) |
| 3 | **Self-host the model and wasm** (5.8 MB) next to the app, with a preload when the camera button is hovered or tapped | Medium. A faster first start, no CDN outage, and a stronger "nothing third-party" privacy claim | S | camhub.ts consts L5-6 and `loadLandmarker`. Check the Convex static hosting file size limit first. Keep the pinned version | **ADD** |
| 4 | **Richer emotion rules from FACS-style blendshape combos**: sad/deflated (browInnerUp + frown + lowerLip down), unsure (mouthPress + brow asymmetry), curious (one brow up + head tilt), warm (soft smile + cheekSquint), contempt (one-sided smile, already measured in scope.ts), fear/disgust (sneer + upperLip). Map each to an existing feeling. Validate against labelled takes | High. It makes the caption and mix right more often | M | mimic.ts `strength` and `MIMIC_FEELINGS`. engine.ts `FEELING_FACE`. scripts/v21-sim.mjs for the labelled test | **ADD** (after 1, since 1 makes the faces readable) |
| 5 | **Feed the user's expression to chat/agents** (label + PAD + event + `window.broskiLive.emotion()`), opt-in with a visible line ("Emily sees a word like 'smiling', never video") | High for AX. Makes Emily empathetic | S | live.ts chat request builder, and the system prompt in convex/http.ts L81-93 (add `userFace` to the body and a prompt line). New event next to `broski:heard` | **ADD** |
| 6 | **PAD layer** as one shared emotion space: map our 10 feelings and the tracker's mix to PAD points, and let the LLM return PAD + gesture + hold (visi's expressTool pattern). Keep the 10 names as labels (`nearestFeeling`) | Medium to high. One representation for camera, text and LLM | S to M | New src/pad.ts (~60 lines, reimplemented, see licence). Use it in engine.ts `setFeelingMix` (L875) and convex/http.ts | **ADD** (reimplement) |
| 7 | **Tracker debug HUD** (`?trackdebug=1`): detect ms, fps, glass-to-glass lag, raw and calibrated weights, and a device label | Medium. It unblocks every other tuning choice, and is the way to settle "fastest" with real iPhone numbers | S | camhub.ts (time each detect), live.ts, a small overlay | **ADD (do before 2d)** |
| 8 | **Staggered, time-based spring easing for feelings** (eyes first, brows, mouth, head, colours last, a touch of overshoot on shape, with sub-steps) | Medium. It makes canned expressions feel alive | S | engine.ts L1187 face lerp (`fk`) per FACE_KEY, plus Feelings colours | **ADD** (low risk, test with v55-style pixel checks) |
| 9 | **Gaze target**: `scene.lookAtElement(el)`, so Emily looks at the button or caption she's talking about | Medium UX | S to M | engine.ts `look` (~L1186), main.ts/ui | **ADD later** |
| 10 | **Stressed-word accents timed to speech** (ElevenLabs timestamps endpoint, nod on the stressed word) | Medium, wow | L | voice.ts, convex/tts.ts | **PASS for now** (revisit after 1 to 5) |
| 11 | Visi's figures, blob renderer, ball form or React package | Low. We already have Feelings, melt and Realistic | L | n/a | **SKIP** |
| 12 | Depend on visi-react | Negative: adds React, a v0.2 risk and a style clash | n/a | n/a | **SKIP** |
| 13 | Bump MediaPipe past 0.10.14 (npm shows 1.4.0, modified 2026-12-15, not checked or tested) | Unknown | S | camhub.ts L4 | **PASS until release notes are read and v24/v55 pass** |

## 7. Things to avoid
- Do not claim "world's best" or "fastest" without a number. Publish the HUD's ms and fps on a named iPhone and a named desktop. The model is the same one every web avatar tool uses (MediaPipe), so the lead comes from retargeting, filtering and calibration, not the model.
- Do not train or add a heavy emotion-classification net. Rules on blendshapes are cheaper, explainable and testable, and they ran on 4 feelings already. A net adds MBs and bias risk.
- Do not present expression as true emotion or as lie detection.
- Do not add a second smoothing stage on top of the filter. That is where most of today's lag is.
- Do not send video, landmarks or raw weights to Convex or the LLM. A single label is enough.
- Do not run detection when the tab is hidden or the camera is off. (CamHub stops with no listeners. Also pause on `visibilitychange`. I did not verify whether that exists.)
- Do not copy visi's character art or shader. Emily's look is her own.
- Do not use emoji graphics in Emote with me. That is Wayne's rule and is unchanged.

## 8. Licence notes
- Visi is **MIT** (Copyright (c) 2026 joshkim456). MIT lets us copy, modify and ship. The condition: keep the copyright and permission notice in "all copies or substantial portions". If we ever copy visi code (for example the spring function), put the MIT notice in that file header and add visi to the "Credits and sources" toggle (src/sources.html), as we do for Phosphor (MIT) and MediaPipe (Apache 2.0).
- **Reimplementing ideas needs no licence.** An idea (PAD space, eyes-first easing, an agent tool schema) is not copyrightable. The PAD cube corners come from Mehrabian's published model, which is public. My recommendation is to **write our own** pad.ts and easing (both are short), cite visi and Mehrabian as inspiration in the credits, and not copy the code or the named feelings table wholesale. This avoids carrying notice duties and keeps Emily's feel distinct.
- MediaPipe: Apache 2.0, already credited. The model file and wasm are Google's. Check the model card's terms before self-hosting them (Apache 2.0 allows redistribution with notice; I did not read the model card text for any extra terms).

## 9. Overall verdict

**Do not add visi itself (SKIP the library, SKIP its art). ADD its ideas and, more importantly, fix the real gaps its post exposed in ours.**
Visi proved the agent-to-face side is valuable (PAD, tool schema, gaze, easing). The tracking side, which is what Wayne asked about, is already strong and uses the best available web model, but we throw away most of what it measures.

Build order: 7 (HUD) -> 1 (direct retarget) -> 2a-c (latency) -> 3 (self-host) -> 5 + 6 (agent feed, PAD) -> 4 (emotion rules) -> 8 (easing) -> 9 (gaze).

Hint for the "Angry in Realistic only turns the background red" bug, which another worker has: the Angry face (engine.ts `FACES.anger`, L671) sets only brow, slant and squint. Realistic has no morph for mouthPress, jaw clench or nose sneer in its `EXPR` list (person-real.ts L100), and fw.noseSneer is computed but not used. That would make the anger face too subtle in Realistic. I did not verify this by running it.

## 10. Resources (all checked: HTTP 200, unless noted)
- Visi repo: https://github.com/joshkim456/visi
- Visi post: https://x.com/joshkim456/status/2132788333193413068 (read through https://api.fxtwitter.com/joshkim456/status/2132788333193413068)
- npm visi-react: https://www.npmjs.com/package/visi-react (npm returned 403 to my fetch, but `npm view` confirms v0.2.0)
- MediaPipe Face Landmarker guide: https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker
- Face Landmarker for Web (JS API, options): https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker/web_js
- MediaPipe solutions guide: https://ai.google.dev/edge/mediapipe/solutions/guide
- MediaPipe repo and releases: https://github.com/google-ai-edge/mediapipe and https://github.com/google-ai-edge/mediapipe/releases
- Blendshape model card (V2): https://storage.googleapis.com/mediapipe-assets/Model%20Card%20Blendshape%20V2.pdf
- Papers: Real-time Facial Surface Geometry from Monocular Video on Mobile GPUs, https://arxiv.org/abs/1907.06724. Blendshapes GHUM: Real-time Monocular Facial Blendshape Prediction, https://arxiv.org/abs/2309.05782
- ARKit blendshape names (the 52 MediaPipe mirrors): https://developer.apple.com/documentation/arkit/arfaceanchor/blendshapelocation
- One Euro filter (Casiez, Roussel, Vogel, CHI 2012): https://gery.casiez.net/1euro/ (the DOI link returned 403, so I did not cite it)
- requestVideoFrameCallback: https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback
- Web Workers: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API
- PAD model: https://en.wikipedia.org/wiki/PAD_emotional_state_model
- FACS: https://en.wikipedia.org/wiki/Facial_Action_Coding_System
- ElevenLabs TTS with timestamps: https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps

## 11. Not verified
- No iPhone tracker fps or latency (no device here). The only number is the software-CPU box figure in section 2.
- Visi's render fps (no GPU here).
- GitHub stars and forks for visi (the API call returned nothing usable).
- The npm tasks-vision 1.4.0 release notes.
- Whether we already pause detection on `visibilitychange`.
- Whether Convex static hosting accepts the 3.8 MB model file (check before idea 3).

## 12. Shipped in 1.25.13 (2026-12-15)

Wayne approved all the suggestions ("Ok do all of your suggestions! Add links to resources"). Built: the ?trackdebug=1 HUD (idea 7), the per-user calibrated direct retarget with one-sided expressions (idea 1), the latency pass with requestVideoFrameCallback, One Euro filters, no double smoothing and the hidden-tab pause (idea 2a to c), expression words to Chat plus broski:emotion (idea 5), and the shared PAD space (idea 6, src/pad.ts, written fresh with no visi code). The worker, self-hosting the model, the richer emotion rules and the easing and gaze ideas are not built yet.

The About panel now has a Resources section with these links: https://github.com/joshkim456/visi, https://x.com/joshkim456/status/2132788333193413068, https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker/web_js, https://storage.googleapis.com/mediapipe-assets/Model%20Card%20Blendshape%20V2.pdf, https://gery.casiez.net/1euro/, https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback and https://en.wikipedia.org/wiki/PAD_emotional_state_model.
