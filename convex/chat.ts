import { limitsFor } from "./limits";
import { v } from "convex/values";
import { env, internalMutation } from "./_generated/server";
import { WEB_RESERVE } from "./search";

// 1.25.6 limits that protect the AI Gateway spend for POST /api/chat. Change them here.
export const CHAT_LIMITS = {
  maxTurns: 6,           // how many recent turns the model sees
  maxChars: 300,         // longest single turn
  maxTokens: 150,        // longest model answer (about 1 to 2 sentences, plus the 1.25.13 pad numbers)
};
const DAY = 24 * 60 * 60 * 1000;

// Reserve the worst case before a web request. Never refund an ambiguous charge
// on timeout. The ordinary chat counter and existing UTC rows remain compatible.
export const reserveWeb = internalMutation({
  args: {},
  returns: v.union(v.literal(true), v.literal("gemini"), v.literal("firecrawl")),
  handler: async (ctx) => {
    const day = new Date().toISOString().slice(0, 10);
    const row = await ctx.db.query("chatDaily").withIndex("by_day", q => q.eq("day", day)).unique();
    const webMilliUsd = (row?.webMilliUsd ?? 0) + WEB_RESERVE;
    const limits = await limitsFor(ctx);
    const fireCredits = (row?.fireCredits ?? 0) + (env.FIRECRAWL_API_KEY ? 2 : 0);
    if (webMilliUsd > limits.searchCents * 10) return "gemini" as const;
    if (env.FIRECRAWL_API_KEY && fireCredits > limits.credits) return "firecrawl" as const;
    if (row) await ctx.db.patch("chatDaily", row._id, { webMilliUsd, fireCredits });
    else await ctx.db.insert("chatDaily", { day, calls: 0, webMilliUsd, fireCredits });
    return true as const;
  },
});

type Reserved = { ok: true; hitId: string; day: string; searchEnabled: boolean } | { ok: false; reason: "rate" | "client_daily" | "daily"; retryAfter: number };

/** Count a chat request before calling the gateway. Only counts and timestamps are stored, never text. */
export const reserve = internalMutation({
  args: { client: v.string(), now: v.number() },
  handler: async (ctx, { client, now }): Promise<Reserved> => {
    const day = new Date(now).toISOString().slice(0, 10);
    for (const old of await ctx.db.query("chatHits").withIndex("by_ts", (q) => q.lt("ts", now - DAY)).take(10)) await ctx.db.delete(old._id);
    const limits = await limitsFor(ctx);
    const mine = await ctx.db.query("chatHits").withIndex("by_client_ts", (q) => q.eq("client", client).gte("ts", now - DAY)).order("desc").take(limits.chatClient);
    const lastMin = mine.filter((h) => h.ts >= now - 60_000);
    if (lastMin.length >= limits.chatRate) {
      const oldest = lastMin[limits.chatRate - 1].ts;
      return { ok: false, reason: "rate", retryAfter: Math.max(1, Math.ceil((oldest + 60_000 - now) / 1000)) };
    }
    if (mine.length >= limits.chatClient) return { ok: false, reason: "client_daily", retryAfter: 3600 };
    const row = await ctx.db.query("chatDaily").withIndex("by_day", (q) => q.eq("day", day)).unique();
    if ((row?.calls ?? 0) >= limits.chatSite) return { ok: false, reason: "daily", retryAfter: 3600 };
    if (row) await ctx.db.patch(row._id, { calls: row.calls + 1 });
    else await ctx.db.insert("chatDaily", { day, calls: 1 });
    const hitId = await ctx.db.insert("chatHits", { client, ts: now });
    return { ok: true, hitId, day, searchEnabled: limits.searchCents > 0 && (!env.FIRECRAWL_API_KEY || limits.credits > 0) };
  },
});

/** The gateway failed: give the request back so a failed call costs the visitor nothing. */
export const refund = internalMutation({
  args: { hitId: v.string(), day: v.string() },
  handler: async (ctx, { hitId, day }) => {
    const id = ctx.db.normalizeId("chatHits", hitId);
    if (id) await ctx.db.delete(id);
    const row = await ctx.db.query("chatDaily").withIndex("by_day", (q) => q.eq("day", day)).unique();
    if (row) await ctx.db.patch(row._id, { calls: Math.max(0, row.calls - 1) });
  },
});
