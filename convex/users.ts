import { ConvexError, v } from "convex/values";
import { api } from "./_generated/api";
import { internalMutation, mutation } from "./_generated/server";
import { allowed } from "./adminAccess";
import { digest, randomId } from "./guest";
import type { SignUpResult } from "@convex-dev/auth/methods/username-password/server";

// Only a deployment operator can issue a short-lived, single-use setup code.
export const invite = internalMutation({
  args: { username: v.string() },
  returns: v.string(),
  handler: async (ctx, {username}) => {
    if (!allowed(username)) throw new ConvexError("Not an admin username.");
    const code = randomId();
    const existing = await ctx.db.query("adminInvites").withIndex("by_username", q => q.eq("username", username)).unique();
    const invitation = { username, hash: await digest(code), expiresAt: Date.now() + 15 * 60_000 };
    if (existing) await ctx.db.replace("adminInvites", existing._id, invitation);
    else await ctx.db.insert("adminInvites", invitation);
    return code;
  },
});

export const register = mutation({
  args: { username: v.string(), password: v.string(), code: v.string() },
  handler: async (ctx, {username, password, code}): Promise<SignUpResult> => {
    const denied = new ConvexError("Check your username and setup code.");
    if (!allowed(username) || code.length !== 48 || password.length < 12) throw denied;
    const invite = await ctx.db.query("adminInvites").withIndex("by_username", q => q.eq("username", username)).unique();
    if (!invite || invite.expiresAt <= Date.now() || invite.hash !== await digest(code)) throw denied;
    // The callback sees this flag only inside this transaction. It never commits.
    await ctx.db.patch("adminInvites", invite._id, { registering: true });
    const result = await ctx.runMutation(api.auth.signUpWithUsernamePassword, { username, password });
    if (result.status !== "complete") throw denied;
    await ctx.db.delete("adminInvites", invite._id);
    return result;
  },
});

export const createUser = internalMutation({
  args: { method: v.object({ name: v.literal("usernamePassword"), profile: v.object({}) }) },
  returns: v.id("users"),
  handler: async ctx => {
    const pending = await ctx.db.query("adminInvites").withIndex("by_registering", q => q.eq("registering", true)).unique();
    if (!pending || !allowed(pending.username)) throw new ConvexError("Invitation required.");
    return await ctx.db.insert("users", {});
  },
});
