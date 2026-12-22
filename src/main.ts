import { initMemory } from "./memory";
import { initIntro } from "./intro";
import { compactPicker } from "./inspector";
import { initStudio } from "./studio";
import { initClips } from "./clips";
import { initTrackHud } from "./trackhud";
import { FEELING_PAD, faceLabel, lastEmotion, mixAt, nearestFeeling, padFromFace, padOfMix } from "./pad";
import { initTooltips } from "./tooltips";
import { initClean } from "./clean";
import { initPip } from "./pip";
import { initBackgrounds } from "./backgrounds";
import { initDemo } from "./demo";
import { ASSIST_STATES, BAYMAX_ACTIONS, PARTY_ACTIONS, BroskiScene, COLOR_KEYS, FEELINGS, STYLES, SWATCHES } from "./engine";
import type { AssistState } from "./engine";
import { initEmote } from "./emote";
import { readLumi, type LumiOptions } from "./lumi";
import { readSila, type SilaOptions } from "./sila";
import { initLive } from "./live";
import { initScope } from "./scope";
import { initToast, toast } from "./modes";
import { initReplay } from "./replay";
import { initPanelAvailability } from "./panel";
import { initPortraitLight } from "./portrait-light";
import { initPerson } from "./person-ui";
import { applyLook, initShareLook, sharedStyle } from "./share-look";
import { initAbout } from "./about";
import { initDuo } from "./duo";
import { initCall } from "./call";
import type { ColorKey, FeelingId, GestureId, StyleId } from "./engine";

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("view");
let scene: BroskiScene;
try {
  scene = new BroskiScene(canvas);
} catch (e) {
  document.body.innerHTML = '<p style="padding:24px;font:16px system-ui">This demo needs WebGL2, which this browser does not provide.</p>';
  throw e;
}
(window as unknown as { broski: BroskiScene }).broski = scene;
initIntro();
// Shared links take precedence over the saved style. Keep the original IDs for compatibility.
const STYLE_KEY = "broski-style";
// 'orb' remains a valid saved look and link, but is now a colour of Feelings.
const lookParams = new URLSearchParams(location.search);
function saveStyle(): void {
  try { localStorage.setItem(STYLE_KEY, scene.savedStyle); } catch { /* storage blocked */ }
}
function initialStyle(): StyleId {
  const style = sharedStyle(lookParams.get("style"));
  if (style) return style;
  try { return sharedStyle(localStorage.getItem(STYLE_KEY)) ?? "feelings"; } catch { /* storage blocked */ }
  return "feelings";
}
// Lumi remembers its own options. A shared link still wins, in applyLook below.
const LUMI_KEY = "broski-lumi";
try { scene.setLumi(readLumi(JSON.parse(localStorage.getItem(LUMI_KEY) ?? "{}") ?? {})); } catch { /* storage blocked or damaged */ }
const SILA_KEY = "broski-sila";
try { scene.setSila(readSila(JSON.parse(localStorage.getItem(SILA_KEY) ?? "{}") ?? {})); } catch { /* storage blocked or damaged */ }
const initial = initialStyle();
if (scene.savedStyle !== initial) scene.setStyle(initial);
const moodColour = $("mood-colour"), orbColour = $("orb-colour");
moodColour.onclick = () => { scene.setOrb(false); saveStyle(); };
orbColour.onclick = () => { scene.setOrb(!scene.orbOn); saveStyle(); };
const pickers = new Map<ColorKey, HTMLInputElement>();
for (const { key, label } of COLOR_KEYS) {
  const l = document.createElement("label"); l.textContent = label;
  const i = document.createElement("input"); i.type = "color"; i.dataset.key = key; i.title = label;
  i.addEventListener("input", () => {
    scene.setColor(key, i.value);
    if (scene.styleId === "feelings") saveStyle();
    syncControls();
  });
  l.appendChild(i); $("pickers").appendChild(l); pickers.set(key, i);
}
for (const s of SWATCHES) {
  const b = document.createElement("button"); b.setAttribute("aria-label", s.name); b.title = s.name;
  b.style.backgroundImage = `linear-gradient(150deg, ${s.colors.headStart}, ${s.colors.headMid}, ${s.colors.headEnd})`;
  b.addEventListener("click", () => {
    scene.applySwatch(s);
    if (scene.styleId === "feelings") saveStyle();
    syncControls();
  });
  $("swatches").appendChild(b);
}
const styleBtns = new Map<StyleId, HTMLButtonElement>();
const railOrder: StyleId[] = ["broski", "visi", "lumi", "person", "clay", "feelings", "sila", "visor", "baymax"];
// Still a full style for links, saved looks, voice, Duo and calls. The quick tray leaves it to the editor.
const editorOnly: StyleId[] = ["alloy"];
const allStyles = [...railOrder, ...editorOnly];
const RAIL = allStyles.map(id => STYLES.find(style => style.id === id)!);
function chooseStyle(id: StyleId | "next"): void {
  const style = id === "next" ? railOrder[(railOrder.indexOf(scene.styleId) + 1) % railOrder.length] : id;
  // A selected radio must not reset colours or open a different tool.
  if (style === scene.styleId || style === scene.savedStyle) return;
  scene.clearPreview();
  scene.setStyle(style);
  saveStyle();
}
const finishes = document.querySelectorAll<HTMLButtonElement>("#gloss-finish [data-finish]");
for (const b of finishes) b.onclick = () => { scene.setFlat(b.dataset.finish === "flat"); saveStyle(); };
const lumiChoices = document.querySelectorAll<HTMLButtonElement>("#lumi-options [data-shape], #lumi-options [data-colour]");
const lumiGlow = $("lumi-glow");
function chooseLumi(options: Partial<LumiOptions>): void {
  scene.setLumi(options);
  try { localStorage.setItem(LUMI_KEY, JSON.stringify(scene.lumiOptions)); } catch { /* storage blocked */ }
}
for (const b of lumiChoices) b.onclick = () => chooseLumi(readLumi(b.dataset));
lumiGlow.onclick = () => chooseLumi({ glow: !scene.lumiOptions.glow });
const silaChoices = document.querySelectorAll<HTMLButtonElement>("#sila-options button");
function chooseSila(options: Partial<SilaOptions>): void {
  scene.setSila(options);
  try { localStorage.setItem(SILA_KEY, JSON.stringify(scene.silaOptions)); } catch { /* storage blocked */ }
}
for (const b of silaChoices) b.onclick = () => chooseSila(readSila(b.dataset));
$("lumi-spin").onclick = () => fire("spin");
for (const s of RAIL) {
  const b = document.createElement("button"); b.textContent = s.id === "person" ? "People" : s.name; b.dataset.style = s.id;
  b.addEventListener("click", () => chooseStyle(s.id));
  $("styles").appendChild(b); styleBtns.set(s.id, b);
}
function takeFaceControl(): void {
  scopeDbg.cancelAutoMirror();
  if (document.body.classList.contains("emote-on")) $("em-close").click();
  if (document.body.classList.contains("demo-on")) $("demo-stop").click();
  if (!$("reports").hidden) $("rp-close").click();
  if (live.mimicState() !== "off") {
    live.setMimic(false);
    toast("Copy face off. You control the expression.");
  }
  // A call still owns speech, even while the user chooses a different mood.
  if (!document.body.classList.contains("chat-on")) scene.setAssist(null);
}
function chooseMood(id: FeelingId): void {
  const next = scene.selectedMood === id ? null : id;
  takeFaceControl();
  scene.clearPreview();
  scene.setFeeling(next);
  syncActions();
}
// Prioritize the inspector's first two rows without changing Emote shortcuts.
const feelBtns = new Map<FeelingId, HTMLButtonElement>();
const firstMoods: FeelingId[] = ["calm", "warm", "curious", "delighted", "thinking", "startled", "angry", "bashful"];
const moods = new Map(FEELINGS.map(f => [f.id, f]));
for (const id of new Set([...firstMoods, ...moods.keys()])) {
  const f = moods.get(id)!;
  const b = document.createElement("button"); b.textContent = f.label; b.dataset.feeling = f.id;
  b.addEventListener("click", () => { chooseMood(f.id); }); $("feelbtns").appendChild(b); feelBtns.set(f.id, b);
}
const syncMoodGrid = compactPicker($("mood-toggle"), [...feelBtns.values()], 8, "moods");
let lastMood: FeelingId | null | undefined;
for (const k of ["shading", "gloss", "glowAmt"] as const) {
  $<HTMLInputElement>(k).addEventListener("input", (e) => scene.setNum(k, parseFloat((e.target as HTMLInputElement).value)));
}
$("melt").addEventListener("click", () => { scene.setMeltHold(!scene.isMeltHeld()); syncControls(); });
$("task").addEventListener("click", () => { scene.runTask(scene.taskActive ? 0 : 3); syncControls(); });
$<HTMLInputElement>("meltThink").addEventListener("change", (e) => { scene.meltOnThinking = (e.target as HTMLInputElement).checked; });

