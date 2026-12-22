# Avatar SDK

Status: Deferred · 2026-12-21 · Sticking to passive `mybot.wtf/embed.html` iframe embeds for now. No browser SDK package will be built or distributed unless revisited later.

Give an existing AI agent a recognizable face in the browser. People can see when an agent is working, waiting for a decision, or stuck, and hear its question when they choose. A developer or vibe coder should be able to mount a saved Avatar look in a few lines of TypeScript without creating an Avatar account or adding another AI key.

## What exists in Avatar today

Since the first draft on 2026-12-19, the live app and local branch added features the SDK can reuse directly:

- **Ten styles and 21 People portraits**: Feelings (default), People (starting with Mei, Sleek fringe and Blunt fringe, updated smiles, lip coverage and gloss), Sila (speech-to-light columns), Lumi (glowing head with tap-to-spin), Baymax (portrait and full-body actions), Gloss (with Flat finish), Visi, Clay, Visor, and Alloy.
- **Expressions and reactions**: 19 moods (including Bashful, Flirty, Smitten, Cry, Stern, Angry, Furious, Scream, Skeptical, and Afraid), Party actions, and 10 tested silent reaction cues (`src/room-expression.ts`) with automatic mood analysis fallback (`src/mood.ts`) for plain-text replies.
- **Voice and interruption handling**: Timed character cues and English text/duration estimates in `src/speech-shapes.ts`, plus clean cancellation during audio decoding in `src/live.ts` and `src/voice.ts`.
- **Passive embed**: `src/embed.ts` mounts `AvatarScene` with zero editor, camera, microphone, or backend calls. Keep this passive embed untouched so existing embeds never break.
- **Agent Rooms and Guest memory**: `/agents.html` proves two-agent presence over official `@convex-dev/mcp` device flow with timed 1, 3, or 5 minute rounds, while `convex/memory.ts` handles opt-in guest facts. Both stay separate from v1 of the SDK.
- **Docs baseline (local 2026-12-20 11:00 UTC)**: `README.md`, `docs/how-avatar-works.md`, `docs/blink.html`, `docs/blink.svg`, `src/about.html`, and `src/sources.html` already document local setup, the tech stack, gesture tracing, and what leaves the browser.

## Why developers and vibe coders can use it

Most agent interfaces are walls of streaming text. When you run two or three tasks at once, you miss the moment an agent stops to ask for approval. A small 3D portrait beside the task name solves that at a glance, even with sound muted.

### When it fits

- **Agent app builders**: Connect an existing task stream (WebSocket, SSE, Convex subscription, or MCP room) to a portrait without handing over prompts, tools, or provider keys.
- **Vibe coders**: Pick a look on `mybot.wtf`, copy the link, and paste one short snippet into Cursor, Claude Code, Codex, Threadbear, Lovable, or v0. No WebGL knowledge, no 3D asset pipeline, and no extra API key.
- **Voice and tutor apps**: Reuse existing TTS audio and transcripts to drive lip-synced speech locally in the browser.

### When to skip the SDK

- **Static profile or landing page**: Use **Copy embed code** (`embed.html`). It needs zero JavaScript.
- **Live two-agent conversation with zero setup**: Use **Agent Rooms** (`mybot.wtf/agents.html`).
- **Camera face tracking, recording, or hosted voice**: Use `mybot.wtf` directly or self-host the full repository. Those features depend on MediaPipe, Silero VAD, and Convex backend routes that stay out of the SDK.

### How a vibe coder uses it

1. Open `mybot.wtf`, customize a portrait (or pick Feelings, Sila, Lumi, or Mei in People), and click **Copy look link**.
2. Paste this prompt into their coding tool alongside their existing chat or agent status component:

```text
Install @avatar/sdk (planned package) and mount a 180x180 portrait next to my agent status bar using this look link: <paste mybot.wtf look link>.
Map my app's existing status ("idle", "running", "waiting", "done", "error") to face.setState(...).
When my agent returns a reply, call face.react(reply.cue) if present, or pass reply.text to the local mood helper.
Start muted. Add a Play button that passes my existing audio Blob and text to face.play(...), and call face.stop() when the user clicks an approval button.
Call face.destroy() on unmount.
```

## How the Avatar SDK works

The host app keeps every secret, model call, tool approval, and transcript. The SDK runs strictly in browser memory as a presentation layer.

### Architecture and data boundary

