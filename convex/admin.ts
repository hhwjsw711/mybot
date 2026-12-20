import { ConvexError, v } from "convex/values";
import { env, mutation, query } from "./_generated/server";
import { limitValues } from "./schema";
import { requireAdmin } from "./adminAccess";
import { limitsFor, settingsRow } from "./limits";
import { defaults, validate, type Dashboard } from "../shared/limits";

export const overview = query({
  args: {},
  handler: async (ctx): Promise<Dashboard> => {
    const username = await requireAdmin(ctx);
    const day = new Date().toISOString().slice(0, 10);
    const [row, input, output, chat] = await Promise.all([
      settingsRow(ctx),
      ctx.db.query("ttsDaily").withIndex("by_day", q => q.eq("day", "stt/" + day)).unique(),
      ctx.db.query("ttsDaily").withIndex("by_day", q => q.eq("day", day)).unique(),
      ctx.db.query("chatDaily").withIndex("by_day", q => q.eq("day", day)).unique(),
    ]);
    const voice = Boolean(process.env.ELEVENLABS_API_KEY);
    const outputEnabled = voice && process.env.TTS_DISABLED !== "1";
    return {
      username, day, revision: row?.revision ?? 0, limits: await limitsFor(ctx),
      updated: row ? { by: row.changedBy, at: row.changedAt } : null,
      usage: { seconds: input?.chars ?? 0, recordings: input?.calls ?? 0, characters: output?.chars ?? 0,
        replies: output?.calls ?? 0, chats: chat?.calls ?? 0, milliUsd: chat?.webMilliUsd ?? 0, credits: chat?.fireCredits ?? 0 },
      providers: { voice, firecrawl: Boolean(env.FIRECRAWL_API_KEY), chat: process.env.CHAT_DISABLED !== "1",
        input: outputEnabled && process.env.STT_DISABLED !== "1", output: outputEnabled },
    };
  },
});

export const save = mutation({
  args: { revision: v.number(), limits: limitValues },
  returns: v.null(),
  handler: async (ctx, { revision, limits: sent }) => {
    const limits = { ...defaults, ...sent };   // an admin page loaded before a new setting existed omits it
    const changedBy = await requireAdmin(ctx);
    const error = validate(limits);
    if (error) throw new ConvexError(error);
    const row = await settingsRow(ctx);
    if ((row?.revision ?? 0) !== revision) throw new ConvexError("Settings changed. Reload before saving.");
    const values = { limits, revision: revision + 1, changedBy, changedAt: Date.now() };
    if (row) await ctx.db.patch("adminSettings", row._id, values);
    else await ctx.db.insert("adminSettings", values);
    return null;
  },
});
