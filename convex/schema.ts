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
  // 1.27.0: ephemeral WebRTC call rooms (signaling + look snapshots only; audio and live face pose travel peer-to-peer).
  callRooms: defineTable({
    roomId: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
    expiresAt: v.number(),
    hostId: v.string(),
    hostSecret: v.string(),
    guestId: v.optional(v.string()),
    guestSecret: v.optional(v.string()),
    hostLook: v.optional(v.string()),
    guestLook: v.optional(v.string()),
    offer: v.optional(v.string()),
    answer: v.optional(v.string()),
    hostIce: v.array(v.string()),
    guestIce: v.array(v.string()),
    ended: v.boolean(),
  })
    .index("by_roomId", ["roomId"])
    .index("by_expiresAt", ["expiresAt"]),
  callHits: defineTable({ client: v.string(), ts: v.number() })
    .index("by_client_ts", ["client", "ts"])
    .index("by_ts", ["ts"]),
});
