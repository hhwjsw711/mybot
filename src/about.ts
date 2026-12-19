// One modal holds the guide, credits and sources. Its markup lives in src/about.html
// and src/sources.html, so new features and links are added in one place.
const reduce = matchMedia("(prefers-reduced-motion:reduce)");

export function openAbout(section?: string): void {
  const dialog = document.querySelector<HTMLDialogElement>("#about")!;
  if (!dialog.open) dialog.showModal();
  const body = dialog.querySelector<HTMLElement>(".ab-body")!;
  const target = section ? dialog.querySelector<HTMLElement>("#" + CSS.escape(section)) : null;
  if (!target) { body.scrollTop = 0; return; }
  const group = target.closest("details");
  if (group) group.open = true;
  // Measure after the modal and any opened group have laid out.
  requestAnimationFrame(() => { body.scrollTop = target.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop; });
}

export function initAbout(): void {
  const dialog = document.querySelector<HTMLDialogElement>("#about")!;
  const body = dialog.querySelector<HTMLElement>(".ab-body")!;
  const nav = dialog.querySelector<HTMLElement>(".ab-nav")!;
  const links = [...dialog.querySelectorAll<HTMLAnchorElement>(".ab-nav a")];
  const sections = links.map(a => dialog.querySelector<HTMLElement>(a.getAttribute("href")!)!);
  function mark() {
    // The last section can be shorter than the scroller, so the end of the page selects it.
    const atEnd = body.scrollTop + body.clientHeight >= body.scrollHeight - 2;
    let current = 0;
    sections.forEach((s, i) => { if (s.offsetTop - body.offsetTop <= body.scrollTop + 40) current = i; });
    if (atEnd && body.scrollTop > 0) current = sections.length - 1;
    links.forEach((a, i) => {
      if (i === current) {
        if (a.getAttribute("aria-current") === "true") return;
        a.setAttribute("aria-current", "true");
        // Move only the chip row. scrollIntoView here would cancel a smooth jump in the article.
        nav.scrollTo({ left: a.offsetLeft - nav.offsetLeft - 14 });
      } else a.removeAttribute("aria-current");
    });
  }
  links.forEach((a, i) => a.addEventListener("click", e => {
    // Keep the address bar for look links. Section jumps stay inside the modal.
    e.preventDefault();
    body.scrollTo({ top: sections[i].offsetTop - body.offsetTop, behavior: reduce.matches ? "instant" : "smooth" });
  }));
  body.addEventListener("scroll", mark, { passive: true });
  dialog.addEventListener("click", e => { if (e.target === dialog) dialog.close(); });
  // Page shortcuts such as Space and the number keys must not act behind the modal.
  dialog.addEventListener("keydown", e => e.stopPropagation());
  dialog.querySelector<HTMLButtonElement>("#about-close")!.onclick = () => dialog.close();
  document.getElementById("info")!.addEventListener("click", () => { openAbout(); mark(); });
  mark();
}
