import { v } from "convex/values";
import { internalMutation, internalQuery, type QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";

export const lifetime = 30 * 86400_000;
const cookie = "__Host-avatar";
export function sessionCookie(value: string) {
  return cookie + "=" + value + "; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=" + (value ? lifetime / 1000 : 0);
}
export function randomId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, "0")).join("");
}
export function readCookie(req: Request) {
  return req.headers.get("cookie")?.match(/(?:^|;\s*)__Host-avatar=([0-9a-f]{48})(?:;|$)/)?.[1] ?? "";
}
export async function digest(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
}
export async function owner(ctx: QueryCtx, key: string, now: number) {
  if (!key) return null;
  const g = await ctx.db.query("guests").withIndex("by_key", q => q.eq("key", key)).unique();
  return g && g.expires > now ? g : null;
}
export function visible(g: Doc<"guests">) {
  const { revision, expires, active, enabled, profiles, facts, semantic } = g;
  return { revision, expires, active, enabled, profiles, facts, semantic };
}
export const open = internalMutation({
  args: { key: v.string(), source: v.string() }, returns: v.boolean(),
  handler: async (ctx, { key, source }) => {
    const now = Date.now();
    if (await owner(ctx, key, now)) return true;
    const recent = await ctx.db.query("guests").withIndex("by_source_created", q =>
      q.eq("source", source).gt("created", now - 3600_000)).take(12);
    if (recent.length >= 12) return false;
    await ctx.db.insert("guests", { key, source, created: now, expires: now + lifetime,
      enabled: true, semantic: false, revision: 0, active: "", profiles: [], facts: [],
      window: now, writes: 0 });
    return true;
  },
});
export const current = internalQuery({
  args: { key: v.string(), now: v.number() }, returns: v.union(v.null(), v.id("guests")),
  handler: async (ctx, { key, now }) => (await owner(ctx, key, now))?._id ?? null,
});
