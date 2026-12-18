import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

// 1.19.0: usage counters for POST /api/tts (the ElevenLabs voice). Only counts and timestamps, never text or audio.
export default defineSchema({
  // One row per allowed request, kept for 24 hours: per-client rate limit and per-client daily character cap.
  ttsHits: defineTable({ client: v.string(), ts: v.number(), chars: v.number() })
    .index("by_client_ts", ["client", "ts"])
    .index("by_ts", ["ts"]),
  // One row per UTC day: the site-wide daily character cap.
  ttsDaily: defineTable({ day: v.string(), chars: v.number(), calls: v.number() }).index("by_day", ["day"]),
  // 1.25.6: counters for POST /api/chat (Convex AI Gateway). Counts and timestamps only, never text.
  chatHits: defineTable({ client: v.string(), ts: v.number() }).index("by_client_ts", ["client", "ts"]).index("by_ts", ["ts"]),
  chatDaily: defineTable({ day: v.string(), calls: v.number(), webMilliUsd: v.optional(v.number()) }).index("by_day", ["day"]),
});
