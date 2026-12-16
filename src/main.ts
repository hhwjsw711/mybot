import { initTrackHud } from "./trackhud";
import { FEELING_PAD, faceLabel, lastEmotion, mixAt, nearestFeeling, padFromFace, padOfMix } from "./pad";
import { initTooltips } from "./tooltips";
import { initClean } from "./clean";
import { initPip } from "./pip";
import { initBackgrounds } from "./backgrounds";
import { initDemo } from "./demo";
import { ASSIST_STATES, BroskiScene, COLOR_KEYS, FEELINGS, STYLES, SWATCHES } from "./engine";
import type { AssistState } from "./engine";
import { initEmote } from "./emote";
import { initLive } from "./live";
import { initScope } from "./scope";
import { initToast } from "./modes";
import { initReplay } from "./replay";
import { initPerson } from "./person-ui";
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
// 1.7.1: Feelings is the default for first-time visitors. An explicit ?style=<id> wins, then the last style the user picked.
// 1.18.1: removed styles (ASCII) are not in STYLES, so old ?style=ascii links and saved "ascii" prefs fall back to Feelings.
const STYLE_KEY = "broski-style";
// 1.22.8 (Wayne, pt37u): a first-time visitor who clicks Feelings (or Angry, key 3) gets the view he likes: Feelings, Angry, the Contour Field
// background switched on, mouth on. Only when nothing has been saved yet, and only once, so a returning visitor or a later click is never overridden.
const FIRST_KEY = "broski-first-view";
function isFirstView(): boolean {
  if (new URLSearchParams(location.search).has("style")) return false;
  try { return ["broski-style", "broski-bg", "broski-mouth", FIRST_KEY].every((k) => localStorage.getItem(k) === null); } catch { return false; }
}
// 1.22.8 (Wayne, pt37u): Orb moved to the end of the rail and got its own look. The first time it is picked (no background saved, not shown before)
// it also gets the Pink Dither background and a delighted face; nothing else uses that pairing. Saved choices are never overridden.
const FIRST_ORB_KEY = "broski-first-orb";
function isFirstOrb(): boolean { try { return localStorage.getItem(FIRST_ORB_KEY) === null && localStorage.getItem("broski-bg") === null; } catch { return false; } }
function applyFirstOrb(): void {
  try { localStorage.setItem(FIRST_ORB_KEY, "1"); } catch { /* storage blocked */ }
  document.querySelector<HTMLButtonElement>('.bgsw[data-bg="pinkdither"]')?.click();
  scene.setFeeling("delighted");
}
function applyFirstView(): void {
  try { localStorage.setItem(FIRST_KEY, "1"); } catch { /* storage blocked */ }
  const sw = document.querySelector<HTMLButtonElement>('.bgsw[data-bg="contour"]'); if (sw) sw.click();   // the real swatch: switches the background on and saves it
  if (!scene.mouthOn) document.getElementById("mouthtoggle")?.click();
}
const isStyle = (v: unknown): v is StyleId => typeof v === "string" && STYLES.some((s) => s.id === v);
function initialStyle(): StyleId {
  const q = new URLSearchParams(location.search).get("style");
  if (isStyle(q)) return q;
  try { const saved = localStorage.getItem(STYLE_KEY); if (isStyle(saved)) return saved; } catch { /* storage blocked */ }
  return "feelings";
}
if (scene.styleId !== initialStyle()) scene.setStyle(initialStyle());
requestAnimationFrame(() => { const chip = styleBtns.get(scene.styleId); if (chip) { const r = $("styles"); r.scrollTop = Math.max(0, chip.offsetTop - (r.clientHeight - chip.offsetHeight) / 2); } });