// Visor has a fixed shell. Only its display and glass are adjustable.
const displayLights = $("visor-light").querySelectorAll<HTMLButtonElement>("button");
const polish = $<HTMLInputElement>("visor-polish");
for (const light of displayLights) {
  light.style.setProperty("--light", light.dataset.light!);
  light.onclick = () => { scene.setColor("eye", light.dataset.light!); syncControls(); };
}
polish.oninput = () => scene.setNum("gloss", polish.valueAsNumber);

// Keep the arm gestures and the shot selector within reach in Look and Act.
const baymaxRows = ["blurb", "quickacts", "panelacts"].map(id => {
  const row = document.createElement("div");
  row.className = "baymax-actions";
  row.setAttribute("role", "group");
  row.setAttribute("aria-label", "Baymax");
  for (const { id, label } of BAYMAX_ACTIONS) {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.gesture = id;
    b.textContent = label;
    b.onclick = () => fire(id);
    row.append(b);
  }
  const body = document.createElement("button");
  body.type = "button"; body.textContent = "Full body";
  body.onclick = () => scene.showBody(!scene.showingBody);
  row.append(body);
  $(id).before(row);
  return { row, body };
});

let visiLoading = false;
let shareVisi: ((params: URLSearchParams) => void) | undefined;
function syncControls(): void {
  const panel = $("visi-options");
  panel.hidden = scene.styleId !== "visi";
  // Keep keyboard order and clipboard feedback together when switching styles.
  const share = $("share-look");
  if (!panel.hidden) {
    if (share.nextElementSibling) $("pane-look").append(share);
  } else if (share.previousElementSibling !== $("look-library")) {
    $("look-library").after(share);
  }
  const people = scene.styleId === "person";
  const visor = scene.styleId === "visor";
  const baymax = scene.styleId === "baymax";
  const lumi = scene.styleId === "lumi";
  const sila = scene.styleId === "sila";
  $("surface-controls").hidden = !panel.hidden || scene.isPortrait || visor || baymax || lumi || sila;
  $("gloss-finish").hidden = scene.styleId !== "broski";
  for (const b of finishes) b.setAttribute("aria-pressed", String((b.dataset.finish === "flat") === scene.flatOn));
  $("lumi-options").hidden = !lumi;
  for (const b of document.querySelectorAll<HTMLButtonElement>(".lumi-act")) b.hidden = !lumi;
  if (lumi) {
    const { shape, colour, glow } = scene.lumiOptions;
    for (const b of lumiChoices) b.setAttribute("aria-pressed", String(b.dataset.shape ? b.dataset.shape === shape : b.dataset.colour === colour));
    lumiGlow.setAttribute("aria-pressed", String(glow));
  }
  $("sila-options").hidden = !sila;
  document.body.classList.toggle("sila", sila);
  if (sila) {
    const picked = scene.silaOptions;
    for (const b of silaChoices) {
      const choice = readSila(b.dataset), key = Object.keys(choice)[0] as keyof SilaOptions;
      b.setAttribute("aria-pressed", String(choice[key] === picked[key]));
      // The waves are light on the walls, so they need a chamber to land on.
      if (key === "waves") b.disabled = picked.chamber === "off";
    }
  }
  for (const {row, body} of baymaxRows) {
    if (row.hidden === baymax) row.hidden = !baymax;
    body.setAttribute("aria-pressed", String(scene.showingBody));
  }
  $("feelings-colour").hidden = scene.styleId !== "feelings";
  moodColour.setAttribute("aria-pressed", String(scene.moodColoursOn));
  orbColour.setAttribute("aria-pressed", String(scene.orbOn));
  $("visor-options").hidden = !visor;
  if (visor) {
    const eye = scene.getColors().eye;
    for (const light of displayLights) light.setAttribute("aria-pressed", String(light.dataset.light === eye));
    polish.value = String(scene.getNum("gloss"));
  }
  $("portrait-light").hidden = !scene.isPortrait;
  const materials = $("materials");
  if (materials.dataset.style !== scene.styleId) materials.dataset.style = scene.styleId;
  $("camfit").hidden = !scene.isPortrait;
  const edit = $("lookedit"), label = people ? "Edit People" : "Edit look";
  edit.lastChild!.textContent = label;
  edit.setAttribute("aria-label", label);
  edit.classList.toggle("people", people);
  if (!panel.hidden && !visiLoading) {
    visiLoading = true;
    void import("./visi-ui").then(({ initVisi }) => {
      shareVisi = initVisi(scene, panel, takeFaceControl);
    }).catch(error => {
      console.warn(error); panel.textContent = "Visi could not load. Reload to retry.";
    });
  }
  const c = scene.getColors();
  // A solid canvas has no backdrop preset to supply its contrast information.
  const rgb = parseInt(c.bg.slice(1), 16);
  const brightness = .299 * (rgb >> 16) + .587 * ((rgb >> 8) & 255) + .114 * (rgb & 255);
  // Duo view's hologram look paints its own black stage over the canvas colour.
  const black = document.body.classList.contains("duo-black");
  $("topbar").classList.toggle("dark-canvas", black || brightness < 132);
  $("topbar").classList.toggle("mid-canvas", !black && brightness >= 132 && brightness < 212);
  const loading = $("person-load"), message = people ? "Loading People…" : "Loading Alloy…";
  if (scene.isPortrait && loading.textContent !== message) loading.textContent = message;
  [...$("swatches").children].forEach((b,i) => {
    b.setAttribute("aria-pressed", String(COLOR_KEYS.every(({key}) => SWATCHES[i].colors[key] === c[key])));
  });
  for (const [k, i] of pickers) i.value = c[k];
  for (const k of ["shading", "gloss", "glowAmt"] as const) $<HTMLInputElement>(k).value = String(scene.getNum(k));
  for (const [id, b] of styleBtns) b.classList.toggle("on", id === scene.styleId);
  for (const [id, b] of styleBtns) { const on = id === scene.styleId; b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; }
  // With an editor-only style active, the tray still needs a button the keyboard can land on.
  if (editorOnly.includes(scene.styleId)) styleBtns.get(railOrder[0])!.tabIndex = 0;
  for (const [id, b] of feelBtns) {
    b.classList.toggle("on", id === scene.selectedMood);
    b.setAttribute("aria-pressed", String(id === scene.selectedMood));
  }
  if (lastMood !== scene.selectedMood) {
    lastMood = scene.selectedMood;
    syncMoodGrid();
  }
  const name = styleBtns.get(scene.styleId)!.textContent!;
  if ($("style-name").textContent !== name) {
    $("style-name").textContent = name;
    $("peek").querySelector("b")!.textContent = name;
  }
  $("portrait-library").hidden = $("look-camera").hidden = !people;
  $("melt").setAttribute("aria-pressed", String(scene.isMeltHeld()));
  $("task").setAttribute("aria-pressed", String(scene.taskActive));
  $("blurb").textContent = scene.styleDef.blurb;
  $("feel").hidden = scene.styleId !== "feelings";
  $("melt").classList.toggle("on", scene.isMeltHeld());
}
syncControls();

