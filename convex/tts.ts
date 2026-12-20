import { limitsFor } from "./limits";
import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";

export const LIMITS = { maxChars: 300 };
const DAY = 24 * 60 * 60 * 1000;

/** Whether the admin lets the browser voice stand in when ElevenLabs cannot answer. */
export const deviceVoice = internalQuery({
  args: {},
  handler: async (ctx): Promise<boolean> => (await limitsFor(ctx)).deviceVoice === 1,
});

type Reserved = { ok: true; hitId: string | null; day: string } | { ok: false; reason: "rate" | "client_daily" | "daily"; retryAfter: number };

/** Count a request against the limits before calling ElevenLabs. Returns ok:false with a reason when over a limit. */
export const reserve = internalMutation({
  args: { client: v.string(), chars: v.number(), now: v.number(), speechInput: v.optional(v.boolean()) },
  handler: async (ctx, { client, chars, now, speechInput }): Promise<Reserved> => {
    const config = await limitsFor(ctx);
    const limits = speechInput
      ? { perMinute: config.inputRate, clientDayChars: config.inputClient * 60, globalDayChars: config.inputSite * 60 }
      : { perMinute: config.outputRate, clientDayChars: config.outputClient, globalDayChars: config.outputSite };
    const prefix = speechInput ? "stt/" : "";
    client = prefix + client;
    const day = prefix + new Date(now).toISOString().slice(0, 10);
    // Tidy up: drop a few rows older than 24 hours.
    for (const old of await ctx.db.query("ttsHits").withIndex("by_ts", (q) => q.lt("ts", now - DAY)).take(10)) await ctx.db.delete(old._id);
    // Two seconds minimum per clip. Read newest first so lowering a cap cannot hide recent bursts.
    const maxHits = Math.ceil(limits.clientDayChars / (speechInput ? 2 : 1));
    const mine = await ctx.db.query("ttsHits").withIndex("by_client_ts", (q) => q.eq("client", client).gte("ts", now - DAY)).order("desc").take(maxHits);
    const lastMin = mine.filter((h) => h.ts >= now - 60_000);
    if (lastMin.length >= limits.perMinute) {
      const oldest = lastMin[limits.perMinute - 1].ts;
      return { ok: false, reason: "rate", retryAfter: Math.max(1, Math.ceil((oldest + 60_000 - now) / 1000)) };
    }
    if (mine.reduce((n, h) => n + h.chars, 0) + chars > limits.clientDayChars) return { ok: false, reason: "client_daily", retryAfter: 3600 };
    const row = await ctx.db.query("ttsDaily").withIndex("by_day", (q) => q.eq("day", day)).unique();
    if ((row?.chars ?? 0) + chars > limits.globalDayChars) return { ok: false, reason: "daily", retryAfter: 3600 };
    if (row) await ctx.db.patch(row._id, { chars: row.chars + chars, calls: row.calls + 1 });
    else await ctx.db.insert("ttsDaily", { day, chars, calls: 1 });
    const hitId = await ctx.db.insert("ttsHits", { client, ts: now, chars });
    return { ok: true, hitId, day };
  },
});

/** Give the characters back when ElevenLabs failed, so a failed call costs the visitor nothing. */
export const refund = internalMutation({
  args: { hitId: v.string(), day: v.string(), chars: v.number() },
  handler: async (ctx, { hitId, day, chars }) => {
    const id = ctx.db.normalizeId("ttsHits", hitId);
    if (id) await ctx.db.delete(id);
    const row = await ctx.db.query("ttsDaily").withIndex("by_day", (q) => q.eq("day", day)).unique();
    if (row) await ctx.db.patch(row._id, { chars: Math.max(0, row.chars - chars), calls: Math.max(0, row.calls - 1) });
  },
});
