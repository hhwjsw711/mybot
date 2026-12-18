import type { BroskiScene } from "./engine";

const el = (id: string) => document.getElementById(id)!;

// Inputs owned by a live camera or conversation cannot be previewed independently.
export function initPanelAvailability(scene: BroskiScene): void {
  function update() {
    const camera = el("cambtn").getAttribute("aria-pressed") === "true";
    const chat = document.body.classList.contains("chat-on");
    const demo = document.body.classList.contains("demo-on");
    const manual = camera || demo;
    const note = demo ? "Stop the demo to preview expressions." : "Turn off Copy face to preview expressions.";
    for (const b of document.querySelectorAll<HTMLButtonElement>("#feelbtns button, #tray [data-feeling], #actions [data-gesture=angry]")) b.disabled = manual;
    if (manual) scene.releaseAngry();
    el("moodnote").hidden = !manual;
    el("moodnote").textContent = note;
    for (const b of document.querySelectorAll<HTMLButtonElement>("#pane-state [data-state]")) b.disabled = manual || chat;
    el("statenote").hidden = !manual && !chat;
    el("statenote").textContent = chat ? "End chat to preview assistant states." : note;
    const bg = document.querySelector<HTMLInputElement>('#pickers [data-key="bg"]')!;
    bg.disabled = scene.bgOn;
    bg.title = scene.bgOn ? "Turn off Background to use the solid colour." : "Background colour";
    bg.parentElement!.title = bg.title;
    const test = el("voicetest") as HTMLButtonElement;
    test.disabled = chat;
    test.title = chat ? "End chat to preview a voice." : "";
  }
  const observer = new MutationObserver(update);
  for (const node of [document.body, el("cambtn"), el("bgswitch")]) {
    observer.observe(node, { attributes: true, attributeFilter: ["class", "aria-pressed"] });
  }
  update();
}

// The layer numbers match the shared shader in person-real-shaders.ts.
const layers = [
  ["Final", "All layers combined on the moving portrait."],
  ["Mesh", "The triangles that deform with the face and neck."],
  ["Normals", "Surface direction, including skin texture and strand shape."],
  ["Colour", "Pigment before studio lighting and reflections."],
  ["Shadows", "Contact shadows around the eyes, hairline and jaw."],
  ["Light", "Light reflected by skin, eyes and hair."],
] as const;

export function initMaterials(scene: BroskiScene): void {
  const toggle = el("breakdown") as HTMLButtonElement, box = el("layers");
  const play = document.createElement("button");
  let layer = 0, interval = 0;
  const choices = layers.map(([name], i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    button.onclick = () => { pause(); select(i); };
    el("passes").append(button);
    return button;
  });
  function select(i: number, animate = false) {
    layer = i;
    scene.setMaterial(i, animate);
    el("passinfo").textContent = layers[i][1];
    choices.forEach((b, k) => b.setAttribute("aria-pressed", String(k === i)));
  }
  function pause() {
    clearInterval(interval); interval = 0;
    play.textContent = "Play breakdown";
  }
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function advance() { select((layer + 1) % layers.length, !reduced.matches); }
  function start() {
    play.textContent = "Pause breakdown";
    advance();
    interval = window.setInterval(advance, 2800);
  }
  play.type = "button";
  play.onclick = () => { if (interval) { pause(); select(layer); } else start(); };
  box.append(play);
  toggle.onclick = () => {
    box.hidden = !box.hidden;
    toggle.setAttribute("aria-expanded", String(!box.hidden));
    pause(); select(0);
    if (!box.hidden) {
      if (reduced.matches) select(1);
      else start();
    }
  };
  // Don't leave a diagnostic pass running after leaving the inspector.
  const reset = () => { if (!box.hidden) toggle.click(); };
  el("person").addEventListener("editoropen", reset);
  const observer = new MutationObserver(() => {
    if (el("pane-look").hidden || !document.body.classList.contains("panel-open")) reset();
  });
  observer.observe(el("pane-look"), {attributes:true, attributeFilter:["hidden"]});
  observer.observe(document.body, {attributes:true, attributeFilter:["class"]});
  function ready() {
    if (scene.styleId !== "person") return;
    toggle.disabled = !scene.realActive();
    toggle.title = toggle.disabled ? "Requires the detailed People model" : "";
  }
  new MutationObserver(ready).observe(el("view"), {attributes:true, attributeFilter:["data-loading-person"]});
  ready();
}
