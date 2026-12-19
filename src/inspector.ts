// Keep the selected item in the last slot if it falls outside the compact grid.
export function compactPicker(toggle: HTMLElement, buttons: HTMLButtonElement[], limit: number, name: string) {
  let expanded = false;
  function draw() {
    const active = buttons.findIndex(button => button.getAttribute("aria-pressed") === "true");
    const count = active >= limit ? limit - 1 : limit;
    buttons.forEach((button, i) => {
      button.hidden = !expanded && i >= count && i !== active;
    });
    const label = expanded ? "Show less" : "All " + buttons.length;
    toggle.textContent = label;
    toggle.setAttribute("aria-label", label + " " + name);
    toggle.setAttribute("aria-expanded", String(expanded));
    toggle.hidden = buttons.length <= limit;
  }
  toggle.onclick = () => {
    expanded = !expanded;
    draw();
  };
  draw();
  return draw;
}