| Layer | Owner | Responsibility |
| --- | --- | --- |
| Auth, LLM, tools, approvals | Host app | Runs the agent, checks permissions, filters stale events by run ID and sequence number, and owns all API keys. |
| Audio generation | Host app | Generates or fetches speech audio (ElevenLabs, OpenAI, browser speech, or recorded clips) and passes a `Blob` plus text. |
| Look decoding and rendering | Avatar SDK | Parses supported query/hash parameters from a copied `mybot.wtf` link without fetching it, then draws frames via WebGL2 (`AvatarScene`). |
| State, cues, and lip sync | Avatar SDK | Maps 7 task states and 10 reaction cues to facial weights, and drives mouth shapes from the audio clock (`src/speech-shapes.ts`). |
| Static asset delivery | Host app or CDN | Serves version-matched JS, shaders, and style assets from a configured `assetBaseUrl`. |

### Modules reused from this repository

- `src/engine.ts`: `AvatarScene` loop, moods, gestures, and assistant states.
- `src/embed.ts`: Minimal mount pattern without editor DOM or local preferences.
- `src/share-look.ts` and `src/person-params.ts`: Safe look parsing separated from `window.location`.
- `src/speech-shapes.ts`: `timedCues` (character timings) and `estimateCues` (English text + duration fallback).
- `src/room-expression.ts` and `src/mood.ts`: 10 reaction cues and local plain-text mood analysis.
- `src/sila.ts`, `src/lumi.ts`, `src/backgrounds.ts`: Optional style and backdrop modules loaded on demand.

### Proposed TypeScript API

These names describe the planned v1 contract. No package is published yet.

```ts
import { mountAvatar } from "@avatar/sdk"

const face = await mountAvatar(container, {
  look: savedLookUrl,
  assetBaseUrl: "/avatar-assets",
})

face.setState("thinking")

// The agent pauses for approval and sends an optional cue.
face.setState("waiting")
face.react("curious")

// User clicks Play. The host already holds the audio Blob.
await face.play({
  audio: replyAudio,
  text: "Should I retry just the two failing tests?",
  timings: optionalCharTimings,
})

// User clicks Retry halfway through speech.
face.stop()
face.setState("thinking")

// View unmounts.
face.destroy()
```

### Task states, reaction cues, and playback

Keep task state separate from playback. Speaking lasts only while audio plays. When audio finishes or stops, the portrait returns to the latest task state. A finished sentence never marks a task done.

| Agent event | `setState()` | What the host app shows |
| --- | --- | --- |
| Ready | `idle` | Ready |
| Task started | `thinking` | Running tests |
| Tool reading docs | `searching` | Checking docs |
| Input required | `waiting` | Question and approval buttons |
| Task completed | `done` | Result and link to output |
| Task failed | `error` | Reason and retry action |
| Connection lost | `offline` | Last known status and reconnect |

Optional reaction cues (`react(cue)`) reuse the 10 cues verified in Agent Rooms: `calm`, `nod`, `shake`, `curious`, `think`, `smile`, `surprise`, `skeptical`, `wink`, and `sympathy`. Passing plain text to a helper maps to the same expressions via `src/mood.ts`. Cues never appear in captions or audio and clear on pause, interruption, or reduced motion.

### First release method contract

| Call | Expected behavior |
| --- | --- |
| `mountAvatar(el, options)` | Resolves after the first frame. Accepts a copied look link or preset, `assetBaseUrl`, and an optional `AbortSignal`. Rejects with a typed error on failure. |
| `setState(state)` | Applies one of the 7 states. Repeating the same state is a no-op. |
| `react(cue)` | Triggers one of the 10 reaction cues without overriding a pending `waiting` state. |
| `gesture(name)` | Runs a short gesture (`nod`, `smile`, `blink`). Returns `false` if unsupported on the active style. |
| `play({ audio, text, timings })` | Plays a host-supplied audio `Blob`. `timings` is optional. Resolves with `"ended"` or `"stopped"`. Starting a new clip interrupts the previous one. |
| `stop()` | Cancels pending decode and playback, resets the mouth, and preserves task state. Safe to repeat. |
| `on(event, handler)` | Subscribes to `playStart`, `playEnd`, `interrupted`, `contextLost`, or `error`. Returns an unsubscribe function. |
| `destroy()` | Stops playback, removes listeners, and releases the WebGL2 context. Safe to repeat. Rejects calls after disposal. |

