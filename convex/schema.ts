import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const face = v.union(v.literal("auto"), v.literal("feelings"), v.literal("alloy"), v.literal("person"),
  v.literal("visor"), v.literal("broski"), v.literal("clay"), v.literal("lumi"), v.literal("visi"), v.literal("sila"));
export const personal = {
  revision: v.number(), expires: v.number(), active: v.string(), enabled: v.boolean(), semantic: v.boolean(),
  profiles: v.array(v.object({ id: v.string(), name: v.string(), face })),
  facts: v.array(v.object({ id: v.string(), profile: v.string(), text: v.string(), updated: v.number() })),
};

const speaker = v.union(v.literal("mina"), v.literal("guest"));
export const stage = {
  id: v.string(), topic: v.string(), name: v.string(), face,
  mode: v.union(v.literal("house"), v.literal("external"), v.literal("demo")),
  expires: v.number(), turn: v.number(), speaker, paused: v.boolean(), audience: v.number(),
  lines: v.array(v.object({ by: v.union(speaker, v.literal("human")), text: v.string(), audience: v.boolean() })),
  questions: v.array(v.string()),
};

// 1.19.0: usage counters for POST /api/tts (the ElevenLabs voice). Only counts and timestamps, never text or audio.
export default defineSchema({
  stages: defineTable({ ...stage, host: v.id("guests"), seat: v.optional(v.string()), connection: v.optional(v.string()),
    lock: v.number(), nextAt: v.number(), lastQuestion: v.number(), actions: v.number() })
    .index("by_watch", ["id"]).index("by_host", ["host"]).index("by_seat", ["seat"]).index("by_expires", ["expires"]),
  // One bounded collection per guest keeps permission checks and erasure atomic.
  guests: defineTable({ ...personal, lastRoom: v.optional(v.number()), space: v.optional(v.string()), key: v.string(), created: v.number(), source: v.string(),
    window: v.number(), writes: v.number() })
    .index("by_key", ["key"]).index("by_expires", ["expires"]).index("by_source_created", ["source", "created"]),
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
