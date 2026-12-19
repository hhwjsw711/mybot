// 1.20.0 Interview Scope reports: Replay (Broski acts out a report's moments on his own face at their timestamps) and
// Compare two takes (counts and rate per minute per signal, in plain words). Reports stay on this device (localStorage, last 10).
// The verdict is always Inconclusive; nothing here judges honesty.
import type { BroskiScene, FeelingId, GestureId } from "./engine";
import { claimMode } from "./modes";
import { TITLES, MEANING, DISCLAIMER } from "./scope";

export interface RMoment { n: number; t: number; end: number; kind: string; title: string; detail: string }
export interface ScopeReport { createdAt: string; durationSec: number; moments: RMoment[] }
export interface SavedReport { id: string; name: string; savedAt: string; report: ScopeReport }
const KEY = "broski-scope-reports-v1", MAX = 10, MAX_BYTES = 2_000_000, MAX_SEC = 6 * 3600;

// ---------------- validation ----------------
export function validateReport(raw: unknown): { ok: true; report: ScopeReport } | { ok: false; error: string } {
  const bad = (error: string): { ok: false; error: string } => ({ ok: false, error });
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return bad("This file isn't an Interview Scope report. Use an interview-scope file downloaded from Avatar.");
  const o = raw as Record<string, unknown>;
  if (typeof o.app === "string" && !/interview scope/i.test(o.app)) return bad("This JSON comes from another app, not Interview Scope.");
  if (!Array.isArray(o.moments)) return bad("This report has no list of moments, so there is nothing to replay or compare.");
  if (o.moments.length > 5000) return bad("This report has too many moments to load.");
  const moments: RMoment[] = [];
  for (let i = 0; i < o.moments.length; i++) {
    const m = o.moments[i] as Record<string, unknown> | null;
    if (!m || typeof m !== "object") return bad("Moment " + (i + 1) + " is not readable.");
    const t = m.t, kind = m.kind;
    if (typeof t !== "number" || !Number.isFinite(t) || t < 0 || t > MAX_SEC) return bad("Moment " + (i + 1) + " has no valid time.");
    if (typeof kind !== "string" || !kind || kind.length > 40) return bad("Moment " + (i + 1) + " has no signal type.");
    const end = typeof m.end === "number" && Number.isFinite(m.end) && m.end >= t ? Math.min(m.end, MAX_SEC) : t;
    const str = (v: unknown, n: number): string => (typeof v === "string" ? v.slice(0, n) : "");
    moments.push({ n: typeof m.n === "number" && Number.isFinite(m.n) ? Math.round(m.n) : i + 1, t, end, kind, title: TITLES[kind]?.[0] ?? (str(m.title, 60) || kind), detail: str(m.detail, 160) });
  }
  moments.sort((a, b) => a.t - b.t);
  const lastT = moments.length ? Math.max(...moments.map((m) => m.end)) : 0;
  let dur = o.durationSec;
  if (dur === undefined) dur = lastT + 1;
  if (typeof dur !== "number" || !Number.isFinite(dur) || dur <= 0 || dur > MAX_SEC) return bad("This report has no valid length (durationSec).");
  if (lastT > dur + 2) return bad("Some moments are later than the end of the take, so the file looks damaged.");
  const createdAt = typeof o.createdAt === "string" && !Number.isNaN(Date.parse(o.createdAt)) ? o.createdAt : new Date().toISOString();
  return { ok: true, report: { createdAt, durationSec: +dur.toFixed(1), moments } };
}
export function parseReportText(text: string): { ok: true; report: ScopeReport } | { ok: false; error: string } {
  if (text.length > MAX_BYTES) return { ok: false, error: "This file is too big to be an Interview Scope report." };
  let raw: unknown; try { raw = JSON.parse(text); } catch { return { ok: false, error: "That file isn't valid JSON. Pick an interview-scope file downloaded from Avatar." }; }
  return validateReport(raw);
}

