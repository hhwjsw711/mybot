// 1.18.0 Interview Scope mode: the visitor's own face and voice signals, live, measured on this device.
// Adapted from the interview-scope skill (signals and flag rules relative to the speaker's own median).
// Verdict is always Inconclusive. These are behavioural signals only; nothing here judges honesty.
import type { BroskiScene } from "./engine";
import type { LiveDebug } from "./live";
import { bs, type FLResult, type Pt } from "./camhub";
import { claimMode, registerMode, toast } from "./modes";

type Channel = "face" | "voice" | "words";
export interface Moment { n: number; t: number; end: number; kind: string; channel: Channel; title: string; detail: string; value: number | null }
type Phase = "off" | "starting" | "on" | "summary";

export const TITLES: Record<string, [string, Channel]> = {
  brow_raise: ["Raised eyebrows", "face"], head_tilt: ["Head tilt", "face"], head_turn: ["Head turn", "face"], gaze_shift: ["Gaze shift", "face"],
  lip_press: ["Pressed lips", "face"], smile_asym: ["One-sided smile", "face"], blink_burst: ["Blink burst", "face"],
  pitch_rise: ["Pitch rises", "voice"], pause: ["Long pause", "voice"], quieter: ["Gets quieter", "voice"],
  fast: ["Speeds up", "words"], slow: ["Slows down", "words"], filler: ["Filler words", "words"], repeat: ["Repeated words", "words"], restart: ["Restart", "words"],
};
export const MEANING: Record<string, string> = {
  brow_raise: "Often emphasis, a question, surprise or effort to recall.", head_tilt: "Often a thinking or listening posture.", head_turn: "Often looking at someone else, or away while thinking.",
  gaze_shift: "People often look away while recalling or planning words.", lip_press: "Can be concentration or a pause between phrases.", smile_asym: "Can be amusement, irony, or simply how this face smiles.",
  blink_burst: "Blinking rises with talking, thinking load, light and dry eyes.", pitch_rise: "Often emphasis, excitement or a question.", pause: "Often time to think, choose words or breathe.",
  quieter: "Often trailing off, or turning away from the mic.", fast: "Often excitement or a well-practised line.", slow: "Often careful word choice or emphasis.",
  filler: "Fillers are normal in unscripted speech.", repeat: "Repetition can buy time or add emphasis.", restart: "Common when rephrasing mid-sentence.",
};
export const DISCLAIMER = "These are behavioural signals, not a judgement of honesty. Raised brows, pauses, pitch changes and repeated words have many ordinary causes, and research doesn't support reading truthfulness from them.";
const FILLERS = new Set(["um", "uh", "er", "erm", "ah", "hmm", "mm", "uhm"]);
const FILLER_PAIRS = [["you", "know"], ["i", "mean"], ["kind", "of"], ["sort", "of"]];

