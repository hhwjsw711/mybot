# Avatar

[![Avatar. Eight 3D styles. Your expressions. Gloss, People, Visor, Visi, Feelings, Alloy, Clay and Flat in two rows of portraits.](public/og.png)](https://mybot.wtf/)

[Avatar](https://mybot.wtf/) is a 3D avatar playground for desktop and mobile browsers. Pick one of ten styles, mirror your expressions with **Copy face**, or use **Emote** to try 19 moods without a camera.

Start with [People](https://mybot.wtf/?style=people) to edit one of 21 portraits. Avatar opens on Feelings for new visitors. The first People portrait is Mei. Choose **Reset** twice to return to her look. Change the hair, glasses or smile, then try **Talk** or **Type**. The avatar speaks its reply and moves its mouth in time with the audio. Use **Record** to turn a script into a video with optional captions, or [share a look](#share-a-look-or-run-your-own-site) as a link or embed.

[Docs](https://mybot.wtf/docs.html) · [Layers](https://mybot.wtf/docs/layers.html) · [Credits and sources](https://mybot.wtf/docs/credits.html) · [Markdown](https://mybot.wtf/about.md) · [llms.txt](https://mybot.wtf/llms.txt)

[Run locally](#run-locally) · [How it works](#how-it-works) · [Tech stack](#tech-stack) · [Credits and model sources](src/sources.html)

## How it works

Open [Gloss](https://mybot.wtf/?style=gloss) on desktop and choose **Emote → Gestures → Double blink**. The browser calculates both eyelid positions for each frame and draws them with WebGL2. The whole gesture takes 550 ms.

[![Double blink at 40 ms. Both eyelids are halfway closed. The curve shows the two blinks.](docs/blink.svg)](docs/how-avatar-works.md)

[Trace the gesture in code](docs/how-avatar-works.md) or open [the interactive figure](docs/blink.html) locally to step through it. The guide also follows a spoken reply from microphone to mouth movement and explains what leaves your device during a call.

## Choose a style

[Gloss](https://mybot.wtf/?style=gloss) · [Visi](https://mybot.wtf/?style=visi) · [Lumi](https://mybot.wtf/?style=lumi) · [People](https://mybot.wtf/?style=people) · [Clay](https://mybot.wtf/?style=clay) · [Feelings](https://mybot.wtf/?style=feelings) · [Sila](https://mybot.wtf/?style=sila) · [Alloy](https://mybot.wtf/?style=alloy) · [Visor](https://mybot.wtf/?style=visor) · [Baymax](https://mybot.wtf/?style=baymax)

[Flat](https://mybot.wtf/?style=flat) is now a finish of Gloss. Choose it under **Look → Finish**. Old Flat links still work.

## Try Lumi

Lumi is a glowing head with no body. Choose **Lumi** in **Look**, then tap the head to spin it once. **Spin** is also in **Act**.

Open **Edit look** to switch between a circle and a square, choose Blue, Violet, Coral or Mood, or turn off **Edge glow**. Mood follows the expression you pick. This browser remembers your choices, and **Copy embed code** includes them.

## Move Visi

[Visi](https://mybot.wtf/?style=visi) keeps the camera in front of the character. Drag to turn or tilt the head. When the head reaches its limit, drag back toward the center. You can’t rotate behind Visi.

To reposition the portrait on a touchscreen, pinch to zoom in, then move both fingers in the same direction. With a mouse, point at the area you want to enlarge and scroll to zoom. Double-tap or double-click the avatar to reset the view and resume pointer following if **Follow pointer** is on.

## Try Baymax

Choose **Baymax** in **Look**. Open **Act** and try **Wave**, **Fist bump** or **Hug**. Tap **Full body** and drag to turn the figure. Tap **Reset view** to return to the portrait.

Baymax shows emotion through the eyes and posture. The chest light follows speech. With **Talk** on, say “Switch to Baymax” and then “Give me a fist bump.”

Open Baymax directly in [portrait](https://mybot.wtf/?style=baymax) or [full-body view](https://mybot.wtf/?style=baymax&view=full).

## Try an expression

Choose [Sila](https://mybot.wtf/?style=sila) in **Look** to see speech as moving columns of light. Open **Edit** to adjust the chamber, palette, wall waves, floor mirror and spike density.

Choose [Alloy](https://mybot.wtf/?style=alloy) in **Edit** under **Look**. Drag to see the narrow faceplate and silver shoulders in profile. Move the light under **Studio light** to catch the blue eyes, or try a wink with **Copy face**. Your People portrait stays intact when you switch back.

All ten styles share the same moods. Open **Emote** and tap **More** if the list is collapsed. Choose **Bashful**, **Flirty** or **Smitten** for a playful smile. Select [Cry on People](https://mybot.wtf/?style=people&mood=cry) to see tears gather and roll down the cheeks. Automatic mood detection skips these four moods. Try **Stern**, **Angry**, **Furious** and **Scream** in order. **Skeptical** tilts the head and **Afraid** opens the eyes. Tap a mood again to clear it. Scream is silent. Speech and camera tracking take priority over its jaw pose.

For the charcoal and pink finish, open **Feelings → Colour → Orb**. The colours stay fixed as you change expressions. **Mood colours** restores the automatic palette. [Old Orb links](https://mybot.wtf/?style=orb) still work.

## Try the portrait controls

1. Choose **People** and use **Edit People** to customize a portrait. Tap **Copy face** under **More** on a phone or in the dock on desktop. Relax your face for a second and a half. Try a closed kiss, slide it to each side, push out your lower lip, then say “oo.”
2. Open **Settings → Camera and voice settings** to set a new neutral pose, freeze and resume, or adjust smoothing. **Blendshapes** is the default. **Direct rig fit** compares 106 tracked points with the current People mesh. With either method, keep your face in view. The lower-lip motion is inferred and can overlap with a frown. Open [tracker debug](https://mybot.wtf/?style=person&trackdebug=1) to see the fit time and distance by region.
3. Under **Look**, enable **Studio light** and drag the light or choose a preset. Raise **Wrinkle detail** to see creases during expressions. Both start off. Sweep stops when reduced motion is enabled.

Choose **Edit People → Portraits → Hana** to try **Long fringe**. In **Mouth**, choose a lip color, then adjust **Lipstick coverage** and **Lip gloss** separately. Bare lips can have gloss too.

Open [Zuri in the studio](https://mybot.wtf/?style=people&bg=cyc&backdrop=1&b_tone=3&b_glow=0&b_window=false&mood=none#p=AQo3HwAyODIqLjYyGwE2MjABAQAdMypHQ08AEQAAAAAAAAAfMgIAAEdWADIgJyc0MAECMjIyMjJG&l=r) or choose **Edit People → Portraits → Zuri**. Any portrait can wear **Low bun** in Hair. To use the warm brown background, choose **Studio Cove → Tone → Umber**.

Try **Edit → Look → Material breakdown → Mesh**. Drag **Mesh reveal** to see the wireframe move with an expression. On any style, choose **Parts** and drag **Parts colour** to identify the surfaces. Close the breakdown to return to the finished look.

## Ask a web question

To use a keyboard, enable **Use Space for Talk** under **Edit → Settings → Camera and voice settings**. Press Space once to start hands-free Talk and again to end it. The shortcut is off by default and saved in this browser.

In **Talk** or **Type**, try “Search for the moons of Mars” or “What’s the latest news from NASA?” Open the source links below the answer. For weather, name a city and ask “What about tomorrow?” Avatar can reuse the city and forecast details from recent turns. It keeps your full conversation and saved profile out of search. The avatar reads the short answer aloud and leaves the links on screen.

[Search](convex/search.ts) uses keyless Firecrawl search for all lookups and Gemini 2.5 Flash-Lite to summarize the results. The app checks the response for valid references and asks you to try again if it cannot verify the links.

The default search budget is **$1 per UTC day**. Set the Convex environment variable `WEB_SEARCH_DAILY_CENTS` to a whole number of cents or set it to `0` to disable search. Each attempt reserves 0.1¢, allowing up to 1,000 attempts per day across all visitors. Firecrawl can rate-limit keyless requests sooner. Timed-out requests keep their reservation. Ordinary chat, hosted speech and bandwidth have separate costs.

## Share a look or run your own site

- [Copy a look link](https://mybot.wtf/docs/share.html) from Edit → Settings → Share to open an editable avatar. Chat and voice on that link use the host’s allowances. Custom seed text, lighting, movement and conversations are excluded.
- Choose **Copy embed code** and paste the HTML into another page. The view-only iframe downloads the avatar files from the host and renders locally. It makes no chat, search, camera or microphone requests.
- Check the [cost chart for 1,000 visitors](https://mybot.wtf/docs/share.html#costs). These estimates model one turn per person. A simultaneous launch requires separate capacity testing and higher limits for hosted voice and search.

## Tech stack

The [lockfile](package-lock.json) pins the npm versions below. The [camera module](src/camhub.ts) loads MediaPipe separately from a CDN.

| Feature | Technology | What it does |
| --- | --- | --- |
| Browser app | [TypeScript](https://www.typescriptlang.org/docs/) 5.9.3 and [Vite](https://vite.dev/guide/) 5.4.21 | [The editor](src/main.ts) and [view-only embed](src/embed.ts) use native DOM controls and share the renderer. |
| 3D graphics | [WebGL2](https://developer.mozilla.org/en-US/docs/Web/API/WebGL2RenderingContext) and GLSL | [The renderer](src/engine.ts) draws each frame. [People shaders](src/person-real-shaders.ts) handle skin, eyes and lighting. |
| Copy face | [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker/web_js) 0.10.14 | Camera frames stay in the browser. You can opt in to sending a short description of your expression to chat. |
| Hands-free Talk | [vad-web](https://docs.vad.ricky0123.com/) 0.0.31, Silero VAD v5 and [ONNX Runtime Web](https://onnxruntime.ai/docs/get-started/with-javascript/web.html) 1.22.0 | [The speech detector](src/detector.ts) identifies when you start and stop speaking on your device. |
| Voice | [ElevenLabs](https://elevenlabs.io/docs/overview) | [Convex HTTP actions](convex/http.ts) send speech to Scribe v2 for transcription and text to Eleven v4 Turbo for playback, with Flash v2.5 as a fallback. |
| Chat and search | [Convex AI Gateway](https://docs.convex.dev/ai-gateway/overview), [Gemini](https://ai.google.dev/gemini-api/docs/models), [Firecrawl](https://docs.firecrawl.dev/features/search) | Chat tries Gemini 2.5 Flash-Lite first by default. [Search](convex/search.ts) returns source links. |
| Call and Duo | WebRTC | [Call](src/call.ts) sends audio and avatar controls between browsers. [Convex](convex/calls.ts) handles connection setup. |
| Guest memory | [@waynesutton/convex-supermemory](convex/memory.ts) 0.2.1 | Convex stores guest facts. Guests can opt in to Supermemory ranking when configured. |
| Agent Rooms | [@convex-dev/mcp](convex/agentMcp.ts) 0.1.0 | Invited agents use tools scoped to their room. |
| Recording | [MediaRecorder](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder) | [The clip recorder](src/clips.ts) combines animation, voice and timed captions in the browser. |
| Backend and hosting | [Convex](https://docs.convex.dev/) 1.52.0 and [Static Hosting](https://github.com/convex/static-hosting) 0.2.2 | Convex serves the built site and API on one origin. [Usage limits](convex/chat.ts) control spending. |
| Browser tests | [Playwright Core](https://playwright.dev/docs/api/class-playwright) 1.65.2 | [The screenshot script](scripts/shots.mjs) uses Chromium to capture avatar styles. |

## Run locally

Use [Node.js](https://nodejs.org/en/download) 22 or newer, npm and a browser with WebGL2. From the repository root, run

```sh
npm ci
npm run dev
```

Open the URL Vite prints. You can edit portraits, try moods and use camera tracking without a Convex deployment. [Vite](vite.config.ts) forwards `/api` requests only when you set `VITE_CONVEX_SITE_URL`. Those requests count against the configured deployment’s limits.

Run `npm run build` to type-check the TypeScript and build the site in `dist/`. Use `npm run preview` to serve that build locally.

## Connect your own backend

Run `npx convex dev --once` and select your existing development project. Create a project only if you need a separate deployment. Check that `VITE_CONVEX_SITE_URL` in `.env.local` points to your development HTTP site before starting Vite. Chat and search use the [Convex AI Gateway](https://docs.convex.dev/ai-gateway/overview) on a paid plan. For hosted speech, set `ELEVENLABS_API_KEY` in the Convex dashboard. Keep provider keys out of Vite and the browser.

Check your production project, budget and keys, then run `npx convex deploy` followed by `npx @convex-dev/static-hosting upload --build --prod`. Generate links and embeds on that site to use its own origin and billing.