const pickers = new Map<ColorKey, HTMLInputElement>();
for (const { key, label } of COLOR_KEYS) {
  const l = document.createElement("label"); l.textContent = label;
  const i = document.createElement("input"); i.type = "color"; i.dataset.key = key;
  i.addEventListener("input", () => scene.setColor(key, i.value));
  l.appendChild(i); $("pickers").appendChild(l); pickers.set(key, i);
}
for (const s of SWATCHES) {
  const b = document.createElement("button"); b.textContent = s.name;
  b.addEventListener("click", () => { scene.applySwatch(s); syncControls(); });
  $("swatches").appendChild(b);
}
const styleBtns = new Map<StyleId, HTMLButtonElement>();
// 1.25.12 (Wayne pt80u "move the realistic toggle first"): Person (Realistic by default) is the first style in the rail; the rest keep their order.
const RAIL = [...STYLES.filter((s) => s.id === "person"), ...STYLES.filter((s) => s.id !== "person")];
for (const s of RAIL) {
  const b = document.createElement("button"); b.textContent = s.name; b.dataset.style = s.id;
  b.addEventListener("click", () => {
    const first = s.id === "feelings" && isFirstView();   // before the choice below is saved
    const firstOrb = s.id === "orb" && isFirstOrb();
    scene.setStyle(s.id); try { localStorage.setItem(STYLE_KEY, s.id); } catch { /* storage blocked */ }
    if (first) { applyFirstView(); fire("angry"); }
    if (firstOrb) applyFirstOrb();
  }); $("styles").appendChild(b); styleBtns.set(s.id, b);
}
const feelBtns = new Map<FeelingId, HTMLButtonElement>();
for (const f of FEELINGS) {
  const b = document.createElement("button"); b.textContent = f.label; b.dataset.feeling = f.id;
  b.addEventListener("click", () => { scene.setFeeling(f.id); }); $("feelbtns").appendChild(b); feelBtns.set(f.id, b);
}
for (const k of ["shading", "gloss", "glowAmt"] as const) {
  $<HTMLInputElement>(k).addEventListener("input", (e) => scene.setNum(k, parseFloat((e.target as HTMLInputElement).value)));
}
$("melt").addEventListener("click", () => { scene.setMeltHold(!scene.isMeltHeld()); syncControls(); });
$("task").addEventListener("click", () => scene.runTask(3));
$<HTMLInputElement>("meltThink").addEventListener("change", (e) => { scene.meltOnThinking = (e.target as HTMLInputElement).checked; });

function syncControls(): void {
  const c = scene.getColors();
  for (const [k, i] of pickers) i.value = c[k];
  for (const k of ["shading", "gloss", "glowAmt"] as const) $<HTMLInputElement>(k).value = String(scene.getNum(k));
  for (const [id, b] of styleBtns) b.classList.toggle("on", id === scene.styleId);
  for (const [id, b] of styleBtns) { const on = id === scene.styleId; b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; }
  for (const [id, b] of feelBtns) b.classList.toggle("on", id === scene.feeling);
  $("blurb").textContent = STYLES.find((s) => s.id === scene.styleId)!.blurb;
  $("feel").hidden = scene.styleId !== "feelings";
  $("melt").classList.toggle("on", scene.isMeltHeld());
}
scene.onChange = syncControls;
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

// ---------------- Game-style HUD ----------------
// Style chips with icons
const STYLE_ICONS: Record<string, string> = { broski: "\u{1F308}", glow: "\u{1F535}", orb: "\u{26AB}", clay: "\u{1FAD9}", feelings: "\u{1F49B}", joystick: "\u{1F579}\uFE0F" };
for (const [id, b] of styleBtns) {
  const sw = document.createElement("span"); sw.className = "swatch sw-" + id; sw.setAttribute("aria-hidden", "true");
  const lab = document.createElement("span"); lab.className = "rlab"; lab.textContent = b.textContent;
  b.textContent = ""; b.append(sw, lab);
  b.setAttribute("role", "radio"); b.setAttribute("aria-label", lab.textContent ?? "");
}

// Gear sheet / popover and info button
const gear = $("gear"), panel = $("panel");
const closeBtn = document.createElement("button"); closeBtn.className = "close"; closeBtn.setAttribute("aria-label", "Close colors"); closeBtn.textContent = "\u2715";
panel.prepend(closeBtn);
function setPanel(open: boolean): void { document.body.classList.toggle("panel-open", open); gear.setAttribute("aria-expanded", String(open)); }
gear.addEventListener("click", () => setPanel(!document.body.classList.contains("panel-open")));
closeBtn.addEventListener("click", () => setPanel(false));
$("info").addEventListener("click", () => {
  const g = $<HTMLDetailsElement>("guide"); g.open = true;
  $("below").scrollIntoView({ behavior: "smooth", block: "start" });
});

