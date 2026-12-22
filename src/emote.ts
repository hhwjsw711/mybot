// "Emote with me" mode: type a line, the avatar reacts to its mood live, replay it with captions, save a clip, share on X.
// Everything is client-side: sentiment is a local lexicon, clips are recorded with MediaRecorder, nothing is uploaded.
import { emitEmotion, padOf } from "./pad";
import type { BroskiScene, FeelingId } from "./engine";
import { analyze, latestPhrase, toExpression } from "./mood";
import type { Expression } from "./mood";
import { claimMode, registerMode } from "./modes";

const MAX = 250;
const DEBOUNCE_MS = 160, MAXWAIT_MS = 380, MIN_REFIRE_MS = 450;
const IDLE_MS = 1500, IDLE_KEEP_MS = 450, TAIL_MS = 1500, CLIP_MAX_MS = 15000;
const MAX_ENTRIES = 3000;
const SITE = location.origin;
const SHARE_LINE = "I made my avatar react to a line of text on mybot.wtf.";

export interface Entry { t: number; text: string; mood: string; expression: Expression | null; fire: boolean }
interface Clip { blob: Blob; url: string; name: string; type: string }

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const reduceMotion = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function pickMime(): { mime: string; ext: "mp4" | "webm" } | null {
  if (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement.prototype.captureStream !== "function") return null;
  const list: [string, "mp4" | "webm"][] = [
    ["video/mp4;codecs=avc1.42E01E", "mp4"], ["video/mp4;codecs=avc1", "mp4"], ["video/mp4", "mp4"],
    ["video/webm;codecs=vp9", "webm"], ["video/webm;codecs=vp8", "webm"], ["video/webm", "webm"],
  ];
  for (const [mime, ext] of list) { try { if (MediaRecorder.isTypeSupported(mime)) return { mime, ext }; } catch { /* try next */ } }
  return null;
}