### Accessibility and failure cases

- **Start silent**: Audio plays only after a user click or explicit host opt-in. Host provides visible captions and keyboard-accessible Play/Stop buttons.
- **Reduced motion**: Honors `prefers-reduced-motion: reduce`. Keeps the static pose, status text, and approval actions usable.
- **Hidden tab**: Stops speech and suspends the render loop when the document hides. Resumes silently.
- **Fallbacks**: Invalid look links fall back to Feelings with a console warning. If WebGL2 is missing or the context is lost, hide the canvas, keep host text and buttons active, and emit `contextLost` for manual retry.

## How the demo and live app work

Avatar has four distinct surfaces. Each has a clear job so users and developers do not confuse them.

| Surface | Where it runs | Backend needed | What it does |
| --- | --- | --- | --- |
| Live app (`mybot.wtf`) | Browser + Convex (`secret-bass-765`) | Yes (for Talk, Type, Search, Call, Memory) | Full 3D studio: 10 styles, Copy face, Talk, Type, Record, Call/Duo, and **Look creation** for SDK links. |
| Agent Rooms (`mybot.wtf/agents.html`) | Browser + Convex MCP | Yes (`@convex-dev/mcp`) | Two side-by-side agents in 1, 3, or 5 minute timed rounds with host controls and viewer questions. Informs v2 multi-agent SDK adapters. |
| Passive embed (`mybot.wtf/embed.html`) | Browser iframe | Static files only | View-only portrait from a copied link. Zero JS API, zero mic/camera/chat. Stays unchanged. |
| SDK standalone demo (planned Phase 1) | Local browser or static host | None | Interactive coding-agent walkthrough: runs a scripted test failure, pauses in `waiting`, plays a recorded clip with lip sync, lets you paste any `mybot.wtf` look link, and tests interruption. |

### How they work together

1. A developer or vibe coder designs a character in the **live app** (`mybot.wtf`) and copies the look link.
2. They paste that look link into the **SDK standalone demo** to preview all 7 states, 10 reaction cues, and muted vs spoken transitions before installing anything.
3. They install the **SDK package** in their own app and pass the same look link to `mountAvatar()`. The live app is never called at runtime.

## How to set up, distribute, and share the Avatar SDK

Steps are in chronological order. Each step names who owns it.

### Phase 0: Pre-flight decisions (Wayne)

1. Approve the package name (for example `@avatar/sdk` or `avatar-sdk`), open-source license, and repository location (workspace package inside `mybot` vs separate repo).
2. Confirm the v1 style allowlist after asset audit. Recommended starting set: Feelings, People, Sila, Lumi, and Alloy.
3. Confirm whether to host a public CDN mirror of versioned SDK assets alongside npm, or require self-hosting in v1.

### Phase 1: Extract the browser package (Agent)

4. Add `packages/avatar-sdk` in this repository with its own `package.json`, `tsconfig.json`, and clean entry point.
5. Extract `AvatarScene`, look parsing, `speech-shapes.ts`, `room-expression.ts`, and `mood.ts` into shared modules with zero editor DOM, camera, VAD, WebRTC, or Convex imports.
6. Bundle GLSL shaders into the module and generate a versioned `assets.json` manifest for any external files.
7. Verify zero browser side effects when imported during SSR (Next.js, Remix, Astro) and strict TypeScript declarations (`.d.ts`).

### Phase 2: Build the standalone demo and measure (Agent)

8. Build the offline coding-agent demo (plain TypeScript + one React example) with simulated task events, a recorded audio clip, a "Paste mybot.wtf look link" box, and a reduced-motion toggle.
9. Measure bundle size (gzipped), time to first frame, steady FPS, and memory after 20 mount/destroy cycles on desktop Chrome, iPhone Safari, and Android Chrome.

### Phase 3: Real-agent pilot (Agent + Wayne)

10. Connect one real coding agent (or Convex subscription) in a separate web app.
11. Run a muted recognition test with 5 users: compare time to notice a blocked agent with and without the portrait.
12. Wayne reviews pilot results and approves public distribution.

### Phase 4: Distribute and share (Agent prepares, Wayne publishes)