// Action buttons (diamond) + lit while the gesture plays
const ACTIONS: { id: GestureId; key: string }[] = [{ id: "smile", key: "1" }, { id: "nod", key: "2" }, { id: "angry", key: "3" }, { id: "winkRight", key: "4" }];
const actBtns = [...document.querySelectorAll<HTMLButtonElement>("#actions .act[data-gesture]")];
function syncAngrySel(): void { for (const b of actBtns) if (b.dataset.gesture === "angry") { const on = scene.feeling === "angry"; b.classList.toggle("sel", on); b.setAttribute("aria-pressed", String(on)); } }
const prevChange2 = scene.onChange;
scene.onChange = () => { prevChange2?.(); syncAngrySel(); };
syncAngrySel();
function fire(g: GestureId): void {
  if (g === "angry") {
    // 1.19.2 (Wayne): Angry in the diamond (or key 3) switches to the Feelings style and sets its Angry expression, and only Angry does this.
    // It also opens the feelings bar with the Angry token selected, and leaves the style on Feelings Angry.
    // While Emote with me is open the diamond is hidden; ignore it so a take is never interrupted.
    if (document.body.classList.contains("emote-on")) return;
    if (isFirstView()) applyFirstView();   // 1.22.8: the first Angry also brings the Contour Field background
    // 1.25.12 (Wayne pt80u): in Person (Realistic) Angry stays on the realistic face; it used to jump to the Feelings style, so only the backdrop turned red.
    if (scene.styleId !== "feelings" && scene.styleId !== "person") styleBtns.get("feelings")?.click();   // same path as the style rail: saves the choice and updates the rail
    scene.setFeeling("angry");
    scene.holdAngry();
    if (!wheelOpen) openWheel();
    else { buildWheel(); $("tray").hidden = false; }
    requestAnimationFrame(() => { const tok = stripTokens().find((b) => b.dataset.feeling === "angry"); if (tok) markSelected(tok); updateFades(); });
    return;
  }
  scene.perform(g);
}
for (const b of actBtns) {
  b.addEventListener("pointerdown", () => b.classList.add("press"));
  const un = (): void => b.classList.remove("press");
  b.addEventListener("pointerup", un); b.addEventListener("pointercancel", un); b.addEventListener("pointerleave", un);
  b.addEventListener("click", () => fire(b.dataset.gesture as GestureId));
}
setInterval(() => {
  const active = new Set(scene.activeGestures());
  for (const b of actBtns) b.classList.toggle("playing", active.has(b.dataset.gesture as GestureId));
  for (const b of wheelItems) b.classList.toggle("playing", !!b.dataset.gesture && active.has(b.dataset.gesture as GestureId));
}, 80);

// Emote wheel: other gestures (+ feelings in the Feelings style). Drag to an item and release, or tap to open then tap an item.

// Mood tokens for the feelings bar: a small face glyph (eyes + mouth) per feeling, drawn in currentColor.
const eye = (cx: number, kind: "dot" | "happy" | "wide" | "angry" | "sad" | "half" | "up"): string => {
  if (kind === "happy") return '<path d="M' + (cx - 3.2) + ' 12.2q3.2 -4.4 6.4 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
  if (kind === "angry") return '<path d="M' + (cx - 3.4) + ' 9.2l6 3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" transform="' + (cx > 16 ? "scale(-1,1) translate(-40,0)" : "") + '"/>';
  if (kind === "sad") return '<path d="M' + (cx - 3.4) + ' 11.6l6 -2.4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" transform="' + (cx > 16 ? "scale(-1,1) translate(-40,0)" : "") + '"/>';
  if (kind === "wide") return '<circle cx="' + cx + '" cy="11" r="3.3" fill="none" stroke="currentColor" stroke-width="1.8"/>';
  if (kind === "half") return '<path d="M' + (cx - 3.2) + ' 11.4h6.4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>';
  if (kind === "up") return '<circle cx="' + (cx + 1) + '" cy="9.4" r="2.1" fill="currentColor"/>';
  return '<circle cx="' + cx + '" cy="11" r="2.1" fill="currentColor"/>';
};
const face = (l: Parameters<typeof eye>[1], r: Parameters<typeof eye>[1], mouth: string): string =>
  '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18.2" fill="none" stroke="currentColor" stroke-width="1.6" opacity=".55"/>' + eye(13.5, l) + eye(26.5, r) + mouth + "</svg>";
