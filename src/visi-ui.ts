import type { Emotion } from "./pad";
import type { BroskiScene, FeelingId } from "./engine";
import { createVisi } from "./visi/state";
import { sharedVisi, visiMood } from "./share-visi";
import { nearestFeeling } from "./visi/pad";
import { mount } from "./visi/render";
import { FIGURES, FIGURE_NAMES, allowed } from "./visi/parts/figure";
import { HEAD_NAMES } from "./visi/parts/heads";
import { BODY_NAMES } from "./visi/parts/bodies";
import { FEELING_NAMES, type FeelingName } from "./visi/feelings";
import { ACTIVITY_NAMES, type Activity } from "./visi/activities";
import { ACCENT_NAMES } from "./visi/accents";

export function initVisi(scene: BroskiScene, panel: HTMLElement): (params: URLSearchParams) => void {
  const initial = sharedVisi(new URLSearchParams(location.search), true, scene.selectedMood);
  let store = initial.store;
  let renderer = mount(scene.canvas, store);
  function section(name: string) {
    const title = document.createElement("h2");
    title.textContent = name;
    panel.append(title);
  }
  function row(name: string, control: HTMLElement) {
    const label = document.createElement("label");
    label.append(name, control);
    panel.append(label);
  }
  function choice<T extends string>(name: string, options: readonly T[], initial: T, change: (v: T) => void) {
    const select = document.createElement("select");
    for (const value of options) select.add(new Option(value.replaceAll("-", " "), value));
    select.value = initial;
    select.onchange = () => change(options.find(x => x === select.value)!);
    row(name, select);
    return select;
  }
  function range(name: string, value: number, min: number, max: number, change?: (n: number) => void) {
    const input = document.createElement("input");
    Object.assign(input, { type: "range", min, max, step: (max-min)/100, value });
    input.oninput = () => change?.(input.valueAsNumber);
    row(name, input);
    return input;
  }
  function toggle(name: string, checked: boolean, change?: () => void) {
    const input = document.createElement("input");
    Object.assign(input, { type: "checkbox", checked });
    input.onchange = change ?? null;
    row(name, input);
    return input;
  }
  section("Visi");
  const figure = choice("Character", FIGURE_NAMES, "visitor", figure => { store.character({figure}); syncParts(); });
  const custom = new Option("Custom", "");
  custom.disabled = true;
  figure.add(custom);
  const head = choice("Head", HEAD_NAMES, store.state.head, head => { store.character({head}); syncParts(); });
  const body = choice("Body", BODY_NAMES, store.state.body, body => { store.character({body}); syncParts(); });
  function syncParts() {
    const s = store.state;
    figure.value = FIGURE_NAMES.find(k => FIGURES[k].head === s.head && FIGURES[k].body === s.body) ?? "";
    head.value = s.head;
    body.value = s.body;
    HEAD_NAMES.forEach((h,i) => head.options[i].disabled = !allowed(h,s.body));
    BODY_NAMES.forEach((b,i) => body.options[i].disabled = !allowed(s.head,b));
  }
  syncParts();
  const form = choice("Form", ["figure","ball"] as const, store.state.form, v => store.form(v));
  const frame = choice("Framing", ["bust","face"] as const, initial.framing, () => {});
  const spikes = range("Spikes", store.state.spikiness, 0, 1, v => store.setSpikiness(v));
  const follow = toggle("Follow pointer", true);
  const still = toggle("Still", matchMedia("(prefers-reduced-motion: reduce)").matches, updateAccent);
  const ball = toggle("Ball while working", true, recolour);
  section("Expression");
  let lastFeeling: FeelingId | null = scene.selectedMood;
  // Visi owns the colour and timing. Keep the shared jaw and head pose in
  // sync when the user picks a feeling here or a timed hold ends.
  function syncPose(value: FeelingName | "rest") {
    const current = value === "rest" ? nearestFeeling(store.state.restingMood) : value;
    lastFeeling = current === "docile" || current === "disdainful" || current === "neutral" ? null : current;
    if (scene.selectedMood !== lastFeeling) scene.setFeeling(lastFeeling);
  }
  const resting = choice("Resting mood", FEELING_NAMES, initial.restingMood, v => {
    store.setRestingMood(v);
    if (!store.state.feeling) syncPose("rest");
  });
  const feeling = choice("Feeling", ["rest", ...FEELING_NAMES] as const, initial.feeling, v => {
    syncPose(v);
    store.feel(v === "rest" ? null : v, { hold: hold.valueAsNumber || undefined, over: fade.valueAsNumber });
  });
  const hold = range("Hold (0 keeps)", 0, 0, 10);
  const fade = range("Transition", 0.6, 0.1, 3);
  const activity = choice("Activity", ACTIVITY_NAMES, "idle", v => store.load({activity:v}));
  const turn = range("Hue", initial.colours.turn, -180, 180);
  turn.onchange = recolour;
  const tint = document.createElement("input");
  tint.type = "color"; tint.value = initial.colours.tint ?? "#ff9955"; tint.onchange = recolour;
  const tinted = toggle("Apply tint", !!initial.colours.tint, recolour);
  row("Tint", tint);
  const palettes = initial.colours.feelings;
  const palette = choice("Edit colours", FEELING_NAMES, "calm", syncPalette);
  const own = toggle("Custom colours", false, changePalette);
  const stops = ["Crown", "Chin", "Body"].map((name, i) => {
    const input = document.createElement("input");
    input.type = "color";
    input.defaultValue = ["#ffca77", "#ea7351", "#488c85"][i];
    input.onchange = changePalette;
    row(name, input);
    return input;
  });
  function syncPalette() {
    const list = palettes[FEELING_NAMES[palette.selectedIndex]];
    own.checked = !!list;
    stops.forEach((input,i) => {
      input.disabled = !list;
      input.value = list?.[i] ?? input.defaultValue;
    });
  }
  function changePalette() {
    const key = FEELING_NAMES[palette.selectedIndex];
    if (own.checked) palettes[key] = stops.map(input => input.value);
    else delete palettes[key];
    syncPalette();
    recolour();
  }
  syncPalette();
  function recolour() {
    const previous = store.state;
    const next = createVisi({ head: previous.head, body: previous.body, ballWhileWorking: ball.checked,
      colours: {feelings: palettes, turn: turn.valueAsNumber, tint: tinted.checked ? tint.value : undefined} });
    next.load(previous);
    renderer.destroy();
    store = next;
    renderer = mount(scene.canvas, store);
  }
  section("Speech accents");
  const accent = choice("Accent", ACCENT_NAMES, "soft-nod", () => {});
  const size = range("Size", 1, 0, 2);
  const speed = range("Speed", 1, 0.25, 2);
  const lead = range("Lead", 0, 0, 2);
  const side = choice("Side", ["auto","left","right"] as const, "auto", () => {});
  const play = document.createElement("button");
  play.id = "visi-accent";
  let priorActivity: Activity | null = null;
  function updateAccent() {
    const unavailable = still.checked ? "Turn off Still to preview" : store.state.form !== "figure" ? "Choose Figure to preview" : "";
    play.disabled = !!unavailable;
    play.textContent = unavailable || (priorActivity ? "Stop accent" : "Preview accent");
    play.setAttribute("aria-pressed", String(!!priorActivity));
  }
  function stopAccent() {
    if (!priorActivity) return;
    renderer.stopAccent();
    store.load({activity: priorActivity});
    priorActivity = null;
    updateAccent();
  }
  // Changing a setting or leaving Look should never leave Visi speaking.
  panel.addEventListener("change", stopAccent, true);
  panel.addEventListener("change", updateAccent);
  const observer = new MutationObserver(() => {
    if (panel.hidden || document.getElementById("pane-look")!.hidden || !document.body.classList.contains("panel-open")) stopAccent();
  });
  observer.observe(panel, {attributes:true, attributeFilter:["hidden"]});
  observer.observe(document.getElementById("pane-look")!, {attributes:true, attributeFilter:["hidden"]});
  observer.observe(document.body, {attributes:true, attributeFilter:["class"]});
  updateAccent();
  play.onclick = () => {
    if (priorActivity) { stopAccent(); return; }
    priorActivity = store.state.activity;
    store.speak();
    store.accent(ACCENT_NAMES[accent.selectedIndex], {size:size.valueAsNumber, speed:speed.valueAsNumber,
      lead:lead.valueAsNumber, side:side.value === "auto" ? undefined : side.value === "left" ? "left" : "right"});
    updateAccent();
  };
  panel.append(play);

  section("Saved characters");
  for (const slot of [1, 2, 3]) {
    const key = "emily.visi." + slot;
    const buttons = document.createElement("div");
    const save = document.createElement("button"), load = document.createElement("button");
    save.textContent = "Save"; load.textContent = "Load";
    try { load.disabled = !localStorage.getItem(key); } catch { load.disabled = save.disabled = true; }
    save.onclick = () => {
      try {
        localStorage.setItem(key, JSON.stringify(store.state));
        load.disabled = false;
      } catch { save.textContent = "Storage full"; }
    };
    load.onclick = () => {
      try {
        stopAccent();
        store.load(JSON.parse(localStorage.getItem(key) ?? "null"));
        syncParts();
        spikes.value = String(store.state.spikiness);
        const saved = store.state.feeling ? nearestFeeling(store.state.feeling) : "rest";
        feeling.value = saved;
        syncPose(saved);
        resting.value = nearestFeeling(store.state.restingMood);
      } catch { load.textContent = "Unavailable"; }
    };
    buttons.append(save,load);
    const line = document.createElement("div");
    line.className = "visi-slot";
    line.append("Slot " + slot, buttons);
    panel.append(line);
  }

  let lastActivity: Activity | undefined;
  // Use the continuous emotion point when Chat, Type or Copy face provides one.
  window.addEventListener("broski:emotion", event => {
    if (scene.styleId !== "visi") return;
    const {pad, feeling: label} = (event as CustomEvent<Emotion>).detail;
    const point = { pleasure: pad.p, arousal: pad.a, dominance: pad.d };
    lastFeeling = label;
    feeling.value = nearestFeeling(point);
    store.feel(point);
  });
  scene.visi = (width, height, level, mouth, pose, projection) => {
    const a = scene.assist;
    const current = scene.isTalking() ? "speaking" : a === "listening" || a === "thinking" ? a :
      a === "loading" || a === "typing" || a === "searching" || a === "reading" ? "working" : "idle";
    if (priorActivity && (current !== lastActivity || !renderer.hasAccent())) stopAccent();
    if (current !== lastActivity) { store.load({ activity: current }); lastActivity = current; }
    if (scene.selectedMood !== lastFeeling) {
      lastFeeling = scene.selectedMood;
      const next = visiMood(lastFeeling);
      feeling.value = next;
      store.feel(next === "rest" ? null : next);
    }
    if (!store.state.feeling && feeling.value !== "rest") {
      feeling.value = "rest";
      syncPose("rest");
    }
    if (activity.value !== store.state.activity) activity.value = store.state.activity;
    if (form.value !== store.state.form) { form.value = store.state.form; updateAccent(); }
    store.voice(level);
    const cam = scene.cameraNow();
    const gaze = scene.visiGaze();
    const target = gaze ? {x:gaze[0], y:gaze[1]} : !follow.checked || Math.abs(cam.yaw)+Math.abs(cam.pitch-0.06)>0.03
      ? {x: Math.sin(cam.yaw), y: Math.sin(cam.pitch-0.06)} : null;
    renderer.update({ mouth, pose, parts: scene.material.parts, framing: frame.value === "face" ? "face" : "bust", still: still.checked, target });
    renderer.draw(width, height, 5.2/cam.dist * projection[0], projection[12], projection[13]);
  };
  return params => {
    const { head, body, form, spikiness } = store.state;
    params.set("head", head);
    params.set("body", body);
    params.set("spikes", String(spikiness));
    if (form === "ball") params.set("form", form);
    if (frame.value === "face") params.set("frame", frame.value);
    if (turn.valueAsNumber) params.set("hue", turn.value);
    if (tinted.checked) params.set("tint", tint.value.slice(1));
    // Share named expressions only. Never include camera or voice measurements.
    const rest = nearestFeeling(store.state.restingMood);
    const active = store.state.feeling ? nearestFeeling(store.state.feeling) : "rest";
    if (rest !== "neutral") params.set("vrest", rest);
    if (scene.selectedMood === lastFeeling && active !== visiMood(lastFeeling)) params.set("vfeel", active);
    for (const name of FEELING_NAMES) {
      const list = palettes[name];
      if (list) params.set("v_" + name, list.map(hex => hex.slice(1)).join(""));
    }
  };
}
