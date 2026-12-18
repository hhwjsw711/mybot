# Avatar

[![Avatar. Eight 3D styles. Your expressions. Gloss, People, Visor, Visi, Feelings, Alloy, Clay and Flat in two rows of portraits.](public/og.png)](https://secret-bass-765.convex.site/)

**Nine 3D styles. Your expressions.**

[Open Avatar](https://secret-bass-765.convex.site/) in your browser on mobile or desktop. Use **Copy face** to mirror your expressions, **Emote** to try 15 moods, **Talk** to chat by voice or **Type** to send a message.

Pick a style in **Look** or open one directly.

[Gloss](https://secret-bass-765.convex.site/?style=gloss) · [Visi](https://secret-bass-765.convex.site/?style=visi) · [Clay](https://secret-bass-765.convex.site/?style=clay) · [People](https://secret-bass-765.convex.site/?style=people) · [Feelings](https://secret-bass-765.convex.site/?style=feelings) · [Flat](https://secret-bass-765.convex.site/?style=flat) · [Alloy](https://secret-bass-765.convex.site/?style=alloy) · [Visor](https://secret-bass-765.convex.site/?style=visor) · [Baymax](https://secret-bass-765.convex.site/?style=baymax)

## Try Baymax

Choose **Baymax** in **Look**. Open **Act** and try **Wave**, **Fist bump** or **Hug**. Tap **Full body** and drag to turn the figure. Tap **Reset view** to return to the portrait.

Baymax shows emotion through the eyes and posture. The chest light follows speech. With **Talk** on, say “Switch to Baymax” and then “Give me a fist bump.”

Open Baymax directly in [portrait](https://secret-bass-765.convex.site/?style=baymax) or [full-body view](https://secret-bass-765.convex.site/?style=baymax&view=full).

## Try an expression

Choose [Alloy](https://secret-bass-765.convex.site/?style=alloy) in **Look**. Drag to see the narrow faceplate and silver shoulders in profile. Move the light under **Studio light** to catch the blue eyes, or try a wink with **Copy face**. Your People portrait stays intact when you switch back.

All nine styles share the same moods. Open **Emote** and tap **More** if the list is collapsed. Try **Stern**, **Angry**, **Furious** and **Scream** in order. **Skeptical** tilts the head and **Afraid** opens the eyes. Tap a mood again to clear it. Scream is silent. Speech and camera tracking take priority over its jaw pose.

For the charcoal and pink finish, open **Feelings → Colour → Orb**. The colours stay fixed as you change expressions. **Mood colours** restores the automatic palette. [Old Orb links](https://secret-bass-765.convex.site/?style=orb) still work.

## Try the portrait controls

1. Choose **People** and use **Edit People** to customize a portrait. Tap **Copy face** under **More** on a phone or in the dock on desktop. Relax your face for a second and a half. Try a closed kiss, slide it to each side, push out your lower lip, then say “oo.”
2. Open **Settings → Camera and voice settings** to set a new neutral pose, freeze and resume, or adjust smoothing. **Blendshapes** is the default. **Direct rig fit** compares 106 tracked points with the current People mesh. With either method, keep your face in view. The lower-lip motion is inferred and can overlap with a frown. Open [tracker debug](https://secret-bass-765.convex.site/?style=person&trackdebug=1) to see the fit time and distance by region.
3. Under **Look**, enable **Studio light** and drag the light or choose a preset. Raise **Wrinkle detail** to see creases during expressions. Both start off. Sweep stops when reduced motion is enabled.

## Run locally

Use a browser with WebGL2 and install dependencies with Node.js and npm.

```sh
npm ci
npm run dev
```

Run `npm run build` to type-check the TypeScript and build the site in `dist/`. Use `npm run preview` to serve that build locally.

## How it works

- [The renderer](src/engine.ts) draws the scene in WebGL2. [The app](src/main.ts) connects the controls to the scene.
- **Copy face** processes camera frames in the browser. It can share a short expression description with chat when enabled in Settings.
- [Convex HTTP actions](convex/http.ts) handle chat, speech transcription and voice playback. The Vite development server forwards `/api` requests to the live site. Using those features locally consumes the site's service quotas.
