import { getAuthUserId } from "@convex-dev/auth/server";
import { components } from "./_generated/api";
import type { QueryCtx } from "./_generated/server";

// Admin usernames come from the ADMIN_EMAILS environment variable (comma-separated) so the
// public repo never names them. Unset means nobody can register or open /admin.
export function admins(): string[] {
  return (process.env.ADMIN_EMAILS ?? "").split(",").map(s => s.trim()).filter(Boolean);
}

export function allowed(username: string | null): username is string {
  return !!username && admins().includes(username);
}

export async function requireAdmin(ctx: QueryCtx): Promise<string> {
  const userId = await getAuthUserId(ctx);
  if (!userId || !await ctx.db.get("users", userId)) throw new Error("Sign in required.");
  const username = await ctx.runQuery(components.authUsername.public.getUsername, { userId });
  if (!allowed(username)) throw new Error("Admin access required.");
  return username;
}
