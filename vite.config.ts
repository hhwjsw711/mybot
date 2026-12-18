import { defineConfig } from "vite";
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";

// Match the pinned model, worklet and runtime. Only load them after mic consent.
mkdirSync("public/vad", { recursive: true });
for (const file of ["silero_vad_v5.onnx", "vad.worklet.bundle.min.js", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) {
  const pkg = file.startsWith("ort-") ? "onnxruntime-web" : "@ricky0123/vad-web";
  copyFileSync("node_modules/" + pkg + "/dist/" + file, "public/vad/" + file);
}

// One list of credits and sources, used by every closed Credits toggle (<!--SOURCES-->).
const sources = () => ({
  name: "inject-sources",
  transformIndexHtml: (html: string) => html.split("<!--SOURCES-->").join(readFileSync("src/sources.html", "utf8")),
});

// /api/chat and /api/tts only exist on the live Convex site. In npm run dev, forward them there so
// Chat gets AI Gateway replies and ElevenLabs voice. convex/http.ts only accepts its own Origin,
// so the proxy sends that Origin. Local calls count against the live site's daily caps.
const LIVE = "https://secret-bass-765.convex.site";

export default defineConfig({
  base: "./",
  plugins: [sources()],
  build: { outDir: "dist", target: "es2020" },
  server: {
    proxy: {
      "/api": {
        target: LIVE,
        changeOrigin: true,
        secure: true,
        configure: (proxy) => {
          proxy.on("proxyReq", (req) => {
            req.setHeader("origin", LIVE);
            req.removeHeader("referer");
          });
        },
      },
    },
  },
});