// Joystick: one stick turns the head and moves the body (look target + locomotion, -1..1).
// Pointer events cover touch, mouse and pen; pointer capture keeps the drag while the pointer leaves the pad.
const joy = $("joy"), knob = $("knob");
let joyPointer: number | null = null;
const JOY_RANGE = 0.32; // knob travel as a fraction of pad width
const joyMove = (e: PointerEvent): void => {
  const r = joy.getBoundingClientRect();
  let x = ((e.clientX - r.left) / r.width) * 2 - 1, y = ((e.clientY - r.top) / r.height) * 2 - 1;
  const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  knob.classList.remove("spring");
  knob.style.transform = "translate(" + x * r.width * JOY_RANGE + "px," + y * r.width * JOY_RANGE + "px)";
  scene.joystick(x * 1.1, -y * 1.1);
};
const joyUp = (e: PointerEvent): void => {
  if (joyPointer === null || e.pointerId !== joyPointer) return;
  joyPointer = null;
  if (joy.hasPointerCapture(e.pointerId)) joy.releasePointerCapture(e.pointerId);
  knob.classList.add("spring");
  knob.style.transform = "";
  scene.joystickRelease();
};
joy.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  if (joyPointer !== null) return;
  joyPointer = e.pointerId;
  joy.setPointerCapture(e.pointerId);
  joyMove(e);
});
joy.addEventListener("pointermove", (e) => { if (e.pointerId === joyPointer) { e.preventDefault(); joyMove(e); } });
joy.addEventListener("pointerup", joyUp); joy.addEventListener("pointercancel", joyUp); joy.addEventListener("lostpointercapture", joyUp);
joy.addEventListener("contextmenu", (e) => e.preventDefault());