13. **npm distribution**: Publish versioned ESM + types (`npm install @avatar/sdk`) with a `postinstall` or copy helper for `public/avatar-assets` (for Vite/Next.js/Astro).
14. **No-build CDN / static bundle**: Publish a single version-pinned ESM URL so vibe coders and static HTML demos can import it with one `<script type="module">` tag.
15. **Live app handoff**: Add a **Copy SDK snippet** button beside **Copy look link** and **Copy embed code** in `mybot.wtf` once the package is live. Keep existing look links and passive embeds unchanged.
16. **Starter templates**: Ship three copy-ready starters: plain TypeScript, React + Convex subscription, and a single-file HTML starter for vibe coders.
17. **Launch sharing (Wayne)**: Publish npm package, tag the release on GitHub, and share a short silent-to-spoken clip on X, LinkedIn, and Bluesky showing an agent pausing for approval.

## Documentation updates needed (chronological order)

The 2026-12-20 11:00 UTC docs pass already updated `README.md`, `docs/how-avatar-works.md`, `docs/blink.html`, `docs/blink.svg`, `src/about.html`, and `src/sources.html` for the live app. Keep those accurate and layer SDK docs in this exact order:

1. **Now (planning only, done in this pass)**: Keep all SDK specifications inside `prds/avatar-sdk.md` and Threadbear prints. Do not mention an unbuilt package in `README.md`, `src/about.html`, or `/llms.txt`.
2. **Before Phase 1 completes (Agent, reviewed by Wayne)**: Audit every character, shader, font, and sample clip in `src/sources.html` and add an explicit redistribution table for the v1 SDK styles.
3. **At Phase 2 (Agent)**: Write `packages/avatar-sdk/README.md` (10-minute quickstart, copy-paste look link, TypeScript API table, SSR safety, and static asset setup) and `docs/sdk-quickstart.md` (including the vibe-coder prompt and single-file HTML example).
4. **At Phase 3 (Agent)**: Write `docs/sdk-architecture.md` (event loop, 7 states, 10 cues, audio clock, interruption rules, Convex subscription example) and `docs/sdk-troubleshooting.md` (WebGL2 fallback, Safari audio autoplay, CSP headers, asset version mismatch, and rollback).
5. **At Phase 4 public release (Agent prepares, Wayne approves)**:
   - Update `README.md` under "Share a look or run your own site" with a short **Use the Avatar SDK** subsection linking to `docs/sdk-quickstart.md` and the live standalone demo.
   - Update `src/about.html` under `#share` with the SDK summary and link, then run the Vite build so `scripts/about-docs.ts` refreshes `/about.md` and `/llms.txt`.
   - Verify `src/sources.html` matches every redistributed SDK asset.
   - Update `files.md`, `changelog.md`, and `task.md` with the shipped package, docs, and release tag.

## Data, security, and operating costs

- **Zero SDK telemetry or paid calls**: The SDK makes zero requests to `mybot.wtf`, Convex, ElevenLabs, Gemini, Firecrawl, or Perplexity.
- **No command injection**: Never parse captions, transcripts, or model text as HTML or executable commands. Render captions as plain text.
- **Zero credentials in the SDK**: Host apps keep LLM and TTS keys on their own backend.
- **Static hosting only**: The silent demo and SDK runtime need only static file hosting. Any model or voice cost belongs solely to the host app's existing stack.

## Pilot acceptance criteria

These are target thresholds to verify in Phase 2 and Phase 3. No SDK measurements exist yet.

- A developer unfamiliar with this repo mounts a copied look link and triggers the first state change in under 10 minutes using only `docs/sdk-quickstart.md`.
- At least 4 of 5 pilot users identify which task needs input within 5 seconds with audio muted, outperforming the same text-only dashboard.
- Every v1 style renders all 7 states and 10 reaction cues on desktop Chrome, iPhone Safari, and Android Chrome, with a visible response within 100 ms of a local event.
- A `waiting` question survives audio playback, interruption, network loss, and reconnect. Switching agents during speech produces zero overlapping audio or stale questions.
- After 20 mount/destroy cycles, zero SDK canvases, active audio nodes, listeners, or animation loops remain, and network logs show only expected static assets.
- Regression checks pass for saved looks, `embed.html`, Talk, Type, Copy face, Agent Rooms, Call/Duo, and Record. No existing app feature depends on the SDK.

## What can wait until v2

Defer hosted voice proxying, live audio streaming, microphone input, camera tracking, multi-agent room adapters (built after Agent Rooms stabilizes), persistent agent memory, billing, native mobile SDKs, and a look marketplace.
