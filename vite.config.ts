import { defineConfig } from "vite";
import { readFileSync } from "node:fs";

// One list of credits and sources, used by every closed Credits toggle (<!--SOURCES-->).
const sources = () => ({
  name: "inject-sources",
  transformIndexHtml: (html: string) => html.split("<!--SOURCES-->").join(readFileSync("src/sources.html", "utf8")),
});

export default defineConfig({ base: "./", plugins: [sources()], build: { outDir: "dist", target: "es2020" } });
