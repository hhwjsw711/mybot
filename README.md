# Broski 3D playground

Static app: Vite + TypeScript, raw WebGL2 (no three.js, no runtime dependencies, no API keys, no network calls).

    npm install
    npm run build     # type-checks, then writes dist/ (static files, relative paths)
    npm run dev       # local dev server

Deploy the contents of dist/ to any static host. Source lives in src/ (engine.ts = renderer, gestures, styles; main.ts = UI).
Reference stills/videos are in ../refs/. Test screenshots (headless Chrome) are in ../test/.