const M = {
  smile: '<path d="M14 24.5q6 5.5 12 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  soft: '<path d="M15.5 25q4.5 3 9 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  flat: '<path d="M15.5 25.5h9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  frown: '<path d="M14 27.5q6 -5 12 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  o: '<circle cx="20" cy="26" r="2.6" fill="none" stroke="currentColor" stroke-width="2"/>',
  wavy: '<path d="M15 26q2.5 -2.4 5 0t5 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
};
const FEEL_GLYPH: Record<FeelingId, string> = {
  calm: face("half", "half", M.soft), warm: face("happy", "happy", M.soft), listening: face("dot", "dot", M.flat),
  curious: face("dot", "wide", M.o), thinking: face("up", "up", M.flat), unsure: face("dot", "half", M.wavy),
  delighted: face("happy", "happy", M.smile), startled: face("wide", "wide", M.o), angry: face("angry", "angry", M.frown),
  deflated: face("sad", "sad", M.frown),
};
const FEEL_TINT: Record<FeelingId, string> = {
  calm: "#7fbf5a", warm: "#f5a33c", listening: "#4fb3d9", curious: "#8fbf3a", thinking: "#b07be8",
  unsure: "#9a95b8", delighted: "#f06fb0", startled: "#f2c53d", angry: "#e5484d", deflated: "#6f7f99",
};
type WheelItem = { label: string; gesture?: GestureId; feeling?: FeelingId };
const WHEEL_GESTURES: WheelItem[] = [
  { label: "Blink", gesture: "blink" }, { label: "Double blink", gesture: "doubleBlink" }, { label: "Tilt", gesture: "tilt" },
  { label: "Shake", gesture: "shake" }, { label: "Look around", gesture: "lookAround" }, { label: "Surprised", gesture: "surprised" },
  { label: "Think", gesture: "think" }, { label: "Squint", gesture: "squint" }, { label: "Listen", gesture: "listen" }, { label: "Sleep / wake", gesture: "sleep" },
];
const wheel = $("wheel"), wheelBtn = $("wheelbtn");
let wheelItems: HTMLButtonElement[] = [];
let wheelOpen = false;
let wheelPointer: number | null = null;
let hot: HTMLButtonElement | null = null;
let movedAway = false;
function gestIdx(it: WheelItem): number { return WHEEL_GESTURES.findIndex((g) => g.gesture === it.gesture); }
function buildWheel(): void {
  wheel.innerHTML = ""; $("wheelstrip").innerHTML = ""; $("actrow").innerHTML = "";
  const items: WheelItem[] = [...WHEEL_GESTURES];
  for (const f of FEELINGS) items.push({ label: f.label, feeling: f.id });   // 1.10.0: feelings bar in every style
  // Outer ring radius: big enough that neighbouring pills never touch, but kept clear of the screen edges
  // and (on mobile) of the top bars and bottom controls. Feelings (Feelings style) sit in a 2-column grid inside the ring.
  const vw = window.innerWidth, vh = window.innerHeight;
  const mobile = vw <= 640;
  const feels = items.filter((x) => x.feeling).length;
  const rows = Math.ceil(feels / 2);
  const gridW = feels ? 176 : 0, gridH = rows * 50;
  let top = 8, bottom = vh - 8;
  if (mobile) {
    top = $("topbar").getBoundingClientRect().bottom + 8;
    bottom = Math.min($("joy").getBoundingClientRect().top, $("actions").getBoundingClientRect().top) - 8;
  }
  const cx = vw / 2;
  const halfW = vw / 2 - 6, halfH = (bottom - top) / 2;
  const cy = (top + bottom) / 2;
  // Elliptical ring: use the vertical room so neighbouring pills (some are wide) never touch.
  const Rx = Math.max(100, Math.min(halfW - 50, 175));
  const Ry = Math.max(100, Math.min(halfH - 30, Rx * 1.4));
  // If the ring cannot grow enough to clear the feelings grid, drop the grid to a single narrower column.
  const oneCol = feels > 0 && Math.hypot(gridW / 2 + 14, gridH / 2 - 40) > Rx;
  const cols = oneCol ? 1 : 2;
  const rowH = oneCol ? 46 : 50;
  wheelItems = items.map((it, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * gestIdx(it)) / WHEEL_GESTURES.length;
    const rr = Rx;
    const b = document.createElement("button");
    b.className = "wi" + (it.feeling ? " feel" : ""); b.setAttribute("role", "menuitem");
    if (it.feeling) {
      const glyph = document.createElement("span"); glyph.className = "glyph"; glyph.setAttribute("aria-hidden", "true"); glyph.innerHTML = FEEL_GLYPH[it.feeling];
      const lab = document.createElement("span"); lab.className = "lab"; lab.textContent = it.label;
      b.append(glyph, lab); b.style.setProperty("--tint", FEEL_TINT[it.feeling]);
      b.setAttribute("aria-label", it.label);
    } else b.textContent = it.label;
    if (it.gesture) b.dataset.gesture = it.gesture;
    if (it.feeling) b.dataset.feeling = it.feeling;
    if (it.feeling) {
      $("wheelstrip").appendChild(b);
      b.style.position = "relative"; b.style.left = "auto"; b.style.top = "auto"; b.style.transform = "none";
    } else {
      b.style.left = cx + Math.cos(a) * Rx + "px"; b.style.top = cy + Math.sin(a) * Ry + "px";
    }
    b.addEventListener("click", () => { pick(b); });
    if (!it.feeling) { b.style.position = "relative"; b.style.left = "auto"; b.style.top = "auto"; b.style.transform = "none"; $("actrow").appendChild(b); }
    return b;
  });
  if (feels) {
    // Feelings strip is now filled: keep the ring's lowest pills above it.
    const strip = $("wheelstrip"); const wasHidden = strip.hidden; strip.hidden = false;
    const sr = strip.getBoundingClientRect(); strip.hidden = wasHidden;
    if (sr.height > 0 && sr.top - 8 < bottom) {
      bottom = sr.top - 8;
      const cy2 = (top + bottom) / 2;
      const Ry2 = Math.max(70, Math.min((bottom - top) / 2 - 30, Rx * 1.4));
      wheelItems.forEach((b, i) => {
        if (b.dataset.feeling) return;
        const a = -Math.PI / 2 + (2 * Math.PI * gestIdx(items[i])) / WHEEL_GESTURES.length;
        b.style.top = cy2 + Math.sin(a) * Ry2 + "px";
      });
    }
  }
}
function openWheel(): void { buildWheel(); wheel.hidden = true; $("tray").hidden = false; requestAnimationFrame(() => { updateFades(); const cur = stripTokens().find((b) => b.dataset.feeling === scene.feeling); if (cur) { selTok = cur; cur.classList.add("sel"); cur.scrollIntoView({ inline: "center", block: "nearest" }); } }); wheelOpen = true; wheelBtn.setAttribute("aria-expanded", "true"); }
function closeWheel(): void { wheel.hidden = true; $("tray").hidden = true; wheelOpen = false; wheelBtn.setAttribute("aria-expanded", "false"); setHot(null); }