// ---------------- library (this device only) ----------------
const fmtT = (t: number): string => { const s = Math.max(0, Math.floor(t)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
const fmtDate = (iso: string): string => { const d = new Date(iso); return d.toLocaleDateString([], { month: "short", day: "numeric" }) + ", " + d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); };
export function loadLibrary(): SavedReport[] { try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v.filter((x) => x && x.id && x.report && Array.isArray(x.report.moments)) : []; } catch { return []; } }
function saveLibrary(list: SavedReport[]): boolean {
  let l = list.slice(0, MAX);
  while (l.length) { try { localStorage.setItem(KEY, JSON.stringify(l)); return true; } catch { l = l.slice(0, l.length - 1); } }
  return false;
}
export function addReport(report: ScopeReport, name?: string): SavedReport {
  const lib = loadLibrary();
  const dup = lib.find((x) => x.report.createdAt === report.createdAt && x.report.durationSec === report.durationSec && x.report.moments.length === report.moments.length);
  if (dup) return dup;
  const s: SavedReport = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: (name || "Take").slice(0, 48) + " \u00b7 " + fmtT(report.durationSec), savedAt: new Date().toISOString(), report };
  saveLibrary([s, ...lib]);
  return s;
}

// ---------------- compare ----------------
const NOUN: Record<string, string> = {
  brow_raise: "brow raises", head_tilt: "head tilts", head_turn: "head turns", gaze_shift: "looks away", lip_press: "lip presses", smile_asym: "one-sided smiles",
  blink_burst: "blink bursts", pause: "long pauses", quieter: "quiet drops", fast: "speed-ups", slow: "slow-downs", filler: "filler words", repeat: "repeated words", restart: "restarts",
};
export interface CompareRow { kind: string; label: string; a: number; b: number; ra: number; rb: number; change: "up" | "down" | "same"; words: string }
export function compareReports(A: ScopeReport, B: ScopeReport): { durA: number; durB: number; rows: CompareRow[] } {
  const order = Object.keys(TITLES);
  const count = (r: ScopeReport): Record<string, number> => { const c: Record<string, number> = {}; for (const m of r.moments) c[m.kind] = (c[m.kind] ?? 0) + 1; return c; };
  const ca = count(A), cb = count(B);
  const kinds = [...new Set([...Object.keys(ca), ...Object.keys(cb)])].sort((x, y) => (order.indexOf(x) + 1 || 99) - (order.indexOf(y) + 1 || 99));
  const rate = (n: number, d: number): number => +(n / (d / 60)).toFixed(1);
  const rows = kinds.map((k) => {
    const a = ca[k] ?? 0, b = cb[k] ?? 0, ra = rate(a, A.durationSec), rb = rate(b, B.durationSec);
    const diff = rb - ra, same = Math.abs(diff) < Math.max(0.15, 0.1 * Math.max(ra, rb));
    const change: CompareRow["change"] = same ? "same" : diff < 0 ? "down" : "up";
    const noun = NOUN[k] ?? (TITLES[k]?.[0] ?? k).toLowerCase(), nums = " (" + a + " \u2192 " + b + ")";
    let words: string;
    if (k === "pitch_rise") words = change === "down" ? "Pitch steadier" + nums : change === "up" ? "Pitch moved more" + nums : "Pitch about the same" + nums;
    else words = change === "down" ? "Fewer " + noun + nums : change === "up" ? "More " + noun + nums : "About the same " + noun + nums;
    return { kind: k, label: TITLES[k]?.[0] ?? k, a, b, ra, rb, change, words };
  });
  return { durA: A.durationSec, durB: B.durationSec, rows };
}