// Give each look its own swatch.
for (const [id, b] of styleBtns) {
  const sw = document.createElement("span"); sw.className = "swatch sw-" + id; sw.setAttribute("aria-hidden", "true");
  if (id === "baymax") {
    sw.innerHTML = `<svg viewBox="0 0 40 40" fill="#f9fbff">
      <path d="M1 41Q3 24 20 21Q37 24 39 41"/>
      <ellipse cx="20" cy="17" rx="14.7" ry="10.3" fill="#c4ceda"/>
      <ellipse cx="20" cy="15.7" rx="14.5" ry="10"/>
      <path d="M13.5 17h13" stroke="#111317" stroke-width="1.1"/>
      <g fill="#111317"><circle cx="13.5" cy="17" r="2.1"/><circle cx="26.5" cy="17" r="2.1"/></g>
      <circle cx="27" cy="32" r="3.1" stroke="#c4ceda"/>
    </svg>`.replace(/>\s+</g, "><");
  }
  if (id === "lumi") {
    sw.innerHTML = '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="20" fill="#b5ebff"/><circle cx="20" cy="20" r="16" fill="#36ccff"/><circle cx="20" cy="20" r="13.5" fill="#0a70ff"/><g fill="#fff"><rect x="13" y="14.5" width="4" height="8" rx="2"/><rect x="23" y="14.5" width="4" height="8" rx="2"/></g><path d="M17 26q3 2 6 0" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/></svg>';
  }
  if (id !== "baymax" && id !== "lumi") {
    sw.classList.add("style-preview");
    sw.style.backgroundImage = "url(/styles/" + id + ".webp)";
  }
  const lab = document.createElement("span"); lab.className = "rlab"; lab.textContent = b.textContent;
  b.textContent = ""; b.append(sw, lab);
  b.setAttribute("role", "radio"); b.setAttribute("aria-label", lab.textContent ?? "");
}

initAbout();

// Quick actions light up only while the gesture plays. The mood row owns lasting selections.
const ACTIONS: { id: GestureId; key: string }[] = [{ id: "smile", key: "1" }, { id: "nod", key: "2" }, { id: "angry", key: "3" }, { id: "winkRight", key: "4" }];
const actBtns = [...document.querySelectorAll<HTMLButtonElement>("#actions .act[data-gesture]")];
function fire(g: GestureId): void {
  if (g !== "spin" && !BAYMAX_ACTIONS.some(action => action.id === g)) takeFaceControl();
  scene.toggleGesture(g);
  syncActions();
}
for (const b of actBtns) {
  b.addEventListener("click", () => fire(b.dataset.gesture as GestureId));
}
function syncActions(): void {
  const active = new Set(scene.activeGestures(false));
  for (const b of actionButtons) {
    const on = active.has(b.dataset.gesture!);
    if (b.getAttribute("aria-pressed") === String(on)) continue;
    b.setAttribute("aria-pressed", String(on));
    b.classList.toggle("playing", on);
  }
  const task = $("task");
  if (task.getAttribute("aria-pressed") !== String(scene.taskActive)) task.setAttribute("aria-pressed", String(scene.taskActive));
}

// Emote wheel: gestures and shared moods. Drag to an item and release, or tap to open then tap an item.

// Mood tokens for the feelings bar: a small face glyph (eyes + mouth) per feeling, drawn in currentColor.
const eye = (cx: number, kind: "dot" | "happy" | "wide" | "angry" | "sad" | "half" | "up" | "raised"): string => {
  if (kind === "happy") return '<path d="M' + (cx - 3.2) + ' 12.2q3.2 -4.4 6.4 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
  if (kind === "angry" || kind === "sad") {
    const down = (kind === "angry") === (cx < 20);
    return `<path d="M${cx - 3.2} ${down ? "10l6.4 3" : "13l6.4 -3"}" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>`;
  }
  if (kind === "raised") return `<path d="M${cx - 3} 9q3-3 6 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="${cx + 1}" cy="13" r="2.1" fill="currentColor"/>`;
  if (kind === "wide") return '<circle cx="' + cx + '" cy="11" r="3.3" fill="none" stroke="currentColor" stroke-width="1.8"/>';
  if (kind === "half") return '<path d="M' + (cx - 3.2) + ' 11.4h6.4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>';
  if (kind === "up") return '<circle cx="' + (cx + 1) + '" cy="9.4" r="2.1" fill="currentColor"/>';
  return '<circle cx="' + cx + '" cy="11" r="2.1" fill="currentColor"/>';
};
const face = (l: Parameters<typeof eye>[1], r: Parameters<typeof eye>[1], mouth: string): string =>
  '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18.2" fill="none" stroke="currentColor" stroke-width="1.6"/>' + eye(13.5, l) + eye(26.5, r) + mouth + "</svg>";
