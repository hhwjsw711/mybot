import type { BroskiScene } from "./engine";

const el = (id: string) => document.getElementById(id)!;

// Face controls can take over from the camera. Live replies own assistant states.
export function initPanelAvailability(scene: BroskiScene): void {
  function update() {
    const camera = el("cambtn").getAttribute("aria-pressed") === "true";
    const chat = document.body.classList.contains("chat-on");
    const demo = document.body.classList.contains("demo-on");
    const note = demo ? "Stop the demo to preview expressions." : "Choosing an expression or state turns off Copy face.";
    for (const b of document.querySelectorAll<HTMLButtonElement>("#feelbtns button, #tray [data-feeling], #actions [data-gesture=angry]")) b.disabled = demo;
    el("moodnote").hidden = !camera && !demo;
    el("moodnote").textContent = note;
    for (const b of document.querySelectorAll<HTMLButtonElement>("#pane-state [data-state]")) b.disabled = demo || chat;
    el("statenote").hidden = !camera && !demo && !chat;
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
  ["Final", "All layers combined on the moving avatar."],
  ["Mesh", "Drag to see how the triangles move with the face and neck."],
  ["Normals", "Surface direction, including skin texture and strand shape."],
  ["Colour", "Pigment before studio lighting and reflections."],
  ["Shadows", "Contact shadows around the eyes, hairline and jaw."],
  ["Light", "Light reflected by skin, eyes and hair."],
  ["Parts", "Drag to blend the coloured parts with the finished avatar."],
] as const;

const partsIndex = layers.length - 1;
function partNames(scene: BroskiScene): void {
  const style = scene.styleId;
  const labels = style === "sila" ? ["Light spikes", "Mirror floor", scene.silaOptions.waves && scene.silaOptions.chamber !== "off" ? "Wall waves" : "", "Pool and rings", "", scene.silaOptions.chamber === "off" ? "" : "Chamber"] : [
    "Head", style === "lumi" ? "" : style === "person" ? "Clothing" : "Body",
    style === "visor" ? "Display and lenses" : "Eyes",
    style === "baymax" ? "Chest light" : scene.mouthOn ? "Mouth" : "",
    style === "person" ? "Hair" : style === "baymax" ? "Limbs" : style === "visi" ? "Accents" : "",
    style === "person" ? "Accessories" : style === "alloy" ? "Joints" : style === "visor" ? "Housing" : style === "lumi" && scene.lumiOptions.glow ? "Edge glow" : style === "baymax" ? "Trim" : "",
  ];
  const colours = ["#f5d9ab", "#1aada0", "#298afa", "#ff5c45", "#faab29", "#384759"];
  el("part-names").replaceChildren(...labels.flatMap((label, i) => {
    if (!label) return [];
    const chip = document.createElement("span");
    chip.style.setProperty("--chip", colours[i]);
    chip.textContent = label;
    return [chip];
  }));
}

export function initMaterials(scene: BroskiScene): void {
  const toggle = el("breakdown") as HTMLButtonElement, box = el("layers");
  const play = document.createElement("button");
  let layer = 0, interval = 0;
  const amount = el("layer-mix") as HTMLInputElement;
  amount.oninput = () => {
    pause();
    el("layer-value").textContent = amount.value + "%";
    if (layer === partsIndex) scene.setMaterial(0, false, amount.valueAsNumber / 100);
    if (layer === 1) {
      scene.setMaterial(1);
      scene.material.meshReveal = amount.valueAsNumber / 100;
    }
  };
  const choices = layers.map(([name], i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    if (i === partsIndex) button.id = "parts-view";
    button.onclick = () => {
      // A tap pins the current slide during playback. A repeat returns to Final.
      const next = !interval && layer === i ? 0 : i;
      pause();
      select(next);
    };
    el("passes").append(button);
    return button;
  });
  function select(i: number, animate = false) {
    layer = i;
    const parts = i === partsIndex;
    el("part-names").hidden = !parts;
    el("layer-control").hidden = !parts && i !== 1;
    if (parts || i === 1) {
      amount.value = "100";
      el("layer-label").textContent = parts ? "Parts colour" : "Mesh reveal";
      el("layer-value").textContent = "100%";
      if (parts) partNames(scene);
    }
    scene.setMaterial(parts ? 0 : i, animate && !parts, parts ? 1 : 0);
    el("passinfo").textContent = layers[i][1];
    choices.forEach((b, k) => b.setAttribute("aria-pressed", String(k === i)));
  }
  function pause() {
    clearInterval(interval); interval = 0;
    play.textContent = "Play breakdown";
    play.setAttribute("aria-pressed", "false");
  }
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function advance() { select((layer + 1) % layers.length, !reduced.matches); }
  function start() {
    play.textContent = "Pause breakdown";
    play.setAttribute("aria-pressed", "true");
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
      const detailed = scene.styleId === "person";
      play.hidden = !detailed;
      choices.forEach((b, i) => { b.hidden = !detailed && i !== 0 && i !== partsIndex; });
      el("passes").classList.toggle("compact", !detailed);
      if (!detailed) select(partsIndex);
      else if (reduced.matches) select(1);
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
    toggle.disabled = scene.isPortrait && !scene.realActive();
    toggle.title = toggle.disabled ? "Waiting for the detailed portrait model" : "";
  }
  const available = new MutationObserver(ready);
  available.observe(el("view"), {attributes:true, attributeFilter:["data-loading-person"]});
  available.observe(el("materials"), {attributes:true, attributeFilter:["data-style"]});
  new MutationObserver(() => {
    if (layer === partsIndex) partNames(scene);
  }).observe(el("mouthtoggle"), {attributes:true, attributeFilter:["aria-pressed"]});
  ready();
}
