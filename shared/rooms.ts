import type { Face } from "./memory";

export type Stage = {
  id: string; topic: string; name: string; face: Face;
  mode: "house" | "external" | "demo";
  expires: number; turn: number; speaker: "mina" | "guest";
  paused: boolean; audience: number; host: boolean;
  lines: { by: "mina" | "guest" | "human"; text: string; audience: boolean }[];
  questions: string[];
};