export function initEmote(scene: BroskiScene): void {
  const btn = $("emotebtn"), box = $("emote"), input = $<HTMLTextAreaElement>("em-input"), count = $("em-count");
  const moodEl = $("em-mood"), moodLbl = moodEl.querySelector(".em-lbl") as HTMLElement;
  const playBtn = $<HTMLButtonElement>("em-play"), restartBtn = $<HTMLButtonElement>("em-restart"), doneBtn = $<HTMLButtonElement>("em-done"), saveBtn = $<HTMLButtonElement>("em-save"), shareBtn = $<HTMLButtonElement>("em-share");
  const closeBtn = $("em-close"), statusEl = $("em-status"), caption = $("em-caption");
  const recEl = $("em-rec"), hintEl = $("em-hint"), timerEl = $("em-timer"), confirmEl = $("em-confirm"), stepsEl = box.querySelector(".em-steps") as HTMLElement;
  const mime = pickMime();

  let active = false, prevFeeling: FeelingId | null = scene.selectedMood;
  let entries: Entry[] = [];
  let t0: number | null = null;
  let heldExpr: Expression | null = null, heldAxis = "none", heldLevel = 0;
  let curExpr: Expression | null = null, curAxis = "none", curLevel = 0, lastTerminal = "", lastFireAt = -1e9;
  let debounceTimer = 0, firstPending = 0;
  const timers = new Set<number>();
  let playing = false, recording = false, recorder: MediaRecorder | null = null, discard = false;
  let sched: number[] = [], idx = 0, startAt = 0, endAt = 0, raf = 0, recSecShown = -1;
  let clip: Clip | null = null;
  let captionText = "";
  let recCanvas: HTMLCanvasElement | null = null, recCtx: CanvasRenderingContext2D | null = null;

  const later = (fn: () => void, ms: number): void => { const id = window.setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
  const clearTimers = (): void => { for (const id of timers) clearTimeout(id); timers.clear(); };
  const setStatus = (s: string): void => { statusEl.textContent = s; };

  // ---------- caption ----------
  function captionFor(text: string): string {
    let t = latestPhrase(text).text;
    t = stripEmoji(t);
    if (t.length > 110) t = "\u2026" + t.slice(t.length - 108).replace(/^\S*\s/, "");
    return t;
  }
  function showCaption(text: string): void {
    captionText = text;
    if (!text) { caption.classList.remove("on"); return; }
    caption.textContent = text; caption.hidden = false;
    requestAnimationFrame(() => caption.classList.add("on"));
  }
  function hideCaption(): void { captionText = ""; caption.classList.remove("on"); }
  caption.addEventListener("transitionend", () => { if (!caption.classList.contains("on")) caption.hidden = true; });

  // ---------- mood ----------
  const EMOJI_RE = /[\p{Extended_Pictographic}️‍⃣]/gu;
  const stripEmoji = (t: string): string => t.replace(EMOJI_RE, "").replace(/\s{2,}/g, " ").trim();
  function updateMoodUI(e: Expression | null): void {
    const lbl = e ? e.label : "Type to start recording";
    if (moodLbl.textContent === lbl) return;
    moodLbl.textContent = lbl;
    moodEl.classList.remove("pop"); void moodEl.offsetWidth; moodEl.classList.add("pop");
  }
  function applyExpr(e: Expression, fire: boolean): void {
    scene.setFace(e.axis);                                   // sustained eye shape + head offset, blended by springs
    if (fire) {
      if (e.gesture) scene.perform(e.gesture);
      if (e.extra) { const g = e.extra; later(() => scene.perform(g), 520); }
    }
    updateMoodUI(e);
  }

  // ---------- live typing ----------
  function updateCounter(n: number): void {
    count.textContent = n + "/" + MAX;
    count.classList.toggle("warn", n >= MAX - 20 && n < MAX);
    count.classList.toggle("max", n >= MAX);
    setButtons();
  }
  // ---------- step flow: 1 Record, 2 Preview, 3 Save & share ----------
  type Step = 1 | 2 | 3;
  let step: Step = 1, takeDone = false, previewed = false, saved = false, recStart = 0, recTimer = 0;
  const fmt = (ms: number): string => { const t = Math.max(0, Math.floor(ms / 1000)); return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0"); };
  function takeMs(): number { return entries.length ? sched0() : 0; }
  function sched0(): number { const sc = schedule(); return sc[sc.length - 1] + TAIL_MS; }
  function setPrimary(b: HTMLButtonElement | null): void { for (const x of [doneBtn, playBtn, saveBtn, shareBtn]) x.classList.toggle("primary", x === b); }
  function renderFlow(): void {
    const hasText = input.value.trim().length > 0;
    step = !takeDone ? 1 : saved ? 3 : 2;
    for (const li of stepsEl.querySelectorAll<HTMLElement>("li")) {
      const n = Number(li.dataset.step);
      li.classList.toggle("cur", n === step); li.classList.toggle("done", n < step);
      if (n === step) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    }
    recEl.hidden = !(step === 1 && hasText);
    doneBtn.hidden = step !== 1;
    doneBtn.disabled = !hasText;
    // Save clip and Share on X stay visible but disabled until they can be used (aria-disabled, guarded in the click handlers).
    playBtn.hidden = step === 1;
    const saveOff = !takeDone || !mime, shareOff = !saved;
    for (const [b, off] of [[saveBtn, saveOff], [shareBtn, shareOff]] as [HTMLButtonElement, boolean][]) {
      b.setAttribute("aria-disabled", off ? "true" : "false"); b.classList.toggle("off", off);
    }
    hintEl.hidden = takeDone;
    restartBtn.hidden = !hasText && !clip;
    input.readOnly = takeDone || playing;
    box.classList.toggle("locked", takeDone);
    if (step === 1) setPrimary(hasText ? doneBtn : null);
    else if (step === 2) setPrimary(previewed ? saveBtn : playBtn);
    else setPrimary(shareBtn);
    if (!mime) saveBtn.title = "Recording is not supported in this browser";
    if (step === 2 && !previewed) { /* preview first */ }
    playBtn.textContent = playing && !recording ? "\u25A0 Stop" : (idx > 0 ? "\u21BB Replay" : "\u25B6 Play");
    playBtn.setAttribute("aria-label", playing && !recording ? "Stop playback" : (idx > 0 ? "Replay" : "Play"));
    box.classList.toggle("playing", playing);
  }
  function setButtons(): void { renderFlow(); }
  function startRecTimer(): void {
    if (recTimer) return;
    recStart = performance.now();
    const loop = (): void => { if (!active || takeDone) { recTimer = 0; return; } timerEl.textContent = fmt(performance.now() - recStart); recTimer = window.setTimeout(loop, 250); };
    loop();
  }
  function finishTake(): void {
    if (takeDone || !input.value.trim()) return;
    takeDone = true; clearTimeout(recTimer); recTimer = 0;
    input.blur();
    const secs = (sched0() / 1000).toFixed(1);
    setStatus("Take finished, " + secs + "s. Preview it, then save a clip.");
    renderFlow();
  }
  // Synchronous mood on every keystroke. The phrase includes the word being typed. A neutral result never
  // replaces the last strong mood (no neutral gaps mid-sentence); only empty text or a new strong mood changes it.
  function moodFor(text: string): { expr: Expression | null; axis: string; level: number; terminal: string } {
    if (!text.trim()) return { expr: null, axis: "none", level: 0, terminal: "" };
    const m = analyze(text);
    if (m.axis === "neutral" && heldExpr && heldAxis !== "neutral" && heldAxis !== "none") return { expr: heldExpr, axis: heldAxis, level: heldLevel, terminal: m.terminal };
    return { expr: toExpression(m), axis: m.axis, level: m.level, terminal: m.terminal };
  }
  function analyzeNow(): void {
    const text = input.value;
    if (!text.trim()) { curAxis = "none"; curLevel = 0; curExpr = null; heldExpr = null; heldAxis = "none"; heldLevel = 0; lastTerminal = ""; scene.setFace(null); updateMoodUI(null); return; }
    const r = moodFor(text); const now = performance.now();
    const changedAxis = r.axis !== curAxis, levelUp = !changedAxis && r.level > curLevel;
    const beat = r.terminal !== "" && r.terminal !== lastTerminal && r.axis !== "neutral";
    let fire = (changedAxis && r.axis !== "neutral") || levelUp || beat;
    if (fire && !changedAxis && now - lastFireAt < MIN_REFIRE_MS) fire = false;
    lastTerminal = r.terminal;
    curAxis = r.axis; curLevel = r.level; curExpr = r.expr;
    if (r.axis !== "neutral") { heldExpr = r.expr; heldAxis = r.axis; heldLevel = r.level; }
    if (fire) lastFireAt = now;
    if (r.expr) applyExpr(r.expr, fire);
    // 1.25.13: typed text joins the shared PAD emotion space (broski:emotion, source "text")
    if (r.expr && fire) emitEmotion({ source: "text", feeling: r.expr.feeling, pad: padOf(r.expr.feeling, Math.min(1, 0.4 + 0.2 * r.level)), label: r.expr.label, confidence: Math.min(1, 0.3 + 0.2 * r.level) });
  }
  function onInput(): void {
    let v = input.value.replace(/[\r\n]+/g, " ");
    if (v.length > MAX) v = v.slice(0, MAX);
    if (v !== input.value) input.value = v;
    updateCounter(v.length);
    if (playing) return;
    if (idx > 0) { idx = 0; setPlayUI(); }
    const now = performance.now();
    if (t0 === null) t0 = now;
    analyzeNow();
    if (v.trim()) scene.talk(0.32);                          // 1.12.0: lip-flap while typing, then settle to the mood shape
    if (entries.length < MAX_ENTRIES) {
      const prev = entries.length ? entries[entries.length - 1] : null;
      const fire = !!curExpr && curAxis !== "neutral" && (!prev || prev.mood !== curAxis);
      entries.push({ t: now - t0, text: v, mood: curAxis, expression: curExpr, fire });
    }
    scene.blinkHold = true;
    if (v.trim()) startRecTimer();
    setButtons();
    if (v.length >= MAX) { finishTake(); setStatus("Limit reached: 250 characters. Take finished."); }
  }
  input.addEventListener("input", onInput);
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") e.stopPropagation();          // typing must never reach the WASD / 1-4 / Q shortcuts
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); finishTake(); }
  });
  input.addEventListener("keyup", (e) => e.stopPropagation());
  input.addEventListener("paste", () => requestAnimationFrame(onInput));
  input.addEventListener("focus", layout); input.addEventListener("blur", () => later(layout, 60));

  // ---------- playback ----------
  function schedule(): number[] {
    const out: number[] = []; let acc = 0;
    for (let i = 0; i < entries.length; i++) {
      if (i > 0) { const gap = entries[i].t - entries[i - 1].t; acc += gap > IDLE_MS ? IDLE_KEEP_MS : gap; }  // no dead air over long idle gaps
      out.push(acc);
    }
    return out;
  }
  function setPlayUI(): void {
    playBtn.textContent = playing ? "\u25A0 Stop" : (idx > 0 ? "\u21BB Replay" : "\u25B6 Play");
    playBtn.setAttribute("aria-label", playing ? "Stop playback" : (idx > 0 ? "Replay" : "Play"));
    box.classList.toggle("playing", playing);
    input.readOnly = playing;
    setButtons();
  }
  function applyEntry(e: Entry): void {
    showCaption(captionFor(e.text));
    scene.talk(0.3);
    if (e.expression) applyExpr(e.expression, e.fire);
  }
  function startPlayback(record: boolean): void {
    if (!entries.length) return;
    stopPlayback(true);
    clearTimers();
    scene.setFeeling(prevFeeling); scene.setFace(null); updateMoodUI(null);
    sched = schedule(); idx = 0; endAt = sched[sched.length - 1] + TAIL_MS;
    playing = true; input.blur(); hideCaption(); setStatus("");
    if (record) { if (!startRecorder()) { playing = false; setPlayUI(); return; } }
    startAt = performance.now();
    setPlayUI();
    raf = requestAnimationFrame(tick);
  }
  function tick(): void {
    if (!playing) return;
    const el = performance.now() - startAt;
    while (idx < entries.length && sched[idx] <= el) { applyEntry(entries[idx]); idx++; }
    if (recording) {
      const s = Math.floor(el / 1000);
      if (s !== recSecShown) { recSecShown = s; setStatus("Saving clip\u2026 " + s + "s"); }
    }
    if ((recording && el >= CLIP_MAX_MS) || el >= endAt) { finishPlayback(); return; }
    raf = requestAnimationFrame(tick);
  }
  function finishPlayback(): void {
    const wasRecording = recording;
    cancelAnimationFrame(raf); playing = false;
    if (!wasRecording) { previewed = true; setStatus("Preview done. Save it as a clip."); }
    later(hideCaption, 350);
    if (recording) stopRecorder(false);
    idx = Math.max(idx, 1); setPlayUI();
  }
  function stopPlayback(silent: boolean): void {
    if (!playing && !recording) return;
    cancelAnimationFrame(raf); playing = false;
    if (recording) stopRecorder(true);
    clearTimers(); hideCaption();
    if (!silent) { scene.setFeeling(prevFeeling); scene.setFace(null); updateMoodUI(null); setStatus(""); }
    setPlayUI();
  }

  // ---------- clip recording (WebGL canvas + fx + captions composited into a 2D canvas) ----------
  function startRecorder(): boolean {
    if (!mime) { setStatus("Recording is not supported in this browser"); return false; }
    const src = scene.canvas; const long = Math.max(src.width, src.height), short = Math.min(src.width, src.height);
    const k = Math.min(1, 1280 / long, 720 / short);
    const w = Math.max(2, Math.round((src.width * k) / 2) * 2), h = Math.max(2, Math.round((src.height * k) / 2) * 2);
    recCanvas = document.createElement("canvas"); recCanvas.width = w; recCanvas.height = h;
    recCtx = recCanvas.getContext("2d");
    if (!recCtx) return false;
    composite();                                           // first frame before the stream starts
    const stream = recCanvas.captureStream(30);
    const chunks: Blob[] = []; discard = false;
    try { recorder = new MediaRecorder(stream, { mimeType: mime.mime, videoBitsPerSecond: 2_500_000 }); }
    catch { setStatus("Could not start recording"); recCanvas = null; recCtx = null; return false; }
    const rec = recorder;
    rec.ondataavailable = (ev) => { if (ev.data && ev.data.size) chunks.push(ev.data); };
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      recording = false; recorder = null; recCanvas = null; recCtx = null; recSecShown = -1;
      if (!active) scene.blinkHold = false;
      if (discard) { setPlayUI(); return; }
      const type = (rec.mimeType || mime.mime).split(";")[0];
      const blob = new Blob(chunks, { type });
      if (!blob.size) { setStatus("Recording failed: empty clip"); setPlayUI(); return; }
      if (clip) URL.revokeObjectURL(clip.url);
      const name = "avatar-emote." + mime.ext;
      clip = { blob, url: URL.createObjectURL(blob), name, type };
      download(clip);
      saved = true;
      setStatus("Clip saved (" + (blob.size / 1048576).toFixed(1) + " MB). Share it on\u00a0X.");
      setPlayUI();
    };
    rec.start(250); recording = true; scene.blinkHold = true;
    setStatus("Saving clip\u2026 0s");
    return true;
  }
  function stopRecorder(cancel: boolean): void {
    discard = cancel;
    const r = recorder;
    if (r && r.state !== "inactive") r.stop(); else { recording = false; }
  }
  function download(c: Clip): void {
    const a = document.createElement("a"); a.href = c.url; a.download = c.name; a.rel = "noopener";
    document.body.appendChild(a); a.click(); a.remove();
  }
  function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
    const words = text.split(" "); const lines: string[] = []; let cur = "";
    for (const w of words) { const t = cur ? cur + " " + w : w; if (cur && ctx.measureText(t).width > maxW) { lines.push(cur); cur = w; } else cur = t; }
    if (cur) lines.push(cur);
    return lines;
  }
  function composite(): void {
    if (!recCtx || !recCanvas) return;
    const w = recCanvas.width, h = recCanvas.height, ctx = recCtx;
    ctx.drawImage(scene.canvas, 0, 0, w, h);
    if (!captionText || !caption.classList.contains("on")) return;
    const fs = Math.max(18, Math.min(34, Math.round(w * 0.034)));
    ctx.font = '600 ' + fs + 'px system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",sans-serif';
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    let lines = wrapLines(ctx, captionText, w * 0.84);
    if (lines.length > 3) lines = lines.slice(-3);
    const lh = fs * 1.3, padX = fs * 0.8, padY = fs * 0.5;
    const bw = Math.min(w * 0.9, Math.max(...lines.map((l) => ctx.measureText(l).width)) + padX * 2), bh = lines.length * lh + padY * 2;
    const bx = (w - bw) / 2, by = h - h * 0.07 - bh, r = fs * 0.7;
    ctx.fillStyle = "rgba(16,16,16,0.76)";
    ctx.beginPath(); ctx.moveTo(bx + r, by); ctx.arcTo(bx + bw, by, bx + bw, by + bh, r); ctx.arcTo(bx + bw, by + bh, bx, by + bh, r); ctx.arcTo(bx, by + bh, bx, by, r); ctx.arcTo(bx, by, bx + bw, by, r); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#fff";
    lines.forEach((l, i) => ctx.fillText(l, w / 2, by + padY + lh * (i + 0.5)));
  }
  scene.onFrame = () => { if (recording) composite(); };

  // ---------- share ----------
  async function share(): Promise<void> {
    const intent = "https://x.com/intent/post?text=" + encodeURIComponent(SHARE_LINE + " " + SITE);
    if (clip) {
      const file = new File([clip.blob], clip.name, { type: clip.type });
      const coarse = window.matchMedia("(pointer: coarse)").matches;
      if (coarse && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], text: SHARE_LINE + " " + SITE }); setStatus("Shared"); return; }
        catch (err) { if ((err as DOMException).name === "AbortError") return; /* fall through to the X intent */ }
      }
    }
    window.open(intent, "_blank", "noopener");
    setStatus(clip ? "Attach your saved clip" : "Save a clip, then attach it");
  }

  // ---------- buttons ----------
  playBtn.addEventListener("click", () => { if (playing) stopPlayback(false); else startPlayback(false); });
  for (const b of [saveBtn, shareBtn]) b.addEventListener("pointerdown", (e) => { if (b.getAttribute("aria-disabled") === "true") e.preventDefault(); });   // keep focus in the textarea
  saveBtn.addEventListener("click", () => { if (saveBtn.getAttribute("aria-disabled") === "true") return; if (!playing) startPlayback(true); });
  shareBtn.addEventListener("click", () => { if (shareBtn.getAttribute("aria-disabled") === "true") return; void share(); });
  function clearAll(): void {
    stopPlayback(true); clearTimeout(debounceTimer); debounceTimer = 0; firstPending = 0; clearTimers();
    input.value = ""; entries = []; t0 = null; curExpr = null; curAxis = "none"; curLevel = 0; lastTerminal = ""; heldExpr = null; heldAxis = "none"; heldLevel = 0; idx = 0; takeDone = false; previewed = false; saved = false; confirmEl.hidden = true; clearTimeout(recTimer); recTimer = 0;
    if (clip) { URL.revokeObjectURL(clip.url); clip = null; }
    scene.setFeeling(prevFeeling); scene.setFace(null); updateMoodUI(null); setStatus(""); hideCaption(); updateCounter(0); setPlayUI();
    if (active) input.focus({ preventScroll: true });
  }
  doneBtn.addEventListener("click", finishTake);
  function askRestart(): void {
    if (!input.value.trim() && !clip) return;
    if (!saved) { confirmEl.hidden = false; return; }
    clearAll();
  }
  restartBtn.addEventListener("click", askRestart);
  $("em-yes").addEventListener("click", () => { confirmEl.hidden = true; clearAll(); });
  $("em-no").addEventListener("click", () => { confirmEl.hidden = true; });
  closeBtn.addEventListener("click", () => exit());
  btn.addEventListener("click", () => { if (active) exit(); else enter(); });
  scene.canvas.addEventListener("pointerdown", () => { if (active && document.activeElement === input) input.blur(); });

  // ---------- mode ----------
  function enter(): void {
    if (active) return;
    claimMode("emote");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));   // closes the emote wheel / color sheet first
    scene.clearPreview();
    scene.setAssist(null);
    active = true; prevFeeling = scene.selectedMood;
    document.body.classList.add("emote-on"); box.hidden = false; box.classList.remove("in"); void box.offsetWidth; box.classList.add("in");
    btn.setAttribute("aria-pressed", "true");
    window.scrollTo(0, 0);
    updateCounter(input.value.length); setPlayUI(); layout();
    input.focus({ preventScroll: true });
  }
  function exit(): void {
    if (!active) return;
    stopPlayback(true); clearTimeout(debounceTimer); debounceTimer = 0; clearTimers();
    active = false; hideCaption(); caption.hidden = true;
    scene.blinkHold = false;
    document.body.classList.remove("emote-on"); box.hidden = true; box.classList.remove("in");
    btn.setAttribute("aria-pressed", "false");
    if (document.activeElement === input) input.blur();
    setTyping(false);
    scene.clearPreview();
    // With Type closed, setFeeling restores the pose too, including a cleared mood.
    scene.setFeeling(prevFeeling); updateMoodUI(null);
    entries = []; t0 = null; curExpr = null; curAxis = "none"; curLevel = 0; lastTerminal = ""; heldExpr = null; heldAxis = "none"; heldLevel = 0; idx = 0; takeDone = false; previewed = false; saved = false; confirmEl.hidden = true; clearTimeout(recTimer); recTimer = 0;
    input.value = ""; updateCounter(0); setStatus("");
    if (clip) { URL.revokeObjectURL(clip.url); clip = null; }
  }
  registerMode("emote", { label: "Type", isOn: () => active, off: () => exit() });
  window.addEventListener("keydown", (e) => { if (active && e.key === "Escape") { e.preventDefault(); exit(); } });

  // Keep the composer above the on-screen keyboard and captions above the composer (visual viewport aware).
  // 1.8.0 typing view (phones): pin the stage and HUD to the visual viewport, lock page scroll, frame the face
  // large between the top of the visible area and the composer, reset to a front-facing shot.
  const stage = document.getElementById("stage") as HTMLElement, hud = document.getElementById("hud") as HTMLElement;
  const otherFields = [...document.querySelectorAll<HTMLElement>("input, select, textarea")].filter((e) => e !== input);
  let typing = false; let prevCam: { yaw: number; pitch: number; dist: number } | null = null;
  const isPhone = (): boolean => window.innerWidth < 900 && window.matchMedia("(pointer: coarse)").matches;
  function lockScroll(): void {
    const y = window.scrollY;
    document.documentElement.classList.add("typing-lock");
    document.body.style.top = -y + "px";
    (document.body as HTMLElement & { __lockY?: number }).__lockY = y;
  }
  function unlockScroll(): void {
    document.documentElement.classList.remove("typing-lock");
    document.body.style.top = ""; document.body.style.left = "";
    window.scrollTo(0, 0);
  }
  let watchdog = 0;
  /** 1.9.0: fully undo the typing view and any pinned/locked layout, whatever state it was left in. */
  function restoreLayout(resetCamera: boolean): void {
    typing = false; clearTimeout(watchdog); watchdog = 0;
    document.body.classList.remove("typing", "emote-kb");
    unlockScroll();
    for (const el of [stage, hud]) for (const p of ["top", "left", "height", "width", "transform"]) el.style.removeProperty(p);
    for (const p of ["bottom", "top", "transform"]) box.style.removeProperty(p);
    scene.setFrameMaxScale(1);
    scene.setHeadRegion(null);
    for (const e of otherFields) { const t = e.dataset.tab ?? ""; if (t) e.setAttribute("tabindex", t); else e.removeAttribute("tabindex"); }
    if (resetCamera) scene.resetView();
    const chips = document.getElementById("styles");
    const chip = chips?.querySelector<HTMLElement>("button.on");
    if (chips && chip) { const a = chip.getBoundingClientRect(), b = chips.getBoundingClientRect(); if (a.left < b.left || a.right > b.right) chips.scrollLeft += a.left - b.left - (b.width - a.width) / 2; }
  }
  function armWatchdog(): void {
    clearTimeout(watchdog);
    if (!typing) return;
    watchdog = window.setTimeout(() => { if (typing && document.activeElement !== input) { restoreLayout(false); layout(); } }, 550);
  }
  function setTyping(on: boolean): void {
    if (on === typing) return;
    typing = on;
    document.body.classList.toggle("typing", on);
    armWatchdog();
    if (on) {
      lockScroll();
      prevCam = scene.cameraState();
      scene.resetView();
      for (const e of otherFields) { e.dataset.tab = e.getAttribute("tabindex") ?? ""; e.setAttribute("tabindex", "-1"); }
    } else {
      restoreLayout(false);
      if (prevCam) { restoreCam(prevCam); prevCam = null; }
    }
  }
  function restoreCam(c: { yaw: number; pitch: number; dist: number }): void {
    const cur = scene.cameraState();
    scene.orbit(-(c.yaw - cur.yaw) / 0.008, (c.pitch - cur.pitch) / 0.006);
    scene.zoom(c.dist / cur.dist);
  }
  function layout(): void {
    if (!active) { if (typing) setTyping(false); return; }
    const vv = window.visualViewport;
    const focused = document.activeElement === input;
    const wantTyping = isPhone() && focused;
    setTyping(wantTyping);
    if (typing && vv) {
      const top = vv.offsetTop, h = vv.height;
      stage.style.top = top + "px"; stage.style.height = h + "px";
      hud.style.top = top + "px"; hud.style.height = h + "px";
      const kb = Math.max(0, window.innerHeight - (top + h));
      box.style.bottom = kb + 8 + "px";
      if (window.scrollY !== 0) window.scrollTo(0, 0);
      const boxTop = box.getBoundingClientRect().top - top;
      scene.setFrameMaxScale(1.6);
      scene.setHeadRegion(8, Math.max(60, boxTop - 10));
      caption.style.bottom = Math.max(0, window.innerHeight - box.getBoundingClientRect().top + 12) + "px";
      return;
    }
    const kb = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
    const kbOpen = kb > 60 && window.innerWidth < 900;
    box.style.bottom = kb > 60 ? kb + 8 + "px" : "";
    document.body.classList.toggle("emote-kb", kbOpen);
    const top = box.getBoundingClientRect().top;
    scene.setHeadRegion(kbOpen ? 10 : null, top - 12);
    caption.style.bottom = Math.max(0, window.innerHeight - top + 12) + "px";
  }
  window.visualViewport?.addEventListener("resize", () => { armWatchdog(); layout(); });
  window.visualViewport?.addEventListener("scroll", layout);
  window.addEventListener("resize", layout);
  const hardRestore = (): void => { if (!typing && !document.documentElement.classList.contains("typing-lock")) return; if (document.activeElement === input && active) return; restoreLayout(false); layout(); };
  window.addEventListener("orientationchange", () => setTimeout(hardRestore, 300));
  window.addEventListener("pageshow", hardRestore);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") hardRestore(); });
  input.addEventListener("blur", () => setTimeout(hardRestore, 80));

  // Reset view button: leave the typing view, close the composer unless a take is in progress, reset camera and layout.
  const resetBtn = document.getElementById("resetbtn");
  resetBtn?.addEventListener("click", () => {
    const hasTake = input.value.trim().length > 0 || entries.length > 0 || !!clip;
    if (document.activeElement === input) input.blur();
    if (active && !hasTake) exit();
    prevCam = null;
    restoreLayout(true);
    window.scrollTo(0, 0);
    if (active) layout();
  });
  new ResizeObserver(layout).observe(box);

  updateCounter(0); setPlayUI(); updateMoodUI(null);
  (window as unknown as { broskiEmote: unknown }).broskiEmote = {
    timeline: (): Entry[] => entries,
    state: () => ({ active, playing, recording, axis: curAxis, level: curLevel, feeling: scene.feeling, caption: captionText, hasClip: !!clip, clipType: clip?.type ?? null, mime: mime?.mime ?? null }),
    enter, exit,
  };
}