// Feelings bar: selection state, edge fades, keyboard (arrows or [ ] move, Enter selects).
let selTok: HTMLButtonElement | null = null;
const strip = $("wheelstrip");
function markSelected(b: HTMLButtonElement): void {
  if (selTok) selTok.classList.remove("sel");
  selTok = b; b.classList.add("sel"); b.setAttribute("aria-pressed", "true");
  b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop");
  b.scrollIntoView({ inline: "center", block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
function stripTokens(): HTMLButtonElement[] { return [...strip.querySelectorAll<HTMLButtonElement>(".wi")]; }
function updateFades(): void {
  const max = strip.scrollWidth - strip.clientWidth;
  strip.classList.toggle("fade-l", strip.scrollLeft > 4);
  strip.classList.toggle("fade-r", strip.scrollLeft < max - 4);
}
strip.addEventListener("scroll", updateFades, { passive: true });
window.addEventListener("keydown", (e) => {
  if ($("tray").hidden || document.body.classList.contains("emote-on")) return;
  const t = e.target as HTMLElement;
  if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) return;
  const k = e.key;
  const toks = stripTokens(); if (!toks.length) return;
  const cur = selTok ? toks.indexOf(selTok) : -1;
  if (k === "ArrowLeft" || k === "[") { e.preventDefault(); e.stopImmediatePropagation(); const n = toks[Math.max(0, (cur < 0 ? 0 : cur - 1))]; n.focus({ preventScroll: true }); markSelected(n); }
  else if (k === "ArrowRight" || k === "]") { e.preventDefault(); e.stopImmediatePropagation(); const n = toks[Math.min(toks.length - 1, cur + 1)]; n.focus({ preventScroll: true }); markSelected(n); }
}, true);
function setHot(b: HTMLButtonElement | null): void { if (hot) hot.classList.remove("hot"); hot = b; if (hot) hot.classList.add("hot"); }
function pick(b: HTMLButtonElement, fromDrag = false): void {
  if (b.dataset.gesture) fire(b.dataset.gesture as GestureId);
  else if (b.dataset.feeling) { scene.setFeeling(b.dataset.feeling as FeelingId); markSelected(b); return; }  // keep the bar open so the choice stays visible
  // 1.11.1: a tap on an action keeps the tray open; only a drag-release from Emotes closes it.
  if (fromDrag) closeWheel();
}
function itemAt(x: number, y: number): HTMLButtonElement | null {
  let best: HTMLButtonElement | null = null, bd = 46;
  for (const b of wheelItems) {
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
  if (!wheelOpen) openWheel(); else closeWheel();
});
wheelBtn.addEventListener("pointermove", (e) => {
  if (e.pointerId !== wheelPointer || !wheelOpen) return;
  const b = itemAt(e.clientX, e.clientY);
  if (b) movedAway = true;
  setHot(b);
});
const wheelUp = (e: PointerEvent): void => {
  if (e.pointerId !== wheelPointer) return;
  wheelPointer = null;
  if (wheelBtn.hasPointerCapture(e.pointerId)) wheelBtn.releasePointerCapture(e.pointerId);
  if (wheelOpen && hot && movedAway) pick(hot, !hot.dataset.feeling); // drag-release; a plain tap leaves the wheel open for tap-pick
};
wheelBtn.addEventListener("pointerup", wheelUp); wheelBtn.addEventListener("pointercancel", wheelUp);
wheel.addEventListener("pointerdown", (e) => { if (e.target === wheel) closeWheel(); });
window.addEventListener("resize", () => { if (wheelOpen) buildWheel(); });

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
  const k = e.key.toLowerCase();
  if (k in KEYMAP) { e.preventDefault(); if (!held.has(k)) { held.add(k); applyKeys(); } return; }
  const act = ACTIONS.find((a) => a.key === k);
  if (act) { fire(act.id); const b = actBtns.find((x) => x.dataset.gesture === act.id); if (b) { b.classList.add("press"); setTimeout(() => b.classList.remove("press"), 140); } return; }
  if (k === "q") { if (wheelOpen) closeWheel(); else openWheel(); return; }
  if (k === "escape") { closeWheel(); setPanel(false); }
});
window.addEventListener("keyup", (e) => { const k = e.key.toLowerCase(); if (held.delete(k)) applyKeys(); });
window.addEventListener("blur", () => { if (held.size) { held.clear(); applyKeys(); } });