const median = (a: number[]): number => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const pct = (a: number[], p: number): number => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const fmtT = (t: number): string => { const s = Math.max(0, Math.floor(t)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
const sgn = (v: number, d = 0): string => (v >= 0 ? "+" : "\u2212") + Math.abs(v).toFixed(d);

/** A condition that must hold for a minimum time before it counts. */
class Run {
  start = -1; flagged: Moment | null = null; peak = 0;
  step(on: boolean, t: number, v: number, minDur: number): "fire" | "hold" | "none" {
    if (!on) { this.start = -1; this.flagged = null; this.peak = 0; return "none"; }
    if (this.start < 0) { this.start = t; this.peak = v; }
    if (Math.abs(v) > Math.abs(this.peak)) this.peak = v;
    if (this.flagged) { this.flagged.end = t; return "hold"; }
    return t - this.start >= minDur ? "fire" : "none";
  }
}
/** Ring of recent values for a running median and MAD. */
class Hist {
  private v: number[] = []; med = NaN; mad = NaN;
  constructor(private cap: number) {}
  push(x: number): void { this.v.push(x); if (this.v.length > this.cap) this.v.splice(0, this.v.length - this.cap); }
  get n(): number { return this.v.length; }
  update(): void { if (!this.v.length) return; this.med = median(this.v); this.mad = median(this.v.map((x) => Math.abs(x - this.med))) + 1e-3; }
  values(): number[] { return this.v; }
}

export interface ScopeDebug {
  cancelAutoMirror: () => void;
  phase: () => Phase; moments: () => Moment[]; metrics: () => Record<string, unknown>;
  feedWords: (text: string, seconds: number) => void; streams: () => MediaStream[]; toggle: () => void;
}

export function initScope(scene: BroskiScene, live: LiveDebug): ScopeDebug {
  const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
  const btn = $<HTMLButtonElement>("scopebtn"), panel = $("scope"), statusEl = $("sc-status"), stopBtn = $<HTMLButtonElement>("sc-stop");
  const view = $<HTMLCanvasElement>("sc-view"), eyesC = $<HTMLCanvasElement>("sc-eyes"), mouthC = $<HTMLCanvasElement>("sc-mouth");
  const pitchC = $<HTMLCanvasElement>("sc-pitch"), tlC = $<HTMLCanvasElement>("sc-tl"), list = $<HTMLOListElement>("sc-moments");
  const cueT = $("sc-cue-t"), cueD = $("sc-cue-d"), sumEl = $("sc-sum"), liveEl = $("sc-live"), grab = $<HTMLButtonElement>("sc-grab");
  const wordsBtn = $<HTMLButtonElement>("sc-words"), wordsNote = $("sc-words-note"), reactBox = $<HTMLInputElement>("sc-react");
  const R = (id: string): HTMLElement => $("r-" + id);
  const vctx = view.getContext("2d")!, ectx = eyesC.getContext("2d")!, mctx = mouthC.getContext("2d")!, pctx = pitchC.getContext("2d")!, tctx = tlC.getContext("2d")!;
  const video = live.hub.video;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  type SRish = { lang: string; continuous: boolean; interimResults: boolean; onresult: ((e: { resultIndex: number; results: { length: number; [i: number]: { isFinal: boolean; 0: { transcript: string } } } }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null; start(): void; stop(): void; abort(): void };
  const SR = ((window as unknown as { SpeechRecognition?: new () => SRish }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => SRish }).webkitSpeechRecognition);
  if (!SR) { wordsBtn.hidden = true; }

  let phase: Phase = "off";
  let session: { autoMirror: boolean } | null = null;
  let t0 = 0, raf = 0, mic: MediaStream | null = null, ac: AudioContext | null = null, an: AnalyserNode | null = null, buf = new Float32Array(2048);
  const allStreams: MediaStream[] = [];
  let moments: Moment[] = [], nMom = 0, lastReact = 0, lastFrames = -1, lastUi = 0, lastBase = 0;
  // face state
  const H = { brow: new Hist(3600), lip: new Hist(3600), asym: new Hist(3600), roll: new Hist(3600), yaw: new Hist(3600), gx: new Hist(3600), gy: new Hist(3600) };
  const S: Record<string, number> = { brow: NaN, lip: NaN, asym: NaN, smile: NaN, roll: NaN, yaw: NaN, gx: NaN, gy: NaN, blink: 0 };
  const runs: Record<string, Run> = {}; const run = (k: string): Run => (runs[k] ??= new Run());
  let faceSeenFor = 0, lastFaceT = -1, faceOn = false, lm: Pt[] | null = null, blinkClosed = false, blinks: number[] = [], faceFrames = 0, faceHits = 0;
  // voice state
  let db = -100, hz = NaN, qthr = -45, quietStart = -1, lastSpeech = -100, voicedSecs = 0, lastPause = 0, quietNow = 0;
  const levelH = new Hist(1800), speechH = new Hist(1800), pitchH = new Hist(3000);
  let quiets: [number, number][] = []; const env: [number, number][] = []; let lastEnv = 0; const recentLevels: [number, number][] = [];
  // words state
  let wordsOn = false, ownRec: SRish | null = null, ownRunning = false, wordsUnavailable = false, uttStart = -1;
  let wordCount = 0, fillerCount = 0, repeatCount = 0, rates: number[] = [], lastRate = NaN, earSpeaking = false;

  const tnow = (): number => (performance.now() - t0) / 1000;
  const baseReady = (): boolean => faceSeenFor >= 3 && tnow() >= 4;

  function setBtn(): void {
    btn.setAttribute("aria-pressed", String(phase === "on" || phase === "starting"));
    btn.classList.toggle("live", phase === "on"); btn.classList.toggle("busy", phase === "starting");
    document.body.classList.toggle("scope-on", phase !== "off");
    const wasHidden = panel.hidden;
    panel.hidden = phase === "off"; panel.dataset.phase = phase;
    if (wasHidden && !panel.hidden) { panel.classList.remove("in"); void panel.offsetWidth; panel.classList.add("in"); }
    liveEl.hidden = phase === "summary"; sumEl.hidden = phase !== "summary";
    stopBtn.textContent = phase === "summary" ? "Close" : "Stop";
    stopBtn.setAttribute("aria-label", phase === "summary" ? "Close Interview Scope" : "Stop and see the summary");
    syncWordsUi(); setSheetH();
  }
  function setStatus(s: string): void { if (statusEl.textContent !== s) statusEl.textContent = s; }
  function setSheetH(): void {
    const h = phase === "off" ? 0 : panel.getBoundingClientRect().height;
    document.documentElement.style.setProperty("--scope-h", Math.round(h) + "px");
  }
  new ResizeObserver(() => setSheetH()).observe(panel);

  // ---------------- 1.22.2: while Scope is on, Broski copies the face and the mouth is on ----------------
  let mir: { mimic: boolean; mouth: boolean; userCam: boolean; userMouth: boolean } | null = null;
  // A later manual choice wins even if permission or the detector is pending.
  function cancelAutoMirror(): void {
    if (session) session.autoMirror = false;
  }
  $("cambtn").addEventListener("click", () => { cancelAutoMirror(); if (mir) mir.userCam = true; }, true);
  document.getElementById("mouthtoggle")?.addEventListener("click", () => { if (mir) mir.userMouth = true; }, true);
  function beginMirror(): void {
    mir = { mimic: live.mimicState() !== "off", mouth: scene.mouthOn, userCam: false, userMouth: false };
    if (!mir.mimic) live.setMimic(true);   // shares the camera Scope already holds: no second stream
    if (!scene.mouthOn) scene.setMouth(true);
  }
  function endMirror(): void {
    if (!mir) return; const m = mir; mir = null;
    if (!m.mimic && !m.userCam) live.setMimic(false);
    if (!m.mouth && !m.userMouth) scene.setMouth(false);
  }
  // ---------------- start / stop ----------------
  async function start(): Promise<void> {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) { close(); toast("Scope needs camera access on a secure page."); return; }
    const request = session = { autoMirror: true };
    reset(); phase = "starting"; setBtn(); setStatus("Starting camera and mic");
    try { await live.hub.acquire("scope"); }
    catch {
      if (session === request) { close(); toast("Camera permission is needed for Interview Scope."); }
      return;
    }
    // A second start shares the camera but owns its own microphone request.
    if (session !== request) { if (!session) live.hub.release("scope"); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } });
      if (session !== request) { for (const track of stream.getTracks()) track.stop(); return; }
      mic = stream;
      allStreams.push(mic);
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ac = new AC(); an = ac.createAnalyser(); an.fftSize = 2048; buf = new Float32Array(an.fftSize);
      ac.createMediaStreamSource(mic).connect(an);
      const context = ac;
      // A quick stop can close the context while the browser resumes it.
      void context.resume().catch(() => {
        if (ac !== context) return;
        an = null;
        if (phase === "on") setStatus("No microphone. Face signals only.");
      });
    } catch {
      if (session !== request) return;
      releaseMic();
    }
    try { await live.hub.loadLandmarker(); }
    catch {
      if (session === request) { close(); toast("Couldn't load face tracking. Check your connection."); }
      return;
    }
    if (session !== request) return;
    if (live.hub.stream) allStreams.push(live.hub.stream);
    t0 = performance.now(); phase = "on"; setBtn();
    if (request.autoMirror) beginMirror();
    setStatus(an ? "Building your baseline" : "No microphone. Face signals only.");
    live.hub.subscribe("scope", onFace);
    if (wordsOn) startOwnRec();
    raf = requestAnimationFrame(frame);
  }
  function releaseMic(): void {
    if (mic) { for (const t of mic.getTracks()) t.stop(); mic = null; }
    if (ac) { void ac.close().catch(() => {}); ac = null; an = null; }
  }
  function cleanup(): void {
    session = null;
    cancelAnimationFrame(raf); raf = 0; endMirror();
    live.hub.release("scope");
    releaseMic();
    stopOwnRec();
  }
  function stop(): void {
    const was = phase; cleanup();
    if (was === "on") { phase = "summary"; renderSummary(); panel.classList.add("open"); }
    else phase = "off";
    setBtn();
  }
  function close(): void { cleanup(); phase = "off"; panel.classList.remove("open"); setBtn(); }
  function reset(): void {
    moments = []; nMom = 0; list.textContent = ""; cueT.textContent = "None yet"; cueD.textContent = "";
    for (const h of Object.values(H)) { (h as Hist).values().length = 0; (h as Hist).med = NaN; }
    for (const k in runs) delete runs[k];
    faceSeenFor = 0; lastFaceT = -1; faceOn = false; lm = null; blinks = []; blinkClosed = false; faceFrames = 0; faceHits = 0;
    db = -100; hz = NaN; qthr = -45; quietStart = -1; lastSpeech = -100; voicedSecs = 0; lastPause = 0; quietNow = 0;
    levelH.values().length = 0; speechH.values().length = 0; pitchH.values().length = 0; pitchH.med = NaN; speechH.med = NaN;
    quiets = []; env.length = 0; recentLevels.length = 0; lastEnv = 0; uttStart = -1;
    wordCount = 0; fillerCount = 0; repeatCount = 0; rates = []; lastRate = NaN; lastFrames = -1;
  }

  // ---------------- moments ----------------
  function flag(kind: string, t: number, detail: string, value: number | null, r?: Run): Moment | null {
    const [title, channel] = TITLES[kind];
    for (let i = moments.length - 1; i >= 0; i--) { const m = moments[i]; if (m.kind === kind && t - m.end < 1.5) { m.end = Math.max(m.end, t); if (r) r.flagged = m; return null; } if (t - m.end > 10) break; }
    const m: Moment = { n: ++nMom, t: +t.toFixed(2), end: +t.toFixed(2), kind, channel, title, detail, value };
    moments.push(m); if (r) r.flagged = m;
    cueT.textContent = String(m.n).padStart(2, "0") + "  " + title; cueD.textContent = detail;
    const li = document.createElement("li");
    li.innerHTML = "<span class=n></span><span class=w></span><span class=d></span>";
    (li.children[0] as HTMLElement).textContent = String(m.n).padStart(2, "0") + " " + fmtT(t);
    (li.children[1] as HTMLElement).textContent = title; (li.children[2] as HTMLElement).textContent = detail;
    list.prepend(li); while (list.children.length > 6) list.lastChild?.remove();
    react();
    return m;
  }
  function react(): void {
    const now = performance.now();
    if (!reactBox.checked || now - lastReact < 6000 || earSpeaking || scene.assist || document.body.classList.contains("emote-on")) return;
    lastReact = now; scene.perform("tilt");
  }

  // ---------------- face ----------------
  function onFace(res: FLResult | null, _now: number): void {
    if (phase !== "on") return;
    const t = tnow(); faceFrames++;
    const cats = res?.faceBlendshapes?.[0]?.categories, m = res?.facialTransformationMatrixes?.[0]?.data, L = res?.faceLandmarks?.[0];
    if (!cats || !m || !L) { faceOn = false; lm = null; if (lastFaceT >= 0 && t - lastFaceT > 0.8) setStatus("Looking for your face"); return; }
    faceHits++;
    if (lastFaceT >= 0 && t - lastFaceT < 0.5) faceSeenFor += t - lastFaceT;
    lastFaceT = t; faceOn = true; lm = L;
    const g = (n: string): number => bs(cats, n);
    const w = video.videoWidth || 640, h = video.videoHeight || 480;
    const raw = {
      brow: (g("browInnerUp") + (g("browOuterUpLeft") + g("browOuterUpRight")) / 2) / 2,
      lip: Math.max((g("mouthPressLeft") + g("mouthPressRight")) / 2, (g("mouthRollLower") + g("mouthRollUpper")) / 2),
      smile: (g("mouthSmileLeft") + g("mouthSmileRight")) / 2, asym: Math.abs(g("mouthSmileLeft") - g("mouthSmileRight")),
      gx: (g("eyeLookOutLeft") + g("eyeLookInRight") - g("eyeLookInLeft") - g("eyeLookOutRight")) / 2,
      gy: (g("eyeLookUpLeft") + g("eyeLookUpRight") - g("eyeLookDownLeft") - g("eyeLookDownRight")) / 2,
      yaw: Math.asin(Math.max(-1, Math.min(1, -m[2]))) * 57.2958,
      roll: Math.atan2((L[263].y - L[33].y) * h, (L[263].x - L[33].x) * w) * 57.2958,
    };
    const a = 0.4;
    for (const k of Object.keys(raw) as (keyof typeof raw)[]) S[k] = Number.isNaN(S[k]) ? raw[k] : S[k] + (raw[k] - S[k]) * a;
    for (const k of ["brow", "lip", "asym", "roll", "yaw", "gx", "gy"] as const) H[k].push(S[k]);
    // blinks
    const bl = (g("eyeBlinkLeft") + g("eyeBlinkRight")) / 2; S.blink = bl;
    if (!blinkClosed && bl > 0.5) { blinkClosed = true; blinks.push(t); const k = blinks.filter((u) => u > t - 2).length; if (k >= 4 && baseReady()) flag("blink_burst", t, k + " blinks in 2 s.", k); }
    else if (blinkClosed && bl < 0.35) blinkClosed = false;
    if (!baseReady()) { setStatus("Building your baseline " + Math.max(1, Math.ceil(Math.max(3 - faceSeenFor, 4 - t))) + " s"); return; }
    if (Number.isNaN(H.brow.med)) for (const h2 of Object.values(H)) h2.update();
    setStatus(earSpeaking ? "Live. Voice paused while Avatar speaks" : "Live");
    const B = H;
    const fire = (k: string, on: boolean, v: number, dur: number, detail: () => string): void => { const r = run(k); if (r.step(on, t, v, dur) === "fire") flag(k, t, detail(), +r.peak.toFixed(2), r); };
    fire("brow_raise", S.brow > Math.max(B.brow.med + 4 * B.brow.mad, B.brow.med + 0.12), S.brow - B.brow.med, 0.13, () => "Brows lift above your usual position.");
    fire("lip_press", S.lip > Math.max(B.lip.med + 4 * B.lip.mad, 0.35), S.lip, 0.2, () => "The lips press together or roll in.");
    fire("smile_asym", S.smile > 0.2 && S.asym > Math.max(B.asym.med + 4 * B.asym.mad, 0.25), S.asym, 0.2, () => "One mouth corner lifts more than the other.");
    const tilt = S.roll - B.roll.med, turn = S.yaw - B.yaw.med;
    fire("head_tilt", Math.abs(tilt) > 8, tilt, 0.27, () => "The eye line tilts " + sgn(run("head_tilt").peak) + "\u00b0 from your usual angle.");
    fire("head_turn", Math.abs(turn) > 20, turn, 0.4, () => "The head turns " + sgn(run("head_turn").peak) + "\u00b0 from your usual direction.");
    fire("gaze_shift", S.gy - B.gy.med < -0.4 || Math.abs(S.gx - B.gx.med) > 0.45, S.gy - B.gy.med, 0.5, () => (S.gy - B.gy.med < -0.4 ? "The eyes move down." : "The eyes move to the side."));
  }

  // ---------------- voice ----------------
  function yin(x: Float32Array, sr: number): number {
    // decimate by 2, then YIN with cumulative mean normalised difference
    const n = x.length >> 1, y = new Float32Array(n);
    for (let i = 0; i < n; i++) y[i] = (x[2 * i] + x[2 * i + 1]) * 0.5;
    const fs = sr / 2, W = n >> 1, tMin = Math.floor(fs / 450), tMax = Math.min(W - 1, Math.ceil(fs / 65));
    let run2 = 0, best = -1;
    const d = new Float32Array(tMax + 1);
    for (let tau = 1; tau <= tMax; tau++) {
      let s = 0; for (let i = 0; i < W; i++) { const v = y[i] - y[i + tau]; s += v * v; }
      run2 += s; d[tau] = run2 > 0 ? (s * tau) / run2 : 1;
      if (tau >= tMin && best < 0 && d[tau] < 0.15) { while (tau + 1 <= tMax) { let s2 = 0; for (let i = 0; i < W; i++) { const v = y[i] - y[i + tau + 1]; s2 += v * v; } const r2 = run2 + s2; const dn = r2 > 0 ? (s2 * (tau + 1)) / r2 : 1; if (dn < d[tau]) { tau++; run2 = r2; d[tau] = dn; } else break; } best = tau; break; }
    }
    if (best < 0) return NaN;
    const a2 = d[best - 1] ?? d[best], b2 = d[best], c2 = d[best + 1] ?? d[best];
    const den = a2 + c2 - 2 * b2; const shift = den ? (a2 - c2) / (2 * den) : 0;
    const f = fs / (best + shift); return f >= 65 && f <= 450 ? f : NaN;
  }
  function voice(t: number, dt: number): void {
    if (!an || !ac) return;
    an.getFloatTimeDomainData(buf);
    let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
    db = 20 * Math.log10(Math.max(Math.sqrt(s / buf.length) * Math.SQRT2, 1e-6));
    if (earSpeaking) { hz = NaN; quietStart = -1; return; }   // Broski's own voice is not you
    levelH.push(db); recentLevels.push([t, db]); while (recentLevels.length && recentLevels[0][0] < t - 2) recentLevels.shift();
    if (t - lastEnv >= 0.05) { env.push([t, db]); lastEnv = t; while (env.length && env[0][0] < t - 32) env.shift(); }
    const quiet = db < qthr;
    if (quiet) {
      if (quietStart < 0) quietStart = t;
      quietNow = t - quietStart;
      if (quietNow >= 0.25) { const q = quiets[quiets.length - 1]; if (q && q[1] >= quietStart - 0.05) q[1] = t; else quiets.push([quietStart, t]); }
      hz = NaN;
    } else {
      if (quietStart >= 0) {
        const gap = t - quietStart;
        if (gap > 0.7 && gap < 8 && lastSpeech > quietStart - 4 && lastSpeech >= 0 && baseReadyVoice()) { lastPause = gap; flag("pause", quietStart, gap.toFixed(1) + " s of quiet before you speak again.", +gap.toFixed(2)); }
        quietStart = -1;
      }
      quietNow = 0; lastSpeech = t; speechH.push(db);
      hz = db > -50 ? yin(buf, ac.sampleRate) : NaN;
      if (!Number.isNaN(hz)) { pitchH.push(hz); voicedSecs += dt; }
    }
    while (quiets.length && quiets[0][1] < t - 32) quiets.shift();
    if (baseReadyVoice() && !Number.isNaN(pitchH.med)) {
      const r = run("pitch_rise");
      if (r.step(!Number.isNaN(hz) && hz > pitchH.med * 1.3, t, hz || 0, 0.2) === "fire") flag("pitch_rise", t, "Pitch peaks near " + Math.round(r.peak) + " Hz, " + sgn((r.peak / pitchH.med - 1) * 100) + "% above your median.", Math.round(r.peak), r);
      const sp = recentLevels.filter(([, v]) => v >= qthr).map(([, v]) => v);
      const rq = run("quieter");
      const qon = sp.length > 30 && median(sp) < speechH.med - 6;
      if (rq.step(qon, t, median(sp) || 0, 1) === "fire") flag("quieter", t, "Level drops to " + Math.round(rq.peak) + " dBFS, " + Math.round(speechH.med - rq.peak) + " dB under your usual.", Math.round(rq.peak), rq);
    }
  }
  const baseReadyVoice = (): boolean => tnow() >= 4 && voicedSecs >= 1.2;

  // ---------------- words ----------------
  function norm(w: string): string { return w.toLowerCase().replace(/[^a-z0-9'-]/g, ""); }
  function onWords(text: string, final: boolean, secs?: number): void {
    if (phase !== "on") return;
    const t = tnow();
    if (!final) { if (uttStart < 0) uttStart = t; return; }
    const ws = text.split(/\s+/).map(norm).filter(Boolean);
    const dur = secs ?? (uttStart >= 0 ? t - uttStart : ws.length / 2.5);
    uttStart = -1; if (!ws.length) return;
    wordCount += ws.length;
    for (let i = 0; i < ws.length; i++) {
      const w = ws[i].replace(/-$/, "");
      if (FILLERS.has(w)) { fillerCount++; flag("filler", t, "Says \u201c" + w + "\u201d.", null); }
      else if (i + 1 < ws.length && FILLER_PAIRS.some(([p, q]) => p === w && q === ws[i + 1])) { fillerCount++; flag("filler", t, "Says \u201c" + w + " " + ws[i + 1] + "\u201d.", null); }
      if (ws[i].endsWith("-")) flag("restart", t, "Starts \u201c" + ws[i] + "\u201d then starts again.", null);
    }
    for (let i = 0; i < ws.length;) {
      let hit = false;
      for (const L of [3, 2, 1]) {
        if (i + 2 * L > ws.length) continue;
        let k = 1; const ph = ws.slice(i, i + L).join(" ");
        while (ws.slice(i + k * L, i + (k + 1) * L).join(" ") === ph) k++;
        if (k >= 2 && !(L === 1 && ["very", "no", "yeah", "bye", "ha"].includes(ws[i]))) { repeatCount++; flag("repeat", t, "\u201c" + ph + "\u201d said " + k + " times in a row.", k); i += k * L; hit = true; break; }
      }
      if (!hit) i++;
    }
    if (dur >= 1 && ws.length >= 3) {
      const r = ws.length / dur; lastRate = r;
      if (rates.length >= 3 && dur >= 2 && ws.length >= 5) { const b = median(rates); if (r > b * 1.35) flag("fast", t, r.toFixed(1) + " words/s against your usual " + b.toFixed(1) + ".", +r.toFixed(1)); else if (r < b * 0.6) flag("slow", t, r.toFixed(1) + " words/s against your usual " + b.toFixed(1) + ".", +r.toFixed(1)); }
      rates.push(r);
    }
  }
  const wordsActive = (): boolean => !!SR && !wordsUnavailable && (wordsOn || live.earOn());
  function syncWordsUi(): void {
    wordsBtn.setAttribute("aria-pressed", String(wordsOn && !wordsUnavailable));
    wordsBtn.disabled = wordsUnavailable;
    panel.classList.toggle("words", wordsActive());
    wordsNote.textContent = wordsUnavailable ? "Speech-to-text isn't available here." : live.earOn() ? "Words come from the ear's listening." : wordsOn ? "Words use your browser's speech service, which may send audio to it." : "Off. Turn on to count words, fillers and repeats.";
  }
  function startOwnRec(): void {
    if (!SR || !wordsOn || wordsUnavailable || live.earOn() || phase !== "on" || ownRunning) return;
    if (!ownRec) {
      const r = new SR(); r.lang = navigator.language || "en-US"; r.continuous = true; r.interimResults = true;
      r.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) { const x = e.results[i]; onWords(x[0].transcript, x.isFinal); } };
      r.onerror = (e) => { if (e.error !== "no-speech" && e.error !== "aborted") { wordsUnavailable = true; stopOwnRec(); syncWordsUi(); } };
      r.onend = () => { ownRunning = false; if (phase === "on" && wordsOn && !live.earOn() && !wordsUnavailable) window.setTimeout(startOwnRec, 300); };
      ownRec = r;
    }
    try { ownRec.start(); ownRunning = true; } catch { /* already running */ }
  }
  function stopOwnRec(): void { if (ownRec && ownRunning) { try { ownRec.abort(); } catch { /* ignore */ } } ownRunning = false; }
  window.addEventListener("broski:heard", (e) => { const d = (e as CustomEvent<{ text: string; final: boolean }>).detail; if (live.earOn()) onWords(d.text, d.final); });
  window.addEventListener("broski:ear", (e) => {
    const d = (e as CustomEvent<{ on: boolean; speaking: boolean }>).detail; earSpeaking = d.on && d.speaking;
    if (d.on) stopOwnRec(); else startOwnRec();
    if (phase !== "off") syncWordsUi();
  });
  wordsBtn.addEventListener("click", () => { wordsOn = !wordsOn; if (wordsOn) startOwnRec(); else stopOwnRec(); syncWordsUi(); });

  // ---------------- drawing ----------------
  const TEAL = "#0e2a2c", TEAL2 = "#1d4a4c", MUT = "#8fb9b4", LIME = "#c8f06a", LIME2 = "rgba(200,240,106,.28)", WHITE = "#eef6f3";
  function coverMap(cw: number, ch: number): { s: number; ox: number; oy: number; vw: number; vh: number } {
    const vw = video.videoWidth || 640, vh = video.videoHeight || 480; const s = Math.max(cw / vw, ch / vh);
    return { s, ox: (cw - vw * s) / 2, oy: (ch - vh * s) / 2, vw, vh };
  }
  function drawView(): void {
    const W = view.width, Hh = view.height; const M = coverMap(W, Hh);
    vctx.save(); vctx.fillStyle = TEAL; vctx.fillRect(0, 0, W, Hh);
    vctx.translate(W, 0); vctx.scale(-1, 1);
    if (video.readyState >= 2) vctx.drawImage(video, M.ox, M.oy, M.vw * M.s, M.vh * M.s);
    vctx.restore();
    if (!lm) return;
    const P = (p: Pt): [number, number] => [W - (M.ox + p.x * M.vw * M.s), M.oy + p.y * M.vh * M.s];
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < lm.length; i += 4) { const [x, y] = P(lm[i]); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const pad = 10, c = Math.min(28, (x1 - x0) * 0.22);
    x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    vctx.strokeStyle = LIME; vctx.lineWidth = 4; vctx.lineCap = "round"; vctx.beginPath();
    vctx.moveTo(x0, y0 + c); vctx.lineTo(x0, y0); vctx.lineTo(x0 + c, y0); vctx.moveTo(x1 - c, y0); vctx.lineTo(x1, y0); vctx.lineTo(x1, y0 + c);
    vctx.moveTo(x1, y1 - c); vctx.lineTo(x1, y1); vctx.lineTo(x1 - c, y1); vctx.moveTo(x0 + c, y1); vctx.lineTo(x0, y1); vctx.lineTo(x0, y1 - c); vctx.stroke();
    const [ax, ay] = P(lm[33]), [bx, by] = P(lm[263]);
    vctx.strokeStyle = "#7fe0d4"; vctx.lineWidth = 3; vctx.beginPath(); vctx.moveTo(ax, ay); vctx.lineTo(bx, by); vctx.stroke();
    const tilt = Number.isNaN(H.roll.med) ? S.roll : S.roll - H.roll.med;
    tag(Math.max(ax, bx) + 12, (ay + by) / 2 - 12, sgn(-tilt) + "\u00b0", LIME);
    const [mx, my] = P(lm[14]); const lx = Math.min(W - 120, x1 + 18), ly = my + 24;
    vctx.strokeStyle = "rgba(238,246,243,.8)"; vctx.lineWidth = 2; vctx.beginPath(); vctx.moveTo(mx, my); vctx.lineTo(lx, ly); vctx.stroke();
    tag(lx, ly - 14, "MOUTH " + (Number.isNaN(S.lip) ? "0.00" : S.lip.toFixed(2)), WHITE);
  }
  function tag(x: number, y: number, s: string, col: string): void {
    vctx.font = "700 22px system-ui, -apple-system, Segoe UI, sans-serif"; const w = vctx.measureText(s).width + 14;
    x = Math.min(x, view.width - w - 4);
    vctx.fillStyle = "rgba(14,42,44,.86)"; vctx.fillRect(x, y, w, 30); vctx.fillStyle = col; vctx.fillText(s, x + 7, y + 22);
  }
  function drawCrop(ctx: CanvasRenderingContext2D, c: HTMLCanvasElement, idx: number[], label: string): void {
    ctx.fillStyle = TEAL2; ctx.fillRect(0, 0, c.width, c.height);
    if (lm && video.readyState >= 2) {
      const vw = video.videoWidth || 640, vh = video.videoHeight || 480;
      let x0 = 1, x1 = 0, y0 = 1, y1 = 0; for (const i of idx) { const p = lm[i]; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
      const cx = (x0 + x1) / 2 * vw, cy = (y0 + y1) / 2 * vh; let w = (x1 - x0) * vw * 1.3; let h = w * c.height / c.width; if (h < (y1 - y0) * vh * 1.6) { h = (y1 - y0) * vh * 1.6; w = h * c.width / c.height; }
      ctx.save(); ctx.translate(c.width, 0); ctx.scale(-1, 1);
      ctx.drawImage(video, cx - w / 2, cy - h / 2, w, h, 0, 0, c.width, c.height); ctx.restore();
    }
    ctx.font = "700 20px system-ui, -apple-system, sans-serif"; ctx.fillStyle = "rgba(14,42,44,.8)"; ctx.fillRect(0, 0, ctx.measureText(label).width + 14, 28); ctx.fillStyle = LIME; ctx.fillText(label, 7, 21);
  }
  function drawPitch(): void {
    const c = pitchC, W = c.width, Hh = c.height; pctx.fillStyle = TEAL; pctx.fillRect(0, 0, W, Hh);
    const lo = 70, hi = 350, X = (f: number): number => 12 + (W - 24) * Math.max(0, Math.min(1, (f - lo) / (hi - lo)));
    pctx.fillStyle = TEAL2; pctx.fillRect(12, 46, W - 24, 10);
    const base = pitchH.med;
    if (!Number.isNaN(base)) { pctx.fillStyle = LIME2; pctx.fillRect(X(base), 46, X(base * 1.3) - X(base), 10); pctx.fillStyle = WHITE; pctx.fillRect(X(base) - 1.5, 40, 3, 22); }
    if (!Number.isNaN(hz)) { pctx.fillStyle = LIME; pctx.beginPath(); pctx.arc(X(hz), 51, 8, 0, 7); pctx.fill(); }
    pctx.font = "700 24px system-ui, -apple-system, sans-serif"; pctx.fillStyle = WHITE;
    pctx.fillText(Number.isNaN(hz) ? "Pitch  \u2013" : "Pitch  " + Math.round(hz) + " Hz", 12, 28);
    pctx.font = "400 22px system-ui, -apple-system, sans-serif"; pctx.fillStyle = MUT;
    const rt = Number.isNaN(base) || !baseReadyVoice() ? "Baseline building" : Number.isNaN(hz) ? "Baseline " + Math.round(base) + " Hz" : sgn((hz / base - 1) * 100) + "% vs " + Math.round(base) + " Hz";
    pctx.fillText(rt, W - 12 - pctx.measureText(rt).width, 28);
  }
  function drawTimeline(t: number): void {
    const c = tlC, W = c.width, Hh = c.height, span = 30, x = (u: number): number => W - (t - u) / span * W;
    tctx.fillStyle = TEAL; tctx.fillRect(0, 0, W, Hh);
    tctx.fillStyle = "rgba(143,185,180,.16)"; for (const [a, b] of quiets) tctx.fillRect(x(a), 0, Math.max(1, x(b) - x(a)), Hh - 22);
    tctx.fillStyle = MUT; const mid = (Hh - 22) / 2;
    for (const [u, v] of env) { const a = Math.max(0, (v + 60) / 60) * mid; tctx.fillRect(x(u), mid - a, 3, a * 2 + 1); }
    tctx.font = "700 18px system-ui, -apple-system, sans-serif";
    for (const m of moments) { if (m.t < t - span) continue; const mx = x(m.t); tctx.fillStyle = LIME; tctx.fillRect(mx - 1, 0, 2, Hh - 22); const s = String(m.n).padStart(2, "0"); tctx.fillText(s, Math.max(0, Math.min(W - 24, mx - 10)), Hh - 4); }
    tctx.fillStyle = WHITE; tctx.fillRect(W - 2, 0, 2, Hh - 22);
  }
  function setR(id: string, s: string, hot = false): void { const e = R(id); if (e.textContent !== s) e.textContent = s; e.classList.toggle("hot", hot); }
  function readouts(t: number): void {
    const ready = baseReady(), B = H;
    const d = (k: keyof typeof H): number => (ready && !Number.isNaN(B[k].med) ? S[k] - B[k].med : NaN);
    const on = (k: string): boolean => run(k).start >= 0 && !!run(k).flagged;
    const f = (v: number, digits = 2): string => (Number.isNaN(v) ? "\u2013" : sgn(v, digits));
    if (!faceOn) { for (const k of ["brow", "blink", "gaze", "tilt", "turn", "lip"]) setR(k, "not visible"); }
    else {
      setR("brow", f(d("brow")) + " vs you", on("brow_raise"));
      const bpm = blinks.filter((u) => u > t - 60).length / Math.min(1, Math.max(t, 1) / 60);
      setR("blink", blinks.length + " \u00b7 " + Math.round(bpm) + "/min", on("blink_burst") || blinks.filter((u) => u > t - 2).length >= 4);
      const gy = d("gy"), gx = d("gx");
      setR("gaze", Number.isNaN(gy) ? "\u2013" : gy < -0.25 ? "down" : Math.abs(gx) > 0.3 ? "side" : "centre", on("gaze_shift"));
      setR("tilt", Number.isNaN(d("roll")) ? sgn(-S.roll) + "\u00b0" : sgn(-d("roll")) + "\u00b0", on("head_tilt"));
      setR("turn", Number.isNaN(d("yaw")) ? sgn(S.yaw) + "\u00b0" : sgn(d("yaw")) + "\u00b0", on("head_turn"));
      setR("lip", Number.isNaN(S.lip) ? "\u2013" : S.lip.toFixed(2), on("lip_press"));
    }
    setR("level", an ? (db < -99 ? "\u2013" : Math.round(db) + " dBFS") : "no mic", on("quieter"));
    setR("pause", an ? (quietNow > 0.25 ? "quiet " + quietNow.toFixed(1) + " s" : lastPause ? "last " + lastPause.toFixed(1) + " s" : "\u2013") : "no mic", quietNow > 0.7);
    setR("rate", Number.isNaN(lastRate) ? "\u2013" : lastRate.toFixed(1) + " words/s");
    setR("fill", String(fillerCount)); setR("rep", String(repeatCount));
  }
  let lastT = 0;
  function frame(): void {
    raf = 0; if (phase !== "on") return;
    raf = requestAnimationFrame(frame);
    const t = tnow(), dt = Math.min(0.1, Math.max(0, t - lastT)); lastT = t;
    voice(t, dt);
    if (t - lastBase > 1) {
      lastBase = t;
      if (baseReady()) for (const h of Object.values(H)) h.update();
      pitchH.update(); speechH.update();
      const p90 = pct(levelH.values(), 0.9); if (levelH.n > 60) qthr = Math.max(-55, Math.min(-30, p90 - 28));
      if (!an) setStatus(faceOn ? "Live. No microphone, face signals only" : "Looking for your face");
    }
    const fr = live.hub.frames;
    if (fr !== lastFrames) { lastFrames = fr; drawView(); drawCrop(ectx, eyesC, [33, 133, 159, 145, 263, 362, 386, 374, 70, 300], "EYES"); drawCrop(mctx, mouthC, [61, 291, 13, 14, 0, 17], "MOUTH"); }
    drawPitch(); drawTimeline(t);
    if (performance.now() - lastUi > 150) { lastUi = performance.now(); readouts(t); }
  }

  // ---------------- summary ----------------
  function topMoments(): { t: number; kinds: string[]; channels: number; ms: Moment[] }[] {
    const c = moments.map((m) => { const near = moments.filter((o) => Math.abs(o.t - m.t) <= 1.2); return { t: m.t, kinds: [...new Set(near.map((o) => o.title))], channels: new Set(near.map((o) => o.channel)).size, ms: near }; });
    c.sort((a, b) => b.channels - a.channels || b.kinds.length - a.kinds.length || a.t - b.t);
    const out: typeof c = []; for (const x of c) { if (out.every((o) => Math.abs(o.t - x.t) >= 4)) out.push(x); if (out.length === 4) break; }
    return out.sort((a, b) => a.t - b.t);
  }
  let lastReport: Record<string, unknown> | null = null;
  function renderSummary(): void {
    const dur = tnow(), top = topMoments();
    const counts: Record<string, number> = {}; for (const m of moments) counts[m.title] = (counts[m.title] ?? 0) + 1;
    lastReport = {
      app: "Avatar Interview Scope", version: "1.18.0", createdAt: new Date().toISOString(), durationSec: +dur.toFixed(1),
      verdict: "Inconclusive", note: DISCLAIMER, processedOn: "this device; no video or audio was uploaded",
      baseline: { pitchHz: Number.isNaN(pitchH.med) ? null : Math.round(pitchH.med), speechLevelDbfs: Number.isNaN(speechH.med) ? null : Math.round(speechH.med), quietThresholdDbfs: Math.round(qthr), blinks: blinks.length, blinksPerMin: +(blinks.length / Math.max(dur, 1) * 60).toFixed(1), faceVisible: faceFrames ? +(faceHits / faceFrames).toFixed(2) : 0, words: wordCount, wordsPerSec: rates.length ? +median(rates).toFixed(2) : null },
      counts, topMoments: top.map((x) => ({ t: x.t, signals: x.kinds })), moments,
    };
    const el = (tag: string, cls: string, text?: string): HTMLElement => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
    sumEl.textContent = "";
    sumEl.append(el("h3", "", "Session summary"), el("p", "sc-meta", fmtT(dur) + " scoped \u00b7 " + moments.length + " moments \u00b7 " + blinks.length + " blinks" + (Number.isNaN(pitchH.med) ? "" : " \u00b7 baseline pitch " + Math.round(pitchH.med) + " Hz")));
    const ol = el("ol", "sc-top");
    if (!top.length) ol.append(el("li", "", "No moments stood out from your own baseline."));
    for (const x of top) { const li = el("li", ""); li.append(el("span", "n", fmtT(x.t)), el("span", "w", x.kinds.join(", ")), el("span", "d", MEANING[x.ms[0].kind] ?? "")); ol.append(li); }
    sumEl.append(el("h4", "", "Top moments"), ol);
    const v = el("div", "sc-final"); v.append(el("span", "k", "Verdict"), el("strong", "", "Inconclusive"), el("p", "", DISCLAIMER));
    sumEl.append(v);
    const row = el("div", "sc-btns");
    const dl = el("button", "sc-b primary", "Download report (JSON)") as HTMLButtonElement; dl.id = "sc-download"; dl.type = "button";
    const again = el("button", "sc-b", "Scope again") as HTMLButtonElement; again.id = "sc-again"; again.type = "button";
    dl.addEventListener("click", () => { const blob = new Blob([JSON.stringify(lastReport, null, 2)], { type: "application/json" }); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "interview-scope-" + new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-") + ".json"; document.body.append(a); a.click(); a.remove(); window.setTimeout(() => URL.revokeObjectURL(a.href), 2000); });
    again.addEventListener("click", () => { void start(); });
    const rp = el("button", "sc-b", "Replay on Avatar") as HTMLButtonElement; rp.id = "sc-replay"; rp.type = "button";
    const cmp = el("button", "sc-b", "Compare takes") as HTMLButtonElement; cmp.id = "sc-compare"; cmp.type = "button";
    const openReports = (view: "replay" | "compare"): void => { close(); window.dispatchEvent(new CustomEvent("broski:reports-open", { detail: { view } })); };
    rp.addEventListener("click", () => openReports("replay"));
    cmp.addEventListener("click", () => openReports("compare"));
    row.append(dl, again, rp, cmp); sumEl.append(row);
    window.dispatchEvent(new CustomEvent("broski:report", { detail: lastReport }));
  }

  // ---------------- wiring ----------------
  btn.addEventListener("click", () => { if (phase === "off" || phase === "summary") { claimMode("scope"); void start(); } else stop(); });
  // 1.22.3: Emote takes over the face and the bottom dock, so it switches Scope off (the report stays in Reports).
  registerMode("scope", { label: "Scope", isOn: () => phase === "on" || phase === "starting", off: () => { stop(); close(); }, settle: () => { if (phase === "summary") close(); } });
  stopBtn.addEventListener("click", () => { if (phase === "summary") close(); else stop(); });
  grab.addEventListener("click", () => { const o = !panel.classList.contains("open"); panel.classList.toggle("open", o); grab.setAttribute("aria-expanded", String(o)); grab.setAttribute("aria-label", o ? "Collapse Interview Scope" : "Expand Interview Scope"); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && (phase === "on" || phase === "starting")) stop(); });
  window.addEventListener("pagehide", () => cleanup());
  void reduce;
  setBtn();
  return {
    cancelAutoMirror, phase: () => phase, moments: () => moments.slice(), toggle: () => btn.click(),
    streams: () => allStreams.slice(),
    feedWords: (text, seconds) => onWords(text, true, seconds),
    metrics: () => ({ t: +tnow().toFixed(2), faceOn, faceSeenFor: +faceSeenFor.toFixed(2), baseReady: baseReady(), db: +db.toFixed(1), hz: Number.isNaN(hz) ? null : Math.round(hz), pitchBase: Number.isNaN(pitchH.med) ? null : Math.round(pitchH.med), voicedSecs: +voicedSecs.toFixed(2), qthr, blinks: blinks.length, S: { ...S }, wordsActive: wordsActive(), wordsUnavailable, frames: live.hub.frames, hubUsers: live.hub.userList, earSpeaking }),
  };
}
