import { env, internalMutation, internalQuery, type ActionCtx, type QueryCtx } from "./_generated/server";
import { defaults, defaultMessages, type Service, type Issue, type Limits } from "../shared/limits";
import { dailyBudget } from "./search";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { service, issue } from "./schema";

export const settingsRow = (ctx: Pick<QueryCtx, "db">) => ctx.db.query("adminSettings").unique();
export async function limitsFor(ctx: Pick<QueryCtx, "db">): Promise<Limits> {
  const settings = await settingsRow(ctx);
  return settings ? { ...defaults, ...settings.limits } : { ...defaults, searchCents: dailyBudget(env.WEB_SEARCH_DAILY_CENTS) / 10 };
}

export const publicMessage = internalQuery({
  args: { service }, returns: v.string(),
  handler: async (ctx, args) => {
    const messages = (await settingsRow(ctx))?.messages ?? defaultMessages;
    return messages[args.service]?.trim() || messages.all.trim();
  },
});

// One aggregate per UTC day. A provider refusal is counted once after retries.
export const record = internalMutation({
  args: { refusal: v.optional(v.object({ service, kind: issue })) },
  returns: v.null(),
  handler: async (ctx, { refusal }) => {
    const at = Date.now(), day = new Date(at).toISOString().slice(0, 10);
    const row = await ctx.db.query("siteDaily").withIndex("by_day", q => q.eq("day", day)).unique();
    const patch = refusal ? {
      [refusal.service]: { kind: refusal.kind, at, count: (row?.[refusal.service]?.count ?? 0) + 1 },
    } : { views: (row?.views ?? 0) + 1 };
    if (row) await ctx.db.patch("siteDaily", row._id, patch);
    else await ctx.db.insert("siteDaily", { day, views: 0, ...patch });
    return null;
  },
});

export async function limitMessage(ctx: ActionCtx, service: Service, kind?: Issue): Promise<string> {
  if (kind) await ctx.runMutation(internal.limits.record, { refusal: { service, kind } }).catch(() => null);
  const message = await ctx.runQuery(internal.limits.publicMessage, { service }).catch(() => defaultMessages.all);
  if (kind === "access" && message === defaultMessages.all) return "This service needs attention from the admin. Ping @waynesutton on X or come back later.";
  return message;
}

export function personalLimit(reason: "rate" | "client_daily", seconds: number) {
  return reason === "rate" ? "Please wait " + seconds + (seconds === 1 ? " second" : " seconds") + " and try again."
    : "This network has reached its 24-hour limit. Please try again later.";
}