// 1.17.0: on desktop, resting the mouse on any control turns Broski to face forward and pauses cursor tracking.
// Hover never starts an emote or a state; only a click does, and a clicked action plays out in full.
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const CONTROL_SEL = "button, input, select, textarea, label, a, summary, [role=radio], #topbar, #railwrap, #joywrap, #actions, #wheel, #tray, #bgopts, #panel, #emote, #livebar, #saybox, #campreview, #scope";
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

// Style rail keyboard: arrows move and select, Home/End jump.
$("styles").addEventListener("keydown", (e) => {
  const ids = RAIL.map((s) => s.id); const i = ids.indexOf(scene.styleId);
  let n = -1;
  if (e.key === "ArrowDown" || e.key === "ArrowRight") n = (i + 1) % ids.length;
  else if (e.key === "ArrowUp" || e.key === "ArrowLeft") n = (i - 1 + ids.length) % ids.length;
  else if (e.key === "Home") n = 0;
  else if (e.key === "End") n = ids.length - 1;
  if (n < 0) return;
  e.preventDefault(); e.stopPropagation();
  const b = styleBtns.get(ids[n]); b?.click(); b?.focus({ preventScroll: true });
});

// Rail end fades
const rail = $("styles");
function railFades(): void { const max = rail.scrollHeight - rail.clientHeight; rail.classList.toggle("fade-t", rail.scrollTop > 4); rail.classList.toggle("fade-b", rail.scrollTop < max - 4); }
rail.addEventListener("scroll", railFades, { passive: true });
window.addEventListener("resize", railFades);
requestAnimationFrame(railFades);

