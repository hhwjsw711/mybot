import type { MicVAD } from "@ricky0123/vad-web";

const RATE = 16000, MAX = 30 * RATE, SILENCE_MS = 800, PAD_MS = 288;
type Events = {
  log: (detail: string) => void;
  level: (value: number) => void;
  playback: () => boolean;
  waiting: () => boolean;
  hearing: () => void;
  acknowledge: () => void;
  misfire: () => void;
  segment: (clip: Float32Array) => void;
  lost: () => void;
};

export function wav(samples: Float32Array): ArrayBuffer {
  const count = Math.min(MAX, samples.length);
  const bytes = new ArrayBuffer(44 + count * 2), view = new DataView(bytes);
  function tag(i: number, text: string) {
    for (let k = 0; k < text.length; k++) view.setUint8(i+k, text.charCodeAt(k));
  }
  tag(0, "RIFF"); view.setUint32(4, bytes.byteLength-8, true); tag(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true); view.setUint32(28, RATE*2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  tag(36, "data"); view.setUint32(40, count*2, true);
  for (let i=0; i<count; i++) view.setInt16(44+i*2, Math.round(Math.max(-1,Math.min(1,samples[i]))*32767), true);
  return bytes;
}

// One track and audio context for the session. Never reopen the mic between turns.
export class Conversation {
  private stream?: MediaStream;
  private context?: AudioContext;
  private vad?: MicVAD;
  private closed = false;
  private paused = false;
  private queue = Promise.resolve();
  private guard = 0;
  private lastFrame = 0;
  private samples = 0;
  private strong = 0;
  private confirmed = false;
  private echoRisk = false;
  private readonly events: Events;
  constructor(events: Events) { this.events = events; }

  private reset() {
    this.samples = this.strong = 0;
    this.confirmed = this.echoRisk = false;
  }

  async open() {
    const events = this.events;
    const context = this.context = new AudioContext();
    // Call both APIs in the original click, before awaiting any import.
    void context.resume().catch(() => {});
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    });
    if (this.closed) { stream.getTracks().forEach(t => t.stop()); return; }
    this.stream = stream;
    const track = stream.getAudioTracks()[0];
    if (!track) throw new DOMException("No audio track", "NotFoundError");
    track.enabled = !this.paused;
    track.onended = () => { if (!this.closed && !this.paused) events.lost(); };
    events.log("mic open");
    const { createDetector } = await import("./detector");
    if (this.closed) return;
    const active = () => !this.closed && !this.paused && !document.hidden;
    const vad = await createDetector({
      audioContext: context, getStream: async () => stream,
      pauseStream: async () => {}, resumeStream: async () => stream,
      positiveSpeechThreshold: .63, negativeSpeechThreshold: .4,
      minSpeechMs: 224, preSpeechPadMs: PAD_MS, redemptionMs: SILENCE_MS,
      submitUserSpeechOnPause: true,
      onSpeechStart: () => {
        if (!active()) return;
        this.samples = PAD_MS * 16 + 512;
        this.echoRisk = events.playback();
        events.log("VAD start");
        if (!this.echoRisk && !events.waiting()) events.hearing();
      },
      onSpeechRealStart: () => {
        // A click or throat clear must not cancel an in-flight answer.
        if (!active() || this.echoRisk) return;
        if (events.waiting()) events.hearing();
        events.acknowledge();
      },
      onFrameProcessed: ({ isSpeech }, frame) => {
        if (!active()) return;
        this.lastFrame = performance.now();
        let energy = 0;
        for (const x of frame) energy += x*x;
        events.level(Math.min(1, Math.sqrt(energy / frame.length) * 13));
        if (!this.samples) return;
        this.samples += frame.length;
        // Keep pre-roll, but require 320 ms of strong consecutive voice
        // before interrupting a reply on a loudspeaker.
        if (this.echoRisk && !this.confirmed) {
          this.strong = isSpeech > .88 ? this.strong + frame.length : 0;
          if (this.strong >= RATE * .32) {
            this.confirmed = true;
            events.log("barge-in");
            events.hearing();
            events.acknowledge();
          }
        }
        if (this.samples >= MAX) {
          this.samples = 0;
          this.sync(true);
        }
      },
      onSpeechEnd: clip => {
        if (!active()) return;
        const accept = !this.echoRisk || this.confirmed;
        this.reset();
        events.log("VAD end " + Math.round(clip.length / 16) + " ms");
        if (accept && clip.length >= RATE * .2) events.segment(clip.subarray(0, MAX));
        else events.misfire();
      },
      onVADMisfire: () => { this.reset(); if (active()) events.misfire(); },
    });
    // MicVAD.destroy needs initialized audio nodes. Ignore all callbacks
    // if End was pressed while the model was downloading.
    if (this.closed) { await vad.destroy().catch(() => {}); return; }
    await vad.start();
    if (this.closed) { await vad.destroy().catch(() => {}); return; }
    if (!vad.listening || vad.errored) throw Error("Detector unavailable");
    this.vad = vad;
    if (this.paused) this.sync();
    events.log("VAD ready");
    this.lastFrame = performance.now();
    this.guard = window.setInterval(() => {
      if (!this.closed && !this.paused && performance.now() - this.lastFrame > 6000) events.lost();
    }, 2000);
  }

  private sync(flush = false) {
    const vad = this.vad;
    if (!vad) return;
    this.queue = this.queue.then(async () => {
      if (this.closed) return;
      if (flush || this.paused) await vad.pause();
      if (!this.closed && !this.paused) {
        if (this.stream?.getAudioTracks()[0]?.readyState !== "live") throw Error("Track ended");
        await this.context?.resume();
        await vad.start();
      }
    }).catch(() => { if (!this.closed) this.events.lost(); });
  }

  pause(value: boolean) {
    if (this.closed || this.paused === value) return;
    this.paused = value;
    this.lastFrame = performance.now();
    this.reset();
    this.stream?.getAudioTracks().forEach(t => { t.enabled = !value; });
    this.events.level(0);
    this.sync();
  }

  end() {
    this.closed = true;
    clearInterval(this.guard);
    this.stream?.getTracks().forEach(t => { t.onended = null; t.stop(); });
    void this.vad?.destroy().catch(() => {});
    void this.context?.close().catch(() => {});
    this.events.level(0);
  }
}