const M = {
  smile: '<path d="M14 24.5q6 5.5 12 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  soft: '<path d="M15.5 25q4.5 3 9 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  flat: '<path d="M15.5 25.5h9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  frown: '<path d="M14 27.5q6 -5 12 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  o: '<circle cx="20" cy="26" r="2.6" fill="none" stroke="currentColor" stroke-width="2"/>',
  wavy: '<path d="M15 26q2.5 -2.4 5 0t5 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  teeth: '<rect x="12" y="22" width="16" height="7" rx="3.5" stroke="currentColor" stroke-width="2" fill="none"/><path d="M17 22v7m6-7v7" stroke="currentColor" stroke-width="1.5"/>',
  open: '<ellipse cx="20" cy="25" rx="6" ry="8" fill="currentColor"/>',
  smirk: '<path d="M14.5 26.5q7 1.5 11-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  slant: '<path d="M14 27l11-3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
};
const FEEL_GLYPH: Record<FeelingId, string> = {
  calm: face("half", "half", M.soft), warm: face("happy", "happy", M.soft), listening: face("dot", "dot", M.flat),
  curious: face("dot", "wide", M.o), thinking: face("up", "up", M.flat), unsure: face("dot", "half", M.wavy),
  delighted: face("happy", "happy", M.smile), startled: face("wide", "wide", M.o), angry: face("angry", "angry", M.frown),
  deflated: face("sad", "sad", M.frown),
  stern: face("angry", "angry", M.flat), furious: face("angry", "angry", M.teeth),
  scream: face("angry", "angry", M.open), skeptical: face("raised", "half", M.slant),
  afraid: face("wide", "wide", M.frown),
  cry: face("half", "half", M.frown + '<path d="M27 16q-4 5 0 5t0-5" fill="currentColor"/>'),
  bashful: face("half", "happy", M.soft), flirty: face("raised", "dot", M.smile), smitten: face("up", "up", M.smile),
  softSmile: face("dot", "dot", M.soft), smirk: face("dot", "raised", M.smirk),
};
type WheelItem = { label: string; gesture?: GestureId; feeling?: FeelingId };
const WHEEL_GESTURES: WheelItem[] = [
  { label: "Blink", gesture: "blink" }, { label: "Double blink", gesture: "doubleBlink" }, { label: "Tilt", gesture: "tilt" },
  { label: "Shake", gesture: "shake" }, { label: "Look around", gesture: "lookAround" }, { label: "Surprised", gesture: "surprised" },
  { label: "Think", gesture: "think" }, { label: "Squint", gesture: "squint" }, { label: "Listen", gesture: "listen" }, { label: "Sleep / wake", gesture: "sleep" },
];
// All three action lists use the same commands, including keyboard and drag selection.
const wheelBtn = $("wheelbtn");
const actionButtons = [...actBtns, ...document.querySelectorAll<HTMLButtonElement>(".baymax-actions [data-gesture]")];
for (const id of ["quickacts", "panelacts"]) {
  const row = document.createElement("div");
  row.className = "action-grid party-actions";
  row.setAttribute("role", "group");
  row.setAttribute("aria-label", "Party");
  const label = document.createElement("strong");
  label.textContent = "Party";
  row.append(label);
  for (const action of PARTY_ACTIONS) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.gesture = action.id;
    button.textContent = action.label;
    button.onclick = () => fire(action.id);
    row.append(button);
    actionButtons.push(button);
  }
  $(id).after(row);
}
const wheelItems: HTMLButtonElement[] = [];
const gestures = [FEEL_GLYPH.calm, FEEL_GLYPH.warm, FEEL_GLYPH.curious, FEEL_GLYPH.unsure,
  FEEL_GLYPH.thinking, FEEL_GLYPH.startled, FEEL_GLYPH.listening, FEEL_GLYPH.angry,
  FEEL_GLYPH.calm, FEEL_GLYPH.deflated];
for (const group of ["quickacts", "panelacts"]) {
  const b = document.createElement("button");
  b.type = "button"; b.className = "lumi-act"; b.textContent = "Spin"; b.dataset.gesture = "spin";
  b.hidden = scene.styleId !== "lumi";
  b.onclick = () => fire("spin");
  $(group).append(b); actionButtons.push(b);
}
actionButtons.push($<HTMLButtonElement>("lumi-spin"));
for (const item of WHEEL_GESTURES) {
  for (const group of ["actrow", "quickacts", "panelacts"]) {
    const b = document.createElement("button");
    b.textContent = item.label; b.dataset.gesture = item.gesture;
    if (group === "actrow") {
      b.insertAdjacentHTML("afterbegin",gestures[wheelItems.length]); wheelItems.push(b);
    }
    b.addEventListener("click", () => pick(b));
    $(group).append(b); actionButtons.push(b);
  }
}
syncActions();
setInterval(syncActions, 80); // Also update when a timed gesture finishes on its own.
for (const f of FEELINGS) {
  const b = document.createElement("button");
  b.className = "wi feel"; b.dataset.feeling = f.id; b.setAttribute("aria-pressed", "false");
  b.innerHTML = FEEL_GLYPH[f.id] + "<span>" + f.label + "</span>";
  b.addEventListener("click", () => pick(b));
  $("wheelstrip").append(b); wheelItems.push(b);
  const chip = feelBtns.get(f.id)!;
  chip.insertAdjacentHTML("afterbegin", FEEL_GLYPH[f.id]);
}
const quickFaces: Record<string,string> = {
  smile: FEEL_GLYPH.delighted, nod: face("half","half",M.smile),
  angry: FEEL_GLYPH.angry, winkRight: face("dot","half",M.smile),
};
for (const b of actBtns) b.querySelector(".ico")!.innerHTML = quickFaces[b.dataset.gesture!];
let wheelPointer: number | null = null, hot: HTMLButtonElement | null = null, movedAway = false;
function openWheel(): void {
  studio.show("tray");
  syncWheel();
}
function syncWheel(): void {
  const cur = stripTokens().find(b => b.dataset.feeling === scene.selectedMood);
  markSelected(cur ?? null);
}
function closeWheel(): void { studio.hidePop(); setHot(null); }

