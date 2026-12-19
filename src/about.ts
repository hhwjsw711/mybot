// The sidebar and phone selector both navigate the same article.
const reduce = matchMedia("(prefers-reduced-motion:reduce)");

function scrollToSection(body: HTMLElement, target: HTMLElement, smooth = false) {
  const top = body.scrollTop + target.getBoundingClientRect().top - body.getBoundingClientRect().top;
  body.scrollTo({ top, behavior: smooth && !reduce.matches ? "smooth" : "instant" });
}

export function openAbout(section?: string): void {
  const dialog = document.querySelector<HTMLDialogElement>("#about")!;
  if (!dialog.open) dialog.showModal();
  const body = dialog.querySelector<HTMLElement>(".ab-body")!;
  const target = section ? body.querySelector<HTMLElement>("#" + CSS.escape(section)) : null;
  if (!target) { body.scrollTop = 0; return; }
  const group = target.closest("details");
  if (group) group.open = true;
  requestAnimationFrame(() => scrollToSection(body, target));
}

export function initAbout(): void {
  const dialog = document.querySelector<HTMLDialogElement>("#about")!;
  const body = dialog.querySelector<HTMLElement>(".ab-body")!;
  const picker = dialog.querySelector<HTMLSelectElement>(".ab-picker select")!;
  const links = [...dialog.querySelectorAll<HTMLAnchorElement>(".ab-nav a")];
  const sections = links.map(a => body.querySelector<HTMLElement>(a.hash)!);
  function mark() {
    if (!dialog.open) return;
    const atEnd = body.scrollTop + body.clientHeight >= body.scrollHeight - 2;
    const top = body.getBoundingClientRect().top + 24;
    let current = 0;
    for (const [i, section] of sections.entries()) {
      if (section.getBoundingClientRect().top <= top) current = i;
    }
    if (atEnd) current = sections.length - 1;
    if (links[current].hasAttribute("aria-current")) return;
    picker.selectedIndex = current;
    for (const link of links) link.removeAttribute("aria-current");
    const active = links[current];
    active.setAttribute("aria-current", "true");
    active.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  links.forEach((a, i) => {
    picker.add(new Option(a.textContent!, a.hash));
    a.addEventListener("click", e => {
      e.preventDefault();
      scrollToSection(body, sections[i], true);
    });
  });
  picker.onchange = () => scrollToSection(body, sections[picker.selectedIndex], true);
  body.addEventListener("scroll", mark, { passive: true });
  new ResizeObserver(mark).observe(body);
  dialog.addEventListener("click", e => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener("keydown", e => e.stopPropagation());
  document.getElementById("about-close")!.onclick = () => dialog.close();
  for (const id of ["aboutfab", "edit-guide", "info"]) {
    const button = document.getElementById(id)!;
    button.addEventListener("click", () => {
      // From More the real Settings button is hidden. Focus returns to More.
      if (button.getClientRects().length) button.focus({ preventScroll: true });
      openAbout();
      mark();
    });
  }
}
