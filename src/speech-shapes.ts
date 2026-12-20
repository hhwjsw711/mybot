// ElevenLabs returns letters and times. These English sound groups approximate lip poses.
export interface Cue { start: number; end: number; sound: string }
export interface LipPose { jaw: number; round: number; stretch: number; press: number; bite: number; tongue: number }
export type VoiceSampler = (() => number) & { lips?: LipPose;
  /** Loudness from low to high: 150-400, 400-1200, 1200-2400 and 2400-4000 Hz, each 0..1. */
  bands?: ArrayLike<number> };

const pairs = new Set(["oh", "oo", "ee", "sh", "ch", "th", "ph", "ou"]);
const joinGap = .04;

export function timedCues(input: unknown): Cue[] {
  if (!input || typeof input !== "object") return [];
  const data = input as Record<string, unknown>;
  const chars = data.characters, starts = data.character_start_times_seconds, ends = data.character_end_times_seconds;
  if (!Array.isArray(chars) || !Array.isArray(starts) || !Array.isArray(ends) || chars.length > 4096) return [];
  const cues: Cue[] = [];
  for (let i = 0; i < chars.length; i++) {
    const start: unknown = starts[i], end: unknown = ends[i], sound: unknown = chars[i];
    if (typeof sound !== "string" || typeof start !== "number" || typeof end !== "number" ||
      !Number.isFinite(start + end) || start < (cues.at(-1)?.start ?? 0) || end < start) return [];
    const prev = cues.at(-1);
    const pair = prev?.sound + sound.toLowerCase();
    if (prev && start - prev.end < joinGap && pairs.has(pair)) {
      prev.sound = pair;
      prev.end = Math.max(end, prev.end);
    } else cues.push({ sound: sound.toLowerCase(), start, end });
  }
  return cues;
}

export function estimateCues(text: string, duration: number): Cue[] {
  if (!Number.isFinite(duration) || duration <= 0) return [];
  const parts: string[] = [];
  for (const letter of text.toLowerCase()) {
    const prev = parts.at(-1);
    if (prev && pairs.has(prev + letter)) parts[parts.length - 1] += letter;
    else parts.push(letter);
  }
  const weights = parts.map(s => /[,.!?]/.test(s) ? 2.2 : /[aeiou]/.test(s) ? 1.5 : 0.8);
  const step = duration / (weights.reduce((a,b) => a+b,0) || 1);
  let end = 0;
  return parts.map((sound,i) => {
    const start = end;
    end += step * weights[i];
    return { sound, start, end };
  });
}

const channels = ["jaw","round","stretch","press","bite","tongue"] as const;
function shape(s: string): LipPose {
  const pose = { jaw: 0, round: 0, stretch: 0, press: 0, bite: 0, tongue: 0 };
  if (/^[mbp]$/.test(s)) return { ...pose, press: 1 };
  if (/^(f|v|ph)$/.test(s)) return { ...pose, jaw: .23, stretch: .27, bite: .91 };
  if (s === "th") return { ...pose, jaw: .34, stretch: .23, tongue: 1 };
  if (/^[tdln]$/.test(s)) return { ...pose, jaw: .27, stretch: .27, tongue: .6 };
  if (s === "k" || s === "g") return { ...pose, jaw: .37 };
  if (s === "sh" || s === "ch" || s === "j") return { ...pose, jaw: .24, round: .48 };
  if (s === "r") return { ...pose, jaw: .34, round: .29 };
  // The jaw opens for OH. OO narrows the opening and W briefly draws it tighter.
  if (s === "o" || s === "oh") return { ...pose, jaw: .7, round: .82 };
  if (s === "oo" || s === "u") return { ...pose, jaw: .46, round: .97 };
  if (s === "ou") return { ...pose, jaw: .56, round: .88 };
  if (s === "w") return { ...pose, jaw: .18, round: 1 };
  if (s === "i") return { ...pose, jaw: .32, stretch: .39 };
  if (/^(e|ee|y)$/.test(s)) return { ...pose, jaw: .42, stretch: .8 };
  if (s === "a") return { ...pose, jaw: .94, stretch: .25 };
  if (/^[sz]$/.test(s)) return { ...pose, jaw: .21, stretch: .39 };
  return { ...pose, jaw: /\s|[,.!?]/.test(s) ? 0 : .52 };
}

export function lipsAt(cues: Cue[], time: number, level: number): LipPose | undefined {
  const t = time + 0.025;
  const i = cues.findIndex(c => t < c.end);
  if (i < 0) return undefined;
  const c = cues[i], next = cues[i+1];
  // A blend has already arrived at the next pose. Hold it through tiny
  // alignment gaps without changing caption times or filling real pauses.
  if (t < c.start && (i === 0 || c.start - cues[i-1].end >= joinGap)) return undefined;
  const a = shape(c.sound);
  if (next && next.start - c.end < joinGap) {
    const b = shape(next.sound);
    const glide = c.sound === "w" && /^[aeiouy]/.test(next.sound);
    const blend = Math.min(glide ? .09 : .045, (c.end - c.start) * (glide ? .8 : .55));
    const f = blend > 0 ? Math.max(0, 1 - (c.end - t) / blend) : 0;
    for (const k of channels) a[k] += (b[k] - a[k]) * f;
  }
  a.bite *= Math.min(1, level * 4);
  a.tongue *= Math.min(1, level * 4);
  a.jaw *= Math.min(1, level * 1.6) * (0.6 + level * 0.4);
  a.round *= Math.min(1, level * 4);
  a.stretch *= Math.min(1, level * 4);
  return a;
}

// Silent previews use a phrase with mixed vowels, lip closures and two pauses.
// Real playback instead uses the voice's actual alignment and energy.
const previewCues = estimateCues("Oh, we choose shoes. Five more?  ", 3.85);
export function exampleSpeech(seconds: number): LipPose {
  const t = Math.max(0, seconds) % 4.2;
  const pose = shape(" ");
  for (const dt of [-0.04, -0.02, 0, 0.02, 0.04]) {
    const sample = lipsAt(previewCues, t + dt, 0.73 + 0.18 * Math.sin(5.2 * t));
    if (sample) for (const key of channels) pose[key] += sample[key] / 5;
  }
  return pose;
}
