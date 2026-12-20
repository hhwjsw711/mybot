// Switch exclusive modes when the user starts an activity. Reading a saved report is passive.
//  Emote  vs Copy face / Listen / Scope: Emote drives the face itself (mood, eye shape, lip flap, no blinks) and its composer
//         sits in the bottom dock, so tracking and assistant states would fight it, and the Scope sheet and say box would overlap it.
//  Copy face + Listen: designed together (the camera pauses feeling changes while Broski replies).
//  Copy face under Scope: part of Scope. Listen + Scope: Scope reads Listen's words and stops its own recognizer.
export type ModeId = "emote" | "copyface" | "listen" | "scope" | "demo" | "record" | "replay" | "call";
interface ModeDef { label: string; isOn: () => boolean; off: () => void; settle?: () => void }
const defs = new Map<ModeId, ModeDef>();
// 1.22.8: Demo changes the look, voice and camera on its own, so it runs alone and every other mode turns it off (and it turns them off).
const BLOCKS: Record<ModeId, ModeId[]> = {
  record: ["demo", "scope", "copyface", "listen", "emote", "call"],
  emote: ["scope", "copyface", "listen", "demo", "call"],
  copyface: ["emote", "demo", "call"],
  listen: ["emote", "demo", "call"],
  scope: ["emote", "demo", "call"],
  demo: ["emote", "copyface", "listen", "scope", "call"],
  replay: ["scope", "copyface", "emote", "demo", "call"],
  call: ["demo", "emote", "listen", "scope", "copyface", "replay"],
};
const SHOW_MS = 2500;

export function registerMode(id: ModeId, def: ModeDef): void { defs.set(id, def); }

let toastEl: HTMLElement | null = null, toastTimer = 0, clearTimer = 0;
function ensureToast(): HTMLElement {
  if (toastEl) return toastEl;
  const t = document.createElement("div");
  t.id = "toast"; t.setAttribute("role", "status"); t.setAttribute("aria-live", "polite"); t.setAttribute("aria-atomic", "true");
  document.body.appendChild(t); toastEl = t; return t;
}
/** Make the live region exist early so the first message is announced. */
export function initToast(): void { ensureToast(); }
export function toast(text: string): void {
  const t = ensureToast();
  clearTimeout(toastTimer); clearTimeout(clearTimer);
  const bar = document.getElementById("topbar"); const b = bar ? bar.getBoundingClientRect().bottom : 0;
  t.style.top = Math.round(Math.max(8, b + 8)) + "px";
  t.classList.remove("on"); t.textContent = text; void t.offsetWidth; t.classList.add("on");
  toastTimer = window.setTimeout(() => { t.classList.remove("on"); clearTimer = window.setTimeout(() => { t.textContent = ""; }, 200); }, SHOW_MS);
}
const list = (a: string[]): string => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];

/** Call right before turning a mode on. Turns off whatever cannot run with it, then tells the user. */
export function claimMode(id: ModeId): ModeId[] {
  const off: ModeId[] = [];
  for (const o of BLOCKS[id]) { const d = defs.get(o); if (d && d.isOn()) { d.off(); off.push(o); } }
  for (const o of BLOCKS[id]) defs.get(o)?.settle?.();
  if (off.length) {
    const names = off.map((o) => defs.get(o)!.label), me = defs.get(id)?.label ?? id;
    toast(names.length === 1 ? names[0] + " is off. Only one of " + names[0] + " and " + me + " can run at a time." : list(names) + " are off. " + me + " can't run with them.");
  }
  return off;
}