// 1.11.0 style rail hide/show
const railWrap = $("railwrap"), railTab = $("railtab");
const RAIL_KEY = "broski-rail";
function setRailHidden(h: boolean, save = true): void {
  railWrap.classList.toggle("collapsed", h);
  railTab.setAttribute("aria-expanded", String(!h));
  railTab.setAttribute("aria-label", h ? "Show styles" : "Hide styles");
  $("styles").inert = h;
  if (save) { try { localStorage.setItem(RAIL_KEY, h ? "hidden" : "shown"); } catch { /* storage blocked */ } }
}
try { if (localStorage.getItem(RAIL_KEY) === "hidden") setRailHidden(true, false); } catch { /* storage blocked */ }
railTab.addEventListener("click", () => { if (railDragged) { railDragged = false; return; } setRailHidden(!railWrap.classList.contains("collapsed")); });
// Swipe left on the rail hides it; swipe right (or tap) on the tab shows it.
let railDragged = false;
for (const el of [railWrap, railTab]) {
  let sx = 0, sy = 0, pid = -1;
  el.addEventListener("pointerdown", (e) => { sx = e.clientX; sy = e.clientY; pid = e.pointerId; railDragged = false; });
  el.addEventListener("pointerup", (e) => {
    if (e.pointerId !== pid) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) < 30 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
    const collapsed = railWrap.classList.contains("collapsed");
    if (dx < 0 && !collapsed) { setRailHidden(true); railDragged = el === railTab; }
    else if (dx > 0 && collapsed) { setRailHidden(false); railDragged = el === railTab; }
  });
}

$("styles").addEventListener("click", (e) => { if (railDragged) { e.preventDefault(); e.stopImmediatePropagation(); railDragged = false; } }, true);

