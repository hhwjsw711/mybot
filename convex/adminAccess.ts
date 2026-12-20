import { getAuthUserId } from "@convex-dev/auth/server";
import { components } from "./_generated/api";
import type { QueryCtx } from "./_generated/server";

export function allowed(username: string | null): username is string {
  return username === "wayne@convex.dev" || username === "wayne@socialwayne.com";
}

export async function requireAdmin(ctx: QueryCtx): Promise<string> {
  const userId = await getAuthUserId(ctx);
  if (!userId || !await ctx.db.get("users", userId)) throw new Error("Sign in required.");
  const username = await ctx.runQuery(components.authUsername.public.getUsername, { userId });
  if (!allowed(username)) throw new Error("Admin access required.");
  return username;
}
