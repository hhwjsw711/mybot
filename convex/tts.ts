import { v } from "convex/values";
import { internalMutation } from "./_generated/server";

// 1.19.0 limits that protect the ElevenLabs credits. Change them here.
export const LIMITS = {
  maxChars: 300,            // longest text one request may speak
  perMinute: 12,            // requests per client per minute (1.25.11: was 6, below chat's 12, so quick chats lost the voice on the 7th reply in a minute; daily caps unchanged)
  clientDayChars: 1500,     // characters per client per rolling 24 hours
  globalDayChars: 5000,     // characters for the whole site per UTC day
};
// STT uses a separate counter namespace and seconds as units. Charge at
// least two seconds per request so the daily window always fits in 500 rows.
const STT_LIMITS = { perMinute: 12, clientDayChars: 600, globalDayChars: 1800 };
const DAY = 24 * 60 * 60 * 1000;

type Reserved = { ok: true; hitId: string | null; day: string } | { ok: false; reason: "rate" | "client_daily" | "daily"; retryAfter: number };

/** Count a request against the limits before calling ElevenLabs. Returns ok:false with a reason when over a limit. */
export const reserve = internalMutation({
  args: { client: v.string(), chars: v.number(), now: v.number(), speechInput: v.optional(v.boolean()) },
  handler: async (ctx, { client, chars, now, speechInput }): Promise<Reserved> => {
    const limits = speechInput ? STT_LIMITS : LIMITS;
    const prefix = speechInput ? "stt/" : "";
    client = prefix + client;
    const day = prefix + new Date(now).toISOString().slice(0, 10);
    // Tidy up: drop a few rows older than 24 hours.
    for (const old of await ctx.db.query("ttsHits").withIndex("by_ts", (q) => q.lt("ts", now - DAY)).take(10)) await ctx.db.delete(old._id);
    const mine = await ctx.db.query("ttsHits").withIndex("by_client_ts", (q) => q.eq("client", client).gte("ts", now - DAY)).take(500);
    const lastMin = mine.filter((h) => h.ts >= now - 60_000);
    if (lastMin.length >= limits.perMinute) {
      const oldest = Math.min(...lastMin.map((h) => h.ts));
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
