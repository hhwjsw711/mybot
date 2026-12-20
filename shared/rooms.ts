import type { Face } from "./memory";

export const lengths = [1, 3, 5] as const;
export const defaultMinutes = 3;
export function demoDone(r: Pick<Stage, "mode" | "lines">) {
  return r.mode === "demo" && r.lines.filter(l => l.by !== "human").length >= 6;
}
export function viewerQuestion(r: Pick<Stage, "audience" | "lines">) {
  return r.audience ? r.lines.filter(line => line.by === "human").at(-1)?.text ?? "" : "";
}

export type Stage = {
  id: string; topic: string; name: string; face: Face;
  mode: "house" | "external" | "demo";
  expires: number; serverNow: number; nextAt: number; turn: number; speaker: "mina" | "guest";
  paused: boolean; audience: number; host: boolean;
  lines: { by: "mina" | "guest" | "human"; text: string; audience: boolean }[];
  questions: string[];
};
