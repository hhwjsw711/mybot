import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// Every page advertises the same image. Change its URL whenever the artwork changes.
const version = createHash("sha256").update(readFileSync("public/og.png")).digest("hex").slice(0, 10);
const alt = "Five expressive faces from the launch film behind a bright yellow mybot.wtf wordmark.";
const escape = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export function socialCard(
  origin: string,
  path: string,
  title: string,
  description: string,
  type: "website" | "article" = "website",
) {
  const url = escape(new URL(path, origin).href);
  const image = escape(new URL("/og.png?v=" + version, origin).href);
  const name = escape(title),
    summary = escape(description);
  return `<title>${name}</title>
<meta name="description" content="${summary}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="mybot.wtf">
<meta property="og:title" content="${name}">
<meta property="og:description" content="${summary}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:type" content="image/png">
<meta property="og:image:alt" content="${alt}">
<meta property="og:locale" content="en_US">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${name}">
<meta name="twitter:description" content="${summary}">
<meta name="twitter:image" content="${image}">
<meta name="twitter:image:alt" content="${alt}">`;
}
