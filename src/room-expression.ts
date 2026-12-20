import type { Cue, Reply } from "../shared/rooms";
import type { AvatarScene } from "./engine";
import { analyze, type Expression } from "./mood";

type Reaction = Pick<Expression, "feeling" | "axis" | "gesture">;
const reactions: Record<Cue, Reaction> = {
  calm: { feeling: "calm", axis: "calm", gesture: null },
  nod: { feeling: "warm", axis: "agree", gesture: "nod" },
  shake: { feeling: "unsure", axis: "unsure", gesture: "shake" },
  curious: { feeling: "curious", axis: "curious", gesture: "tilt" },
  think: { feeling: "thinking", axis: "think", gesture: "think" },
  smile: { feeling: "delighted", axis: "joy", gesture: "smile" },
  surprise: { feeling: "startled", axis: "surprise", gesture: "surprised" },
  skeptical: { feeling: "skeptical", axis: "skeptical", gesture: "squint" },
  wink: { feeling: "delighted", axis: "playful", gesture: "winkRight" },
  sympathy: { feeling: "warm", axis: "warm", gesture: "nod" },
};

export function express(scene: AvatarScene, line: Reply) {
  // Plain replies from older guests and scripted demos use the same analysis as Type.
  const reaction = line.cue && Object.hasOwn(reactions, line.cue) ? reactions[line.cue] : analyze(line.text);
  scene.setFeeling(reaction.feeling);
  scene.setFace(reaction.axis);
  if (reaction.gesture && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    scene.perform(reaction.gesture);
  }
}