// ---------------- replay mapping ----------------
type Pose = { yaw: number; pitch: number; roll: number };
interface Act { label: string; gesture?: GestureId; again?: number; hold?: number; pose?: Pose; mix?: Partial<Record<FeelingId, number>>; still?: boolean; talk?: number; cue?: string }
const D = Math.PI / 180;
export const REPLAY_MAP: Record<string, Act> = {
  brow_raise: { label: "Brow raise", gesture: "surprised", hold: 1.2, mix: { curious: 0.85 } },
  head_tilt: { label: "Head tilt", gesture: "tilt" },
  head_nod: { label: "Nod", gesture: "nod" },
  head_turn: { label: "Head turn", hold: 1.0, pose: { yaw: 32 * D, pitch: 0, roll: 0 } },
  gaze_shift: { label: "Look away", hold: 0.9, pose: { yaw: 16 * D, pitch: -10 * D, roll: 0 } },
  lip_press: { label: "Pressed lips face", hold: 1.0, mix: { unsure: 0.9 } },
  smile_asym: { label: "Lopsided smile", hold: 1.2, mix: { warm: 0.75 }, pose: { yaw: 0, pitch: 0, roll: 7 * D } },
  blink_burst: { label: "Blink burst", gesture: "doubleBlink", again: 0.6 },
  pause: { label: "Still hold", hold: 0.7, still: true },
  pitch_rise: { label: "Pitch rises", hold: 0.8, pose: { yaw: 0, pitch: 6 * D, roll: 0 }, cue: "Pitch rises" },
  quieter: { label: "Gets quieter", cue: "Gets quieter" },
  fast: { label: "Speeds up", talk: 0.9, cue: "Speeds up" },
  slow: { label: "Slows down", cue: "Slows down" },
  filler: { label: "Filler words", talk: 0.4, cue: "Filler word" },
  repeat: { label: "Repeated words", talk: 0.5, cue: "Repeat" },
  restart: { label: "Restart", cue: "Restart" },
};
const actFor = (m: RMoment): Act => REPLAY_MAP[m.kind] ?? { label: m.title, cue: m.title };
const holdEnd = (m: RMoment, a: Act): number => (a.hold !== undefined ? m.t + Math.max(a.hold, m.end - m.t) : m.t);

export interface ReplayDebug {
  state: () => { view: string; open: boolean; t: number; dur: number; playing: boolean; current: number | null; cue: string; loaded: string | null };
  log: () => { n: number; kind: string; action: string; t: number }[];
  load: (r: unknown, name?: string) => string | null; play: () => void; pause: () => void; seek: (t: number) => void; open: (view: "replay" | "compare") => void;
  compare: (a: unknown, b: unknown) => ReturnType<typeof compareReports> | string; library: () => SavedReport[];
}