// 1.11.1 tray close button
$("trayclose").addEventListener("click", () => closeWheel());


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
    if (st.id === "idle") scene.setAssist(null);
    else scene.setAssist(scene.assist === st.id ? null : st.id);   // sticky: tap again to clear
  });
  stateRow.appendChild(b); stateBtns.set(st.id, b);
}
const capEl = $("statecap");
let capFor: string | null = null;
function syncStates(): void {
  const cur = scene.assist ?? "idle";
  for (const [id, b] of stateBtns) { const on = id === cur; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); }
  const s = scene.assist;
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
function syncMouth(): void { mouthBtn.setAttribute("aria-pressed", String(scene.mouthOn)); mouthBtn.classList.toggle("on", scene.mouthOn); }
{ let on = true; try { const v = localStorage.getItem(MOUTH_KEY); if (v === "off") on = false; } catch { /* storage blocked */ } scene.setMouth(on); }
mouthBtn.addEventListener("click", () => { scene.setMouth(!scene.mouthOn); try { localStorage.setItem(MOUTH_KEY, scene.mouthOn ? "on" : "off"); } catch { /* storage blocked */ } });
syncStates(); syncMouth();
// Caption under the head, and on phones keep the head framed above the open tray.
const trayEl = $("tray");
const bgoptsEl = $("bgopts");
const scopeEl = $("scope");
const reportsEl = $("reports");
let regionByTray = false;
function placeCaption(): void {
  const hb = scene.headBox(); const cr = canvas.getBoundingClientRect();
  const phone = window.innerWidth <= 640;
  const compact = phone || window.innerWidth < 1000 || window.innerHeight < 560;
  const optSheet = phone && bgoptsEl.classList.contains("open");
  const sheetEl = !scopeEl.hidden ? scopeEl : reportsEl;
  const scopeSheet = phone && !sheetEl.hidden;
  const trayOpen = optSheet || scopeSheet || (!trayEl.hidden && getComputedStyle(trayEl).display !== "none");
  const trayTop = trayOpen ? Math.min(scopeSheet ? sheetEl.getBoundingClientRect().top : Infinity, (optSheet ? bgoptsEl : !trayEl.hidden ? trayEl : sheetEl).getBoundingClientRect().top) : Infinity;
  const typing = document.body.classList.contains("typing") || document.body.classList.contains("emote-on");
  const regTop = $("topbar").getBoundingClientRect().bottom + 6;
  if (compact && trayOpen && !typing && (phone || trayTop - 34 - regTop >= 150)) {
    scene.setHeadRegion(regTop, trayTop - 34); regionByTray = true;
  } else if (regionByTray) { regionByTray = false; if (!typing) scene.setHeadRegion(null); }
  if (!capEl.hidden) {
    let y = cr.top + hb.y + hb.ry * 1.42;
    y = Math.min(y, trayTop - 30);
    capEl.style.transform = "translate(" + Math.round(cr.left + hb.x) + "px," + Math.round(y) + "px) translateX(-50%)";
  }
  requestAnimationFrame(placeCaption);
}
requestAnimationFrame(placeCaption);

// 1.13.0 camera mimic + listen-and-reply
const live = initLive(scene);
(window as unknown as { broskiLive: unknown }).broskiLive = live;
// 1.25.13: ?trackdebug=1 tracker HUD and the shared PAD emotion helpers (window.broskiPad, for agents and tests)
initTrackHud(live, scene);
(window as unknown as { broskiPad: unknown }).broskiPad = { FEELING_PAD, nearestFeeling, mixAt, padOfMix, padFromFace, faceLabel, lastEmotion };
// 1.18.0 Interview Scope mode (shares the camera and face tracker with mimic)
const scopeDbg = initScope(scene, live);
(window as unknown as { broskiScope: unknown }).broskiScope = scopeDbg;
// 1.20.0 Replay a report on Broski's face, and compare two takes (reports stay in this browser)
(window as unknown as { broskiReplay: unknown }).broskiReplay = initReplay(scene, {
  isCameraOn: () => live.camera() !== "off",
  cameraOff: () => { if (live.camera() !== "off") $("cambtn").click(); },
  scopeBusy: () => scopeDbg.phase() === "on" || scopeDbg.phase() === "starting",
});

initBackgrounds(scene);
// 1.22.8 Demo mode
(window as unknown as { broskiClean: unknown }).broskiClean = initClean();   /* before the demo and tooltips so Esc restores the controls first */
initPip(scene);   /* 1.25.4 */
(window as unknown as { broskiDemo: unknown }).broskiDemo = initDemo(scene, live.voice);
// 1.22.1 tooltips
initTooltips();
// 1.25.0 Person creator
initPerson(scene);
