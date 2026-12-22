import type { Face } from "./memory";

export const cues = ["calm", "nod", "shake", "curious", "think", "smile", "surprise", "skeptical", "wink", "sympathy"] as const;
export type Cue = typeof cues[number];
export type Reply = { text: string; cue?: Cue };

export const lengths = [1, 3, 5] as const;
export const defaultMinutes = 3;
export function demoDone(r: Pick<Stage, "mode" | "lines">) {
  return r.mode === "demo" && r.lines.filter(l => l.by !== "human").length >= 6;
}
export function viewerQuestion(r: Pick<Stage, "audience" | "lines">) {
  return r.audience ? r.lines.filter(line => line.by === "human").at(-1)?.text ?? "" : "";
}

export type Replay = Pick<Stage, "topic" | "name" | "face" | "lines" | "expires">;

export type Stage = {
  replayId?: string; id: string; topic: string; name: string; face: Face;
  mode: "house" | "external" | "demo";
  expires: number; serverNow: number; nextAt: number; turn: number; speaker: "mina" | "guest";
  paused: boolean; pauseNotice?: string; audience: number; host: boolean;
  lines: (Reply & { by: "mina" | "guest" | "human"; audience: boolean })[];
  questions: string[];
};