// Feelings bar: selection state, edge fades, keyboard (arrows or [ ] move, Enter selects).
let selTok: HTMLButtonElement | null = null;
const strip = $("wheelstrip");
syncWheel();
// Voice and camera input can change the mood while the emote tray is open.
scene.onChange = () => {
  syncControls();
  if ((selTok?.dataset.feeling ?? null) !== scene.selectedMood) syncWheel();
};
function markSelected(b: HTMLButtonElement | null): void {
  if (selTok) { selTok.classList.remove("sel"); selTok.setAttribute("aria-pressed", "false"); }
  selTok = b;
  if (!b) return;
  b.classList.add("sel"); b.setAttribute("aria-pressed", "true");
  b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop");
  // Only move the row. On mobile scrollIntoView can shift the whole stage.
  if (strip.scrollWidth > strip.clientWidth) {
    const chip = b.getBoundingClientRect(), rail = strip.getBoundingClientRect();
    if (chip.left < rail.left || chip.right > rail.right)
      strip.scrollLeft += chip.left - rail.left + (chip.width - rail.width) / 2;
  }
}
function stripTokens(): HTMLButtonElement[] { return [...strip.querySelectorAll<HTMLButtonElement>(".wi")]; }
function updateFades(): void {
  const max = strip.scrollWidth - strip.clientWidth;
  strip.classList.toggle("fade-l", strip.scrollLeft > 4);
  strip.classList.toggle("fade-r", strip.scrollLeft < max - 4);
}
strip.addEventListener("scroll", updateFades, { passive: true });
window.addEventListener("keydown", (e) => {
  if (!strip.offsetWidth || document.body.classList.contains("emote-on")) return;
  const t = e.target as HTMLElement;
  if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) return;
  const k = e.key;
  const toks = stripTokens(); if (!toks.length) return;
  const cur = toks.indexOf(t instanceof HTMLButtonElement && strip.contains(t) ? t : selTok ?? toks[0]);
  const step = k === "ArrowLeft" || k === "[" ? -1 : k === "ArrowRight" || k === "]" ? 1 : 0;
  if (step) {
    e.preventDefault(); e.stopImmediatePropagation();
    toks[Math.max(0, Math.min(toks.length - 1, cur + step))].focus({preventScroll:true});
  }
}, true);
function setHot(b: HTMLButtonElement | null): void { if (hot) hot.classList.remove("hot"); hot = b; if (hot) hot.classList.add("hot"); }
function pick(b: HTMLButtonElement, fromDrag = false): void {
  if (b.dataset.gesture) fire(b.dataset.gesture as GestureId);
  else if (b.dataset.feeling) { chooseMood(b.dataset.feeling as FeelingId); return; }
  // 1.11.1: a tap on an action keeps the tray open; only a drag-release from Emotes closes it.
  if (fromDrag) { studio.hidePop(true); setHot(null); }
}
function itemAt(x: number, y: number): HTMLButtonElement | null {
  let best: HTMLButtonElement | null = null, bd = 46;
  for (const b of wheelItems) {
    if (!b.offsetWidth || b.disabled) continue;
    const r = b.getBoundingClientRect();
    const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}
wheelBtn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  wheelPointer = e.pointerId; movedAway = false;
  wheelBtn.setPointerCapture(e.pointerId);
  if ($("tray").hidden) openWheel(); else closeWheel();
});
wheelBtn.addEventListener("pointermove", (e) => {
  if (e.pointerId !== wheelPointer || $("tray").hidden) return;
  const b = itemAt(e.clientX, e.clientY);
  if (b) movedAway = true;
  setHot(b);
});
const wheelUp = (e: PointerEvent): void => {
  if (e.pointerId !== wheelPointer) return;
  wheelPointer = null;
  if (wheelBtn.hasPointerCapture(e.pointerId)) wheelBtn.releasePointerCapture(e.pointerId);
  const target = hot;
  setHot(null);
  if (e.type === "pointerup" && !$("tray").hidden && target && !target.disabled && movedAway) pick(target, !target.dataset.feeling);
};
wheelBtn.addEventListener("pointerup", wheelUp); wheelBtn.addEventListener("pointercancel", wheelUp);
wheelBtn.addEventListener("lostpointercapture", wheelUp);
wheelBtn.addEventListener("click", e => {
  if (e.detail === 0) $("tray").hidden ? openWheel() : closeWheel();
});

// Desktop keyboard: WASD / arrows = joystick, 1-4 = actions, Q = wheel, Esc = close
const held = new Set<string>();
const KEYMAP: Record<string, [number, number]> = { w: [0, 1], arrowup: [0, 1], s: [0, -1], arrowdown: [0, -1], a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0] };
function applyKeys(): void {
  let x = 0, y = 0;
  for (const k of held) { const v = KEYMAP[k]; if (v) { x += v[0]; y += v[1]; } }
  const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  if (x === 0 && y === 0) scene.joystickRelease(); else scene.joystick(x * 1.1, y * 1.1);
  knob.style.transform = "translate(" + x * 36 + "px," + (-y * 36) + "px)";
}
window.addEventListener("keydown", (e) => {
  const t = e.target as HTMLElement;
  if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) return;
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || document.body.classList.contains("emote-on") || document.querySelector("dialog[open]")) return;
  const k = e.key.toLowerCase();
  if (k in KEYMAP) { e.preventDefault(); if (!held.has(k)) { held.add(k); applyKeys(); } return; }
  const act = ACTIONS.find((a) => a.key === k);
  if (act) { if (!e.repeat) fire(act.id); return; }
  if (k === "q" && !e.repeat) { if ($("tray").hidden) openWheel(); else closeWheel(); return; }

});
window.addEventListener("keyup", (e) => { const k = e.key.toLowerCase(); if (held.delete(k)) applyKeys(); });
function releaseInputs(): void {
  scene.releaseAngry();
  if (held.size) { held.clear(); applyKeys(); }
  wheelPointer = null;
  setHot(null);
}
window.addEventListener("blur", releaseInputs);
document.addEventListener("visibilitychange", () => { if (document.hidden) releaseInputs(); });

