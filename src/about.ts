// The guide lives on its own pages (see scripts/about-docs.ts). The app only links to them
// and forwards the section links the old About modal used.
const pages: Record<string, string> = {
  about: "docs.html", docs: "docs.html", "ab-start": "docs.html",
  layers: "docs/layers.html", "ab-layers": "docs/layers.html",
  "ab-backgrounds": "docs/backgrounds.html",
  "ab-voice": "docs/camera-voice.html",
  share: "docs/share.html", costs: "docs/share.html#costs",
  "ab-own": "docs/own.html",
  credits: "docs/credits.html", sources: "docs/credits.html",
  "credits-and-sources": "docs/credits.html", "ab-credits": "docs/credits.html",
};

function oldLink(): string | null {
  // Static hosting answers /docs with the app, so send it on to the real page.
  if (/^\/docs\/?$/.test(location.pathname)) return pages.docs;
  const hash = location.hash.split("&guide=")[1] ?? location.hash.slice(1);
  return Object.hasOwn(pages, hash) ? pages[hash] : null;
}

function openDocs(): void {
  // A call or conversation ends if this tab leaves, so keep it and use a new tab.
  const busy = document.body.matches(".call-on,.chat-on");
  try { sessionStorage.setItem("avatar-docs-from", location.href); } catch { /* Back falls back to the home page. */ }
  if (busy) window.open("/docs.html", "_blank", "noopener");
  else location.assign("/docs.html");
}

export function initAbout(): void {
  const follow = () => { const page = oldLink(); if (page) location.replace("/" + page); };
  follow();
  window.addEventListener("hashchange", follow);
  for (const id of ["aboutfab", "edit-guide", "info"]) {
    document.getElementById(id)!.addEventListener("click", openDocs);
  }
}
