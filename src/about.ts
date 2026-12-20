// The sidebar and phone selector both navigate the same article.
const reduce = matchMedia("(prefers-reduced-motion:reduce)");

function scrollToSection(body: HTMLElement, target: HTMLElement, smooth = false) {
  const top = body.scrollTop + target.getBoundingClientRect().top - body.getBoundingClientRect().top;
  body.scrollTo({ top, behavior: smooth && !reduce.matches ? "smooth" : "instant" });
}

function openAbout(section?: string): void {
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
  const aliases = new Map([
    ["about", "ab-start"], ["docs", "ab-start"], ["credits", "ab-credits"],
    ["sources", "ab-credits"], ["credits-and-sources", "ab-credits"],
  ]);
  const sections = links.map(a => {
    const id = a.hash.slice(1);
    return body.querySelector<HTMLElement>("#" + (aliases.get(id) ?? id))!;
  });
  function sectionId() {
    const hash = location.hash.split("&guide=")[1] ?? location.hash.slice(1);
    const id = aliases.get(hash) ?? hash;
    return id === "costs" || sections.some(section => section.id === id) ? id : null;
  }
  // Keep the portrait payload intact across guide navigation and reloads.
  function navigate(hash: string) {
    const portrait = location.hash.startsWith("#p=") ? location.hash.split("&guide=")[0] : "";
    const fragment = portrait ? portrait + "&guide=" + hash.slice(1) : hash;
    history.replaceState(history.state, "", fragment);
  }
  function followLink() {
    const id = sectionId();
    if (id) openAbout(id);
    else if (dialog.open) dialog.close();
  }
  window.addEventListener("hashchange", followLink);
  dialog.addEventListener("close", () => {
    if (!dialog.open && sectionId()) {
      const portrait = location.hash.startsWith("#p=") ? location.hash.split("&guide=")[0] : "";
      history.replaceState(history.state, "", location.pathname + location.search + portrait);
    }
  });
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
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      navigate(a.hash);
      scrollToSection(body, sections[i], true);
    });
  });
  picker.onchange = () => {
    navigate(picker.value);
    scrollToSection(body, sections[picker.selectedIndex], true);
  };
  followLink();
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
      navigate("#about");
      openAbout();
      mark();
    });
  }
}