// 1.17.0: on desktop, resting the mouse on any control turns Broski to face forward and pauses cursor tracking.
// Hover never starts an emote or a state.
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const CONTROL_SEL = "button, input, select, textarea, label, a, summary, [role=radio], #topbar, #dock, #acttray, #moremenu, #joywrap, #actions, #wheel, #tray, #bgopts, #panel, #emote, #livebar, #saybox, #campreview, #scope, #callbar, #calljoin, #call-restore";
const view = document.getElementById("view");
document.addEventListener("pointerover", (e) => {
  if (e.pointerType !== "mouse" || !finePointer.matches) return;
  const t = e.target as Element | null;
  const onControl = !!t && t !== view && !!t.closest && !!t.closest(CONTROL_SEL);
  scene.setUiFace(onControl, reduceMotion.matches);
}, true);
document.documentElement.addEventListener("pointerleave", () => scene.setUiFace(false, reduceMotion.matches));

// Emote with me mode (type a line, the avatar reacts, replay with captions, save a clip)
initToast();
initEmote(scene);

// 1.24.1: subtle cue when a double click / double tap resets the view (visible in Clean view too).
{
  const cue = document.createElement("div");
  cue.id = "resetcue"; cue.setAttribute("role", "status"); cue.setAttribute("aria-live", "polite");
  document.body.appendChild(cue);
  let cueTimer = 0;
  scene.canvas.addEventListener("broski-viewreset", () => {
    const bar = document.getElementById("topbar"); const b = bar && !document.body.classList.contains("clean") ? bar.getBoundingClientRect().bottom : 0;
    cue.style.top = Math.round(Math.max(8, b + 8)) + "px";
    cue.textContent = "View reset";
    cue.classList.remove("on"); void cue.offsetWidth; cue.classList.add("on");
    clearTimeout(cueTimer); cueTimer = window.setTimeout(() => cue.classList.remove("on"), 1100);
  });
}

// Radios keep the current style in reach from either the tray or the inspector.
$("styles").addEventListener("keydown", (e) => {
  const ids = $("styles").closest("#looktray") ? railOrder : allStyles; const i = ids.indexOf(scene.styleId);
  let n = -1;
  if (e.key === "ArrowDown" || e.key === "ArrowRight") n = (i + 1) % ids.length;
  else if (e.key === "ArrowUp" || e.key === "ArrowLeft") n = i < 0 ? ids.length - 1 : (i - 1 + ids.length) % ids.length;
  else if (e.key === "Home") n = 0;
  else if (e.key === "End") n = ids.length - 1;
  if (n < 0) return;
  e.preventDefault(); e.stopPropagation();
  const b = styleBtns.get(ids[n]);
  b?.click();
  b?.focus({ preventScroll: true });
  b?.scrollIntoView({ block: "nearest", inline: "nearest" });
});

