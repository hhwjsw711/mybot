import { defineConfig, loadEnv } from "vite";
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";

// Match the pinned model, worklet and runtime. Only load them after mic consent.
mkdirSync("public/vad", { recursive: true });
for (const file of ["silero_vad_v5.onnx", "vad.worklet.bundle.min.js", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) {
  const pkg = file.startsWith("ort-") ? "onnxruntime-web" : "@ricky0123/vad-web";
  copyFileSync("node_modules/" + pkg + "/dist/" + file, "public/vad/" + file);
}

// The About modal (<!--ABOUT-->) carries the one list of credits and sources (<!--SOURCES-->).
const sources = () => ({
  name: "inject-sources",
  transformIndexHtml: (html: string) => {
    const page = html.replace("<!--ABOUT-->", () => readFileSync("src/about.html", "utf8")).replace("<!--SOURCES-->", () => readFileSync("src/sources.html", "utf8"));
    // Static Hosting sets the target deployment before building a fork.
    const cloud = process.env.VITE_CONVEX_URL;
    if (!cloud || !/^https:\/\/[a-z0-9-]+\.convex\.cloud\/?$/.test(cloud)) return page;
    return page.replaceAll("https://secret-bass-765.convex.site", cloud.replace(/\.cloud\/?$/, ".site"));
  },
});

// A clone without its own Convex deployment must never spend the original site's quota.
const site = loadEnv("development", process.cwd()).VITE_CONVEX_SITE_URL;

export default defineConfig({
  base: "./",
  plugins: [sources()],
  build: {
    outDir: "dist",
    target: "es2020",
    rollupOptions: { input: ["index.html", "embed.html"] },
  },
  server: {
    proxy: site ? {
      "/api": {
        target: site,
        changeOrigin: true,
        secure: true,
        configure: (proxy) => {
          proxy.on("proxyReq", (req) => {
            req.setHeader("origin", new URL(site).origin);
            req.removeHeader("referer");
          });
        },
      },
    } : undefined,
  },
});
