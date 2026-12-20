import { v } from "convex/values";
import { cues } from "../shared/rooms";

export const cue = v.optional(v.union(...cues.map(value => v.literal(value))));