// ---------------- 1.12.0 assistant states row, mouth toggle, state caption ----------------
const SI = (d: string, fill = false): string => '<svg viewBox="0 0 24 24" aria-hidden="true"' + (fill ? ' fill="currentColor" stroke="none"' : ' fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"') + ">" + d + "</svg>";
const STATE_ICON: Record<AssistState | "idle", string> = {
  idle: SI('<circle cx="12" cy="12" r="7.5" stroke-dasharray="2.2 2.8"/>'),
  loading: SI('<path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5"/>'),
  searching: SI('<circle cx="10.5" cy="10.5" r="6"/><path d="M19.5 19.5l-4.6-4.6"/>'),
  thinking: SI('<circle cx="6.5" cy="15.5" r="1.7"/><circle cx="12" cy="10.5" r="2.4"/><circle cx="18" cy="5.8" r="1.3"/>', true),
  enter: SI('<path d="M4 12h15M13.5 6l6 6-6 6"/>'),
  listening: SI('<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5"/>'),
  speaking: SI('<path d="M4.5 10v4M8.5 7v10M12.5 4v16M16.5 8v8M20.5 10.5v3"/>'),
  typing: SI('<circle cx="6" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="18" cy="12" r="1.8"/>', true),
  reading: SI('<path d="M5 6h14M5 10h14M5 14h10M5 18h6.5"/>'),
  done: SI('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  error: SI('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5.5M12 16.4v.1"/>'),
  waiting: SI('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v4.8l3 1.9"/>'),
  offline: SI('<path d="M19.5 14.6A8 8 0 1 1 9.4 4.5a6.3 6.3 0 0 0 10.1 10.1z"/>'),
};
const stateRow = $("staterow");
const stateBtns = new Map<string, HTMLButtonElement>();
for (const st of [{ id: "idle", label: "Idle" }, ...ASSIST_STATES] as { id: AssistState | "idle"; label: string }[]) {
  const b = document.createElement("button");
  b.type = "button"; b.className = "wi st st-" + st.id; b.dataset.state = st.id;
  b.innerHTML = STATE_ICON[st.id] + '<span class="st-l">' + st.label + "</span>";
  b.setAttribute("aria-pressed", "false");
  b.addEventListener("click", () => {
    const next = st.id === "idle" || scene.assist === st.id ? null : st.id;
    takeFaceControl();
    scene.clearPreview();
    scene.setAssist(next);
    syncActions();
  });
  (stateBtns.size < 6 ? stateRow : $("morestates")).appendChild(b); stateBtns.set(st.id, b);
}
const capEl = $("statecap");
let capFor: string | null = null;
function syncStates(): void {
  const cur = scene.assist ?? "idle";
  for (const [id, b] of stateBtns) { const on = id === cur; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); }
  const s = scene.assist;
  $("captionnow").textContent = ASSIST_STATES.find(x=>x.id === s)?.caption ?? "Idle";
  if (s !== capFor) {
    capFor = s;
    if (s) {
      const def = ASSIST_STATES.find((x) => x.id === s)!;
      capEl.querySelector(".sc-i")!.innerHTML = STATE_ICON[s];
      capEl.querySelector(".sc-t")!.textContent = def.caption;
      capEl.dataset.state = s; capEl.hidden = false;
      capEl.classList.remove("in"); void capEl.offsetWidth; capEl.classList.add("in");
    } else { capEl.classList.remove("in"); capEl.hidden = true; delete capEl.dataset.state; }
  }
}
const prevChange3 = scene.onChange;
scene.onChange = () => { prevChange3?.(); syncStates(); syncMouth(); };
// Mouth toggle (persisted). Default on.
const MOUTH_KEY = "broski-mouth";
const mouthBtn = $("mouthtoggle");
function syncMouth(): void {
  const fixed = scene.fixedMouth;
  (mouthBtn as HTMLButtonElement).disabled = fixed;
  $("mouthnote").hidden = !fixed;
  if (fixed) $("mouthnote").textContent = scene.styleId === "baymax" ? "Baymax’s chest lights up when speaking." :
    scene.styleId === "sila" ? "Sila speaks in light, so it has no mouth." :
    scene.styleId === "alloy" ? "Alloy always shows the mouth." : "People always shows the mouth.";
  mouthBtn.title = fixed ? $("mouthnote").textContent! : "Show or hide the mouth";
  mouthBtn.setAttribute("aria-pressed", String(scene.mouthOn)); mouthBtn.classList.toggle("on", scene.mouthOn); }
{ let on = true; try { const v = localStorage.getItem(MOUTH_KEY); if (v === "off") on = false; } catch { /* storage blocked */ } scene.setMouth(on); }
applyLook(scene, lookParams);
syncControls();
mouthBtn.addEventListener("click", () => { scene.setMouth(!scene.mouthOn); try { localStorage.setItem(MOUTH_KEY, scene.mouthOn ? "on" : "off"); } catch { /* storage blocked */ } });
syncStates(); syncMouth();
// 1.13.0 camera mimic + listen-and-reply
const live = initLive(scene, id => {
  // Asking for Gloss by name means the glossy finish.
  if (id === "broski") { scene.setFlat(false); saveStyle(); }
  chooseStyle(id);
});
(window as unknown as { broskiLive: unknown }).broskiLive = live;
// 1.25.13: ?trackdebug=1 tracker HUD and the shared PAD emotion helpers (window.broskiPad, for agents and tests)
initTrackHud(live, scene);
(window as unknown as { broskiPad: unknown }).broskiPad = { FEELING_PAD, nearestFeeling, mixAt, padOfMix, padFromFace, faceLabel, lastEmotion };
// 1.18.0 Interview Scope mode (shares the camera and face tracker with mimic)
const scopeDbg = initScope(scene, live);
(window as unknown as { broskiScope: unknown }).broskiScope = scopeDbg;
// 1.20.0 Replay a report on Broski's face, and compare two takes (reports stay in this browser)
(window as unknown as { broskiReplay: unknown }).broskiReplay = initReplay(scene);

const background = initBackgrounds(scene);
initShareLook(scene, background, params => shareVisi?.(params));
// 1.22.8 Demo mode
(window as unknown as { broskiClean: unknown }).broskiClean = initClean();   /* before the demo and tooltips so Esc restores the controls first */
initPip(scene);   /* 1.25.4 */
(window as unknown as { broskiDemo: unknown }).broskiDemo = initDemo(scene, live.voice);
// 1.22.1 tooltips
initTooltips();
// 1.25.0 Person creator
const personEditor = initPerson(scene);
const studio = initStudio(scene, personEditor);
initMemory(chooseStyle);
$("open-agents").onclick = () => location.assign("/agents.html");
$("allbtn").addEventListener("click", () => { if (!$("allfaces").hidden) syncWheel(); });
initPanelAvailability(scene);
initPortraitLight(scene);
initClips(scene, live.voice, personEditor);
// Needs the dock and panel in place: it measures them to keep controls off the fold.
const duo = initDuo(scene, live.hub, {
  styles: allStyles, chooseStyle, chooseMood, sync: syncControls,
});
(window as unknown as { broskiDuo: unknown }).broskiDuo = duo;
// Live peer-to-peer Avatar call rooms (standard Call mode + iPhone Duo mode).
(window as unknown as { broskiCall: unknown }).broskiCall = initCall(scene, live.hub, {
  styles: allStyles,
  duo,
  shareVisi: () => shareVisi,
  openLookEditor: () => {
    if ($("panel").getAttribute("aria-hidden") === "true") $("gear").click();
    $("tab-look").click();
  },
  closePanel: () => {
    if ($("panel").getAttribute("aria-hidden") === "false") $("panelclose").click();
  },
  sync: syncControls,
});