export function initReplay(scene: BroskiScene): ReplayDebug {
  const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
  const panel = $("reports"), tabR = $<HTMLButtonElement>("rp-tab-replay"), tabC = $<HTMLButtonElement>("rp-tab-compare");
  const vR = $("rp-replay"), vC = $("rp-compare"), sel = $<HTMLSelectElement>("rp-sel"), file = $<HTMLInputElement>("rp-file"), err = $("rp-err");
  const nowK = $("rp-now-k"), nowT = $("rp-now-t"), nowD = $("rp-now-d"), tl = $<HTMLCanvasElement>("rp-tl"), scrub = $<HTMLInputElement>("rp-scrub");
  const playB = $<HTMLButtonElement>("rp-play"), timeEl = $("rp-time"), restartB = $<HTMLButtonElement>("rp-restart"), cueEl = $("rpcue");
  const selA = $<HTMLSelectElement>("rp-a"), selB = $<HTMLSelectElement>("rp-b"), fileA = $<HTMLInputElement>("rp-file-a"), fileB = $<HTMLInputElement>("rp-file-b"), cerr = $("rp-cerr"), cout = $("rp-cout");
  for (const p of document.querySelectorAll<HTMLElement>(".rp-disc")) p.textContent = DISCLAIMER;
  const tctx = tl.getContext("2d")!;
  let view: "replay" | "compare" = "replay";
  let rep: ScopeReport | null = null, repId: string | null = null;
  let t = 0, playing = false, lastWall = 0, raf = 0, prevT = 0, current: RMoment | null = null, cue = "", cueUntil = 0;
  let poseOn = false, mixOn = false, logArr: { n: number; kind: string; action: string; t: number }[] = [];
  const timers: number[] = [];
  let pickA: string | null = null, pickB: string | null = null;   // a take the user chose for A or B; otherwise the two newest

  // ---------- library ui ----------
  function fillSelect(s: HTMLSelectElement, chosen: string | null): void {
    const lib = loadLibrary(); s.textContent = "";
    if (!lib.length) { const o = document.createElement("option"); o.value = ""; o.textContent = "No saved takes yet"; s.append(o); s.disabled = true; return; }
    s.disabled = false;
    for (const x of lib) { const o = document.createElement("option"); o.value = x.id; o.textContent = x.name + " \u00b7 " + fmtDate(x.report.createdAt); s.append(o); }
    if (chosen && lib.some((x) => x.id === chosen)) s.value = chosen;
  }
  function refreshLists(): void {
    fillSelect(sel, repId); const lib = loadLibrary(), has = (id: string | null): boolean => !!id && lib.some((x) => x.id === id);
    if (!has(pickA)) pickA = null; if (!has(pickB)) pickB = null;
    fillSelect(selA, pickA ?? lib[1]?.id ?? lib[0]?.id ?? null); fillSelect(selB, pickB ?? lib[0]?.id ?? null);
  }
  const byId = (id: string): SavedReport | undefined => loadLibrary().find((x) => x.id === id);
  function showErr(el: HTMLElement, msg: string): void { el.textContent = msg; el.hidden = !msg; }
  async function readFile(f: File): Promise<{ ok: true; report: ScopeReport } | { ok: false; error: string }> {
    if (f.size > MAX_BYTES) return { ok: false, error: "This file is too big to be an Interview Scope report." };
    return parseReportText(await f.text());
  }

  // ---------- replay ----------
  function setReport(s: SavedReport | null): void {
    stopPlayback(); rep = s ? s.report : null; repId = s ? s.id : null; t = 0; prevT = 0; current = null; logArr = [];
    scrub.disabled = playB.disabled = restartB.disabled = !rep;
    render();
  }
  // Browsing reports is passive. Only playback and scrubbing take over the face.
  let driving = false;
  function driveFace(): void {
    if (driving) return;
    claimMode("replay");
    scene.clearPreview();
    if (!document.body.classList.contains("chat-on")) scene.setAssist(null);
    driving = true;
  }
  function stopPlayback(): void {
    playing = false; cancelAnimationFrame(raf); raf = 0;
    for (const x of timers.splice(0)) clearTimeout(x);
    if (driving) scene.clearPreview();
    driving = false;
    release(); syncPlay();
  }
  let beforeMix: FeelingId | null = null;
  function releaseMix(): void {
    if (mixOn) scene.setFeeling(beforeMix);
    mixOn = false;
  }
  function release(): void {
    if (poseOn) { scene.setTracking(null); poseOn = false; }
    releaseMix();
  }
  function syncPlay(): void { playB.setAttribute("aria-pressed", String(playing)); playB.textContent = playing ? "Pause" : t >= (rep?.durationSec ?? 0) - 0.01 && t > 0 ? "Replay" : "Play"; panel.dataset.playing = String(playing); }
  function play(): void {
    if (!rep) return;
    driveFace();
    if (t >= rep.durationSec - 0.01) { t = 0; prevT = 0; }
    playing = true; lastWall = performance.now(); prevT = t; syncPlay();
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function pause(): void { if (!playing) return; playing = false; for (const x of timers.splice(0)) clearTimeout(x); syncPlay(); render(); }
  function seek(nt: number): void {
    if (!rep) return;
    driveFace();
    t = Math.max(0, Math.min(rep.durationSec, nt)); prevT = t; for (const x of timers.splice(0)) clearTimeout(x);
    syncPlay(); render(); if (!raf) raf = requestAnimationFrame(tick);
  }
  function fire(m: RMoment): void {
    const a = actFor(m);
    logArr.push({ n: m.n, kind: m.kind, action: a.label, t: +t.toFixed(3) });
    if (a.gesture) scene.perform(a.gesture);
    if (a.gesture && a.again) { const g = a.gesture; timers.push(window.setTimeout(() => { if (playing) scene.perform(g); }, a.again * 1000)); }
    if (a.talk) scene.talk(a.talk);
    if (a.cue) { cue = a.cue; cueUntil = m.t + 1.4; }
  }
  const env = (x: number, a: number, b: number): number => { const k = 0.22; if (x < a || x > b) return 0; const i = Math.min(1, (x - a) / k), o = Math.min(1, (b - x) / k); const e = Math.min(i, o); return e * e * (3 - 2 * e); };
  function applyHolds(): void {
    if (!rep) return;
    let yaw = 0, pitch = 0, roll = 0, still = false; const mix: Partial<Record<FeelingId, number>> = {}; let anyPose = false, anyMix = false;
    for (const m of rep.moments) {
      if (m.t > t) break;
      const a = actFor(m); if (a.hold === undefined) continue;
      const w = env(t, m.t, holdEnd(m, a)); if (w <= 0) continue;
      if (a.pose) { const s = m.kind === "head_turn" || m.kind === "gaze_shift" ? (m.n % 2 ? 1 : -1) : 1; yaw += a.pose.yaw * w * s; pitch += a.pose.pitch * w; roll += a.pose.roll * w; anyPose = true; }
      if (a.still) { still = true; anyPose = true; }
      if (a.mix) for (const [f, v] of Object.entries(a.mix)) { mix[f as FeelingId] = Math.max(mix[f as FeelingId] ?? 0, (v ?? 0) * w); anyMix = true; }
    }
    if (anyPose) { scene.setTracking({ yaw, pitch, roll, blinkL: 0, blinkR: 0, jaw: still ? 0 : 0.02 }); poseOn = true; }
    else if (poseOn) { scene.setTracking(null); poseOn = false; }
    if (anyMix) {
      if (!mixOn) beforeMix = scene.selectedMood;
      const tot = Object.values(mix).reduce((x, y) => x + (y ?? 0), 0);
      if (tot < 1) mix.calm = 1 - tot;
      scene.setFeelingMix(mix);
      mixOn = true;
    } else releaseMix();
  }
  function tick(now: number): void {
    raf = 0; if (!rep || panel.hidden) return;
    if (playing) {
      t += Math.min(0.25, (now - lastWall) / 1000); lastWall = now;
      if (t >= rep.durationSec) { t = rep.durationSec; playing = false; syncPlay(); }
      for (const m of rep.moments) { if (m.t > prevT && m.t <= t) fire(m); else if (m.t === 0 && prevT === 0 && t > 0 && !logArr.some((x) => x.n === m.n)) fire(m); }
      prevT = t;
    }
    if (t >= rep.durationSec) stopPlayback();
    else applyHolds();
    render();
    if (playing || poseOn || mixOn) raf = requestAnimationFrame(tick);
  }
  function render(): void {
    const dur = rep?.durationSec ?? 0;
    timeEl.textContent = fmtT(t) + " / " + fmtT(dur);
    if (document.activeElement !== scrub || !scrubbing) scrub.value = String(dur ? Math.round(t / dur * 1000) : 0);
    // current moment: the latest one at or before t, while it is still recent
    current = null;
    if (rep) for (const m of rep.moments) { if (m.t > t) break; if (t - m.t <= Math.max(2.2, m.end - m.t + 1.2)) current = m; }
    if (!rep) { nowK.textContent = "No take loaded"; nowT.textContent = "Pick a saved take or upload a report"; nowD.textContent = ""; }
    else if (current) { nowK.textContent = String(current.n).padStart(2, "0") + " at " + fmtT(current.t) + " \u00b7 Avatar: " + actFor(current).label; nowT.textContent = current.title; nowD.textContent = "Often means: " + (MEANING[current.kind] ?? "Many ordinary causes."); }
    else { nowK.textContent = rep.moments.length ? "Between moments" : "This take has no moments"; nowT.textContent = playing ? "Watching" : t > 0 ? "Paused" : "Ready to play"; nowD.textContent = rep.moments.length + " moments in " + fmtT(dur); }
    panel.dataset.moment = current ? current.kind : "";
    const showCue = cue && t <= cueUntil && t >= cueUntil - 1.4;
    if (showCue) { if (cueEl.textContent !== cue) cueEl.textContent = cue; cueEl.hidden = false; cueEl.classList.add("on"); } else { cueEl.classList.remove("on"); cueEl.hidden = true; }
    drawTl();
  }
  function drawTl(): void {
    const W = tl.width, H = tl.height, dur = rep?.durationSec ?? 1, x = (u: number): number => 8 + (u / dur) * (W - 16);
    tctx.clearRect(0, 0, W, H); tctx.fillStyle = "#1d4a4c"; tctx.fillRect(0, 0, W, H);
    if (!rep) return;
    tctx.font = "700 18px system-ui, -apple-system, sans-serif";
    for (const m of rep.moments) {
      const a = actFor(m), mx = x(m.t), ex = Math.max(mx + 3, x(holdEnd(m, a)));
      const on = current === m; tctx.fillStyle = on ? "#c8f06a" : "rgba(200,240,106,.55)";
      tctx.fillRect(mx - 1, 10, ex - mx + 2, H - 40);
      if (rep.moments.length <= 40 || on) { const s = String(m.n).padStart(2, "0"); tctx.fillText(s, Math.max(0, Math.min(W - 24, mx - 10)), H - 8); }
    }
    const px = x(t); tctx.fillStyle = "#eef6f3"; tctx.fillRect(px - 1.5, 0, 3, H - 26);
    tctx.beginPath(); tctx.moveTo(px - 7, 0); tctx.lineTo(px + 7, 0); tctx.lineTo(px, 9); tctx.fill();
  }
  let scrubbing = false;
  scrub.addEventListener("pointerdown", () => { scrubbing = true; });
  for (const ev of ["pointerup", "pointercancel", "change"]) scrub.addEventListener(ev, () => { scrubbing = false; });
  scrub.addEventListener("input", () => { if (rep) seek(+scrub.value / 1000 * rep.durationSec); });
  tl.addEventListener("pointerdown", (e) => { if (!rep) return; const r = tl.getBoundingClientRect(); seek(((e.clientX - r.left) / r.width * tl.width - 8) / (tl.width - 16) * rep.durationSec); });
  playB.addEventListener("click", () => { if (playing) pause(); else play(); });
  restartB.addEventListener("click", () => { seek(0); play(); });
  sel.addEventListener("change", () => { showErr(err, ""); setReport(byId(sel.value) ?? null); });
  file.addEventListener("change", async () => {
    const f = file.files?.[0]; file.value = ""; if (!f) return;
    const r = await readFile(f);
    if (!r.ok) { showErr(err, r.error); return; }
    showErr(err, ""); const s = addReport(r.report, f.name.replace(/\.json$/i, "")); refreshLists(); sel.value = s.id; setReport(s);
  });

  // ---------- compare ----------
  function renderCompare(): void {
    cout.textContent = "";
    const A = byId(selA.value), B = byId(selB.value);
    if (!A || !B) { cout.append(Object.assign(document.createElement("p"), { className: "rp-empty", textContent: "Pick two takes, or upload them, to compare." })); return; }
    const c = compareReports(A.report, B.report);
    const el = (tag: string, cls: string, text?: string): HTMLElement => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
    const dur = el("div", "rp-durs"); dur.id = "rp-durs";
    dur.append(el("span", "", "Take A " + fmtT(c.durA)), el("span", "", "Take B " + fmtT(c.durB)));
    cout.append(dur);
    if (A.id === B.id) cout.append(el("p", "rp-empty", "Take A and Take B are the same report."));
    const words = el("ul", "rp-words"); words.id = "rp-words";
    const changed = c.rows.filter((r) => r.change !== "same"), same = c.rows.filter((r) => r.change === "same");
    for (const r of [...changed, ...same]) { const li = el("li", "", r.words); li.dataset.change = r.change; li.dataset.kind = r.kind; words.append(li); }
    if (!c.rows.length) words.append(el("li", "", "Neither take has any moments."));
    cout.append(words);
    const tb = el("table", "rp-table"); tb.id = "rp-table";
    const hd = el("tr", ""); for (const h of ["Signal", "A", "B", ""]) hd.append(el("th", "", h));
    const thead = el("thead", ""); thead.append(hd); const tbody = el("tbody", "");
    for (const r of c.rows) {
      const tr = el("tr", ""); tr.dataset.kind = r.kind;
      tr.append(el("td", "", r.label), el("td", "num", r.a + " \u00b7 " + r.ra.toFixed(1) + "/min"), el("td", "num", r.b + " \u00b7 " + r.rb.toFixed(1) + "/min"), el("td", "chg " + r.change, r.change === "up" ? "Up" : r.change === "down" ? "Down" : "Same"));
      tbody.append(tr);
    }
    tb.append(thead, tbody); cout.append(tb);
  }
  selA.addEventListener("change", () => { pickA = selA.value; showErr(cerr, ""); renderCompare(); });
  selB.addEventListener("change", () => { pickB = selB.value; showErr(cerr, ""); renderCompare(); });
  for (const [inp, s] of [[fileA, selA], [fileB, selB]] as const) inp.addEventListener("change", async () => {
    const f = inp.files?.[0]; inp.value = ""; if (!f) return;
    const r = await readFile(f);
    if (!r.ok) { showErr(cerr, r.error); return; }
    showErr(cerr, ""); const saved = addReport(r.report, f.name.replace(/\.json$/i, "")); if (s === selA) pickA = saved.id; else pickB = saved.id; refreshLists(); renderCompare();
  });

  // ---------- panel ----------
  function setView(v: "replay" | "compare"): void {
    view = v; tabR.setAttribute("aria-pressed", String(v === "replay")); tabC.setAttribute("aria-pressed", String(v === "compare"));
    vR.hidden = v !== "replay"; vC.hidden = v !== "compare"; panel.dataset.view = v;
    if (v === "compare") { stopPlayback(); cue = ""; render(); renderCompare(); }
  }
  function open(v: "replay" | "compare", pickLatest = false): void {
    refreshLists();
    if (pickLatest || !rep) { const lib = loadLibrary(); if (lib[0] && (pickLatest || !rep)) { sel.value = lib[0].id; setReport(lib[0]); } else if (!lib.length) setReport(null); }
    const was = panel.hidden; panel.hidden = false; document.body.classList.add("reports-on");
    if (was) { panel.classList.remove("in"); void panel.offsetWidth; panel.classList.add("in"); }
    setView(v); render();
  }
  function close(): void { stopPlayback(); cue = ""; render(); panel.hidden = true; document.body.classList.remove("reports-on"); }
  tabR.addEventListener("click", () => setView("replay"));
  tabC.addEventListener("click", () => setView("compare"));
  $("rp-close").addEventListener("click", close);
  $("reportsopen")?.addEventListener("click", () => open("replay"));
  window.addEventListener("broski:report", (e) => { const r = validateReport((e as CustomEvent).detail); if (r.ok) addReport(r.report, "Take"); });
  window.addEventListener("broski:reports-open", (e) => { const d = (e as CustomEvent).detail as { view: "replay" | "compare" }; open(d.view, d.view === "replay"); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") pause(); });

  return {
    state: () => ({ view, open: !panel.hidden, t: +t.toFixed(3), dur: rep?.durationSec ?? 0, playing, current: current ? current.n : null, cue: cueEl.hidden ? "" : cue, loaded: repId }),
    log: () => logArr.slice(),
    load: (r, name) => { const v = validateReport(r); if (!v.ok) return v.error; const s = addReport(v.report, name); refreshLists(); sel.value = s.id; setReport(s); return null; },
    play, pause, seek, open: (v) => open(v),
    compare: (a, b) => { const x = validateReport(a), y = validateReport(b); if (!x.ok) return x.error; if (!y.ok) return y.error; return compareReports(x.report, y.report); },
    library: loadLibrary,
  };
}
