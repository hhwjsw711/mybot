// Shared conversation harness for v27: fake SpeechRecognition, audio-activity hooks, mouth sampling.
// Implementation-agnostic: it watches Web Audio sources and media elements, so it works on 1.19.0 and 1.19.1+.
export function initScript() {
  const log = (window.__log = []);
  const now = () => performance.now();
  const L = (k, x) => log.push([k, Math.round(now()), x ?? null]);
  window.__L = L;
  // ---- fake speech recognition ----
  const sr = (window.__sr = { inst: null, running: false, starts: 0, aborts: 0, stops: 0, finalMode: "final" });
  class FakeSR {
    constructor() { sr.inst = this; this.continuous = false; this.interimResults = false; this.lang = "en-US"; this.maxAlternatives = 1; }
    start() { if (sr.running) throw new DOMException("already started", "InvalidStateError"); sr.running = true; sr.starts++; L("sr-start"); setTimeout(() => this.onstart && this.onstart(), 20); setTimeout(() => this.onaudiostart && this.onaudiostart(), 30); }
    abort() { if (!sr.running) return; sr.running = false; sr.aborts++; L("sr-abort"); setTimeout(() => this.onend && this.onend(), 20); }
    stop() { if (!sr.running) return; sr.stops++; L("sr-stop"); const p = sr.pending; sr.pending = null; setTimeout(() => { if (p) this._emit(p, true); sr.running = false; this.onend && this.onend(); }, 60); }
    _emit(text, isFinal) { const r = { 0: { transcript: text, confidence: 0.9 }, length: 1, isFinal }; const e = { resultIndex: 0, results: { 0: r, length: 1 } }; this.onresult && this.onresult(e); }
  }
  window.webkitSpeechRecognition = FakeSR; window.SpeechRecognition = FakeSR;
  // Simulate the user saying text: interim words every 110 ms, then (mode "final") a final result 300 ms after the last word,
  // or (mode "interim", like iOS continuous mode) no final at all until stop() is called.
  window.__say = (text) => new Promise((res) => {
    const inst = sr.inst; if (!inst || !sr.running) { L("say-missed", text); return res(false); }
    inst.onspeechstart && inst.onspeechstart(); const words = text.split(" "); let i = 0;
    const step = () => {
      if (!sr.running) { L("say-cut"); return res(false); }
      i++; const part = words.slice(0, i).join(" "); inst._emit(part, false); sr.pending = part;
      if (i < words.length) return setTimeout(step, 110);
      L("say-end", text);
      if (sr.finalMode === "final") setTimeout(() => { if (sr.running && sr.pending) { sr.pending = null; inst._emit(text, true); L("sr-final"); } res(true); }, 300);
      else res(true);
    };
    setTimeout(step, 80);
  });
  // ---- audio activity ----
  window.__audio = { on: 0, intervals: [] };
  const A = window.__audio;
  const begin = (k) => { A.on++; L("audio-start", k); A.intervals.push([now(), null]); };
  const end = (k) => { if (A.on <= 0) return; A.on--; L("audio-end", k); const last = A.intervals[A.intervals.length - 1]; if (last && last[1] === null) last[1] = now(); };
  const AC = window.AudioContext;
  if (AC) {
    const oStart = AudioBufferSourceNode.prototype.start, oStop = AudioBufferSourceNode.prototype.stop;
    AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer && this.buffer.duration > 0.1) { this.__t = true; begin("webaudio"); this.addEventListener("ended", () => { if (this.__t) { this.__t = false; end("webaudio"); } }); } return oStart.apply(this, a); };
    AudioBufferSourceNode.prototype.stop = function (...a) { if (this.__t) { this.__t = false; end("webaudio-stop"); } return oStop.apply(this, a); };
  }
  const oPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...a) {
    window.__media = this;
    if (!this.__hooked) { this.__hooked = true; this.addEventListener("playing", () => { if (this.duration > 0.1 && !this.__on) { this.__on = true; begin("media"); } }); for (const ev of ["pause", "ended", "emptied"]) this.addEventListener(ev, () => { if (this.__on) { this.__on = false; end("media-" + ev); } }); }
    return oPlay.apply(this, a);
  };
  if (window.speechSynthesis) {
    const oSpeak = window.speechSynthesis.speak.bind(window.speechSynthesis);
    window.speechSynthesis.speak = (u) => { if (u && u.text) { L("synth-speak", u.text); } return oSpeak(u); };
  }
  // ---- per-frame sampler ----
  window.__frames = [];
  const tick = () => {
    const b = window.broski; if (b && b.mouthState) window.__frames.push([Math.round(now()), +b.mouthState().open.toFixed(3), b.assist || null, sr.running ? 1 : 0, A.on > 0 ? 1 : 0, window.__media && !window.__media.paused ? +window.__media.currentTime.toFixed(3) : -1]);
    if (window.__frames.length > 20000) window.__frames.splice(0, 5000);
    requestAnimationFrame(() => setTimeout(tick, 0));
  };
  requestAnimationFrame(() => setTimeout(tick, 0));   // sample after the page has drawn this frame
}

// Summarise one turn: from say-end (user stopped) to the reply audio, mouth and back to listening.
export function analyseTurn(log, frames, t0) {
  const after = (k, from = t0) => { const e = log.find((x) => x[0] === k && x[1] >= from); return e ? e[1] : null; };
  const sayEnd = after("say-end");
  const audio = after("audio-start", sayEnd ?? t0);
  const audioEnd = audio ? after("audio-end", audio) : null;
  const synth = after("synth-speak", sayEnd ?? t0);
  const fr = frames.filter((f) => f[0] >= (sayEnd ?? t0));
  const firstSpeaking = fr.find((f) => f[2] === "speaking");
  const firstOpen = fr.find((f) => f[1] > 0.15);
  const restart = audioEnd ? log.find((x) => x[0] === "sr-start" && x[1] >= audioEnd) : null;
  // mouth moving while no audio plays, between the speaking state and the audio start
  // lip flap (speaking state or a wide-open mouth) before any sound; small openings from feelings and gestures don't count
  const preFlap = audio ? fr.filter((f) => f[0] < audio && (f[2] === "speaking" || f[1] > 0.45)).length : null;
  const echoFrames = fr.filter((f) => f[3] === 1 && f[4] === 1).length;   // recogniser running while Broski's audio plays
  const srDuringThinking = audio ? log.filter((x) => x[0] === "sr-start" && x[1] > (sayEnd ?? t0) && x[1] < audio).length : null;
  return {
    endToAudioMs: sayEnd && audio ? audio - sayEnd : null,
    endToSpeakingStateMs: sayEnd && firstSpeaking ? firstSpeaking[0] - sayEnd : null,
    speakingStateToAudioMs: firstSpeaking && audio ? audio - firstSpeaking[0] : null,
    mouthOpenToAudioMs: firstOpen && audio ? firstOpen[0] - audio : null,
    preAudioFlapFrames: preFlap, echoFrames, srStartsDuringThinking: srDuringThinking,
    audioMs: audio && audioEnd ? audioEnd - audio : null,
    relistenAfterAudioMs: restart && audioEnd ? restart[1] - audioEnd : null,
    synth: !!synth,
  };
}
