import { v } from "convex/values";
import { cue } from "./roomCue";
import { internalMutation, internalQuery, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { mcp } from "./agentMcp";
import { owner, randomId } from "./guest";
import { face, stage } from "./schema";
import { demoDone, viewerQuestion, type Cue, type Stage } from "../shared/rooms";

const snapshot = v.object({ ...stage, host: v.boolean(), serverNow: v.number(), nextAt: v.number() });
const credentials = { id: v.string(), key: v.string() };
const grant = { seat: v.string(), connection: v.string() };
type Room = Doc<"stages">;
const trim = (s: string) => s.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
const complete = (r: Room) => demoDone(r) && !r.audience;
const active = (r: Room | null, now: number): r is Room => !!r && r.expires > now;
function view(r: Room, host: boolean): Stage {
  const { id, topic, name, face, expires, mode, turn, speaker, paused, audience, lines } = r;
  return { ...(host && r.replayId && { replayId: r.replayId }), id, topic, name, face, expires, mode, turn, speaker, paused, audience, lines, host,
    pauseNotice: r.pauseNotice, serverNow: Date.now(), nextAt: r.nextAt, questions: host ? r.questions : [] };
}
async function lookup(ctx: QueryCtx, id: string) {
  return ctx.db.query("stages").withIndex("by_watch", q => q.eq("id", id)).unique();
}
async function owned(ctx: QueryCtx, id: string, key: string, now: number) {
  const r = await lookup(ctx, id);
  return active(r, now) && (await owner(ctx, key, now))?._id === r.host ? r : null;
}
const lifetime = 7 * 86400_000;
function publicReplay(r: Pick<Room, "topic" | "name" | "face" | "lines">, expires: number) {
  return { topic: r.topic, name: r.name, face: r.face, lines: r.lines, expires };
}
async function archive(ctx: MutationCtx, r: Room) {
  const expires = Math.min(Date.now(), r.expires) + lifetime;
  if (r.replayId && r.lines.length && expires > Date.now()) {
    await ctx.db.insert("replays", { id: r.replayId, ...publicReplay(r, expires) });
  }
  await ctx.db.delete("stages", r._id);
}

export const replay = internalQuery({
  args: { id: v.string(), now: v.number() },
  returns: v.union(v.null(), v.literal("live"), v.object({
    topic: stage.topic, name: stage.name, face, lines: stage.lines, expires: stage.expires,
  })),
  handler: async (ctx, { id, now }) => {
    const saved = await ctx.db.query("replays").withIndex("by_link", q => q.eq("id", id)).unique();
    if (saved) return saved.expires > now ? publicReplay(saved, saved.expires) : null;
    // The room may have timed out between cleanup runs.
    const r = await ctx.db.query("stages").withIndex("by_replay", q => q.eq("replayId", id)).unique();
    if (!r || now >= r.expires + lifetime) return null;
    if (now < r.expires) return "live" as const;
    return r.lines.length ? publicReplay(r, r.expires + lifetime) : null;
  },
});

export async function closeStage(ctx: MutationCtx, host: Room["host"]) {
  const old = await ctx.db.query("stages").withIndex("by_host", q => q.eq("host", host)).unique();
  if (old) await archive(ctx, old);
}

export const create = internalMutation({
  args: { saveReplay: v.optional(v.boolean()), key: v.string(), name: v.string(), face, topic: v.string(), mode: stage.mode, request: v.string(), code: v.string(),
    minutes: v.union(v.literal(1), v.literal(3), v.literal(5)) },
  returns: v.union(snapshot, v.null()),
  handler: async (ctx, a) => {
    const now = Date.now(), g = await owner(ctx, a.key, now);
    const name = trim(a.name), topic = trim(a.topic);
    if (!g || !name || name.length > 32 || !topic || topic.length > 140 || now - (g.lastRoom ?? 0) < 5000) return null;
    const seat = a.mode === "external" ? randomId() : undefined;
    if (seat && !await mcp.approve(ctx, a.request, a.code, seat)) return null;
    await closeStage(ctx, g._id);
    await ctx.db.patch("guests", g._id, { lastRoom: now });
    const room = { replayId: a.saveReplay ? randomId() : undefined, id: randomId(), host: g._id, topic, name, face: a.face, seat, mode: a.mode,
      expires: now + a.minutes * 60_000, turn: 0, speaker: "mina" as const, audience: 0, lines: [], questions: [],
      paused: false, lock: 0, nextAt: now, lastQuestion: 0, actions: 0 };
    const _id = await ctx.db.insert("stages", room);
    return view({ ...room, _id, _creationTime: now }, true);
  },
});

export const read = internalQuery({
  args: { ...credentials, now: v.number() }, returns: v.union(snapshot, v.null()),
  handler: async (ctx, { id, key, now }) => {
    const r = await lookup(ctx, id);
    return active(r, now) ? view(r, (await owner(ctx, key, now))?._id === r.host) : null;
  },
});

export const control = internalMutation({
  args: { ...credentials, op: v.union(v.literal("pause"), v.literal("resume"), v.literal("end"), v.literal("jump"), v.literal("ask"), v.literal("dismiss")), text: v.string() },
  returns: v.boolean(),
  handler: async (ctx, a) => {
    const now = Date.now(), text = trim(a.text);
    if (a.op === "ask") {
      const r = await lookup(ctx, a.id);
      if (!active(r, now) || demoDone(r) || !text || text.length > 160 || r.questions.length >= 10 ||
          now - r.lastQuestion < 3000 || r.questions.includes(text)) return false;
      await ctx.db.patch("stages", r._id, { questions: [...r.questions, text], lastQuestion: now });
      return true;
    }
    const r = await owned(ctx, a.id, a.key, now);
    if (!r) return false;
    if (a.op === "end") {
      await archive(ctx, r);
      return true;
    }
    const questions = r.questions.filter(q => q !== text);
    if (a.op === "dismiss") {
      await ctx.db.patch("stages", r._id, { questions });
      return true;
    }
    if (a.op !== "pause" && complete(r)) return false;
    // Every intervention invalidates outstanding model and external-agent replies.
    const changes = { turn: r.turn + 1, lock: 0, actions: r.actions + 1, pauseNotice: undefined, paused: a.op === "pause" };
    if (a.op === "jump") {
      if (!text || text.length > 160 || demoDone(r) || r.lines.filter(l => l.by === "human").length >= 100) return false;
      await ctx.db.patch("stages", r._id, { ...changes, questions, speaker: "mina", audience: 2,
        lines: [...r.lines, { by: "human", text, audience: true }] });
    } else await ctx.db.patch("stages", r._id, changes);
    return true;
  },
});

async function advance(ctx: MutationCtx, r: Room, text: string, reaction?: Cue) {
  const now = Date.now();
  text = trim(text);
  if (!text || text.length > 240 || r.paused || complete(r) || r.expires <= now) return false;
  await ctx.db.patch("stages", r._id, { turn: r.turn + 1, speaker: r.speaker === "mina" ? "guest" : "mina",
    lines: [...r.lines, { by: r.speaker, text, ...(reaction && { cue: reaction }), audience: r.audience > 0 }],
    audience: Math.max(0, r.audience - 1), lock: 0, nextAt: now + (r.mode === "demo" ? 2200 : 6000) });
  return true;
}

export const claim = internalMutation({
  args: { ...credentials, turn: v.number() }, returns: v.union(snapshot, v.null()),
  handler: async (ctx, a) => {
    const now = Date.now(), r = await owned(ctx, a.id, a.key, now);
    if (!r || r.turn !== a.turn || r.paused || r.lock > now || r.nextAt > now || complete(r) ||
        (r.speaker === "guest" && r.mode === "external")) return null;
    await ctx.db.patch("stages", r._id, { lock: now + 15000 });
    return view(r, false);
  },
});
export const finish = internalMutation({
  args: { ...credentials, turn: v.number(), text: v.string(), cue, pauseNotice: stage.pauseNotice }, returns: v.boolean(),
  handler: async (ctx, a) => {
    const now = Date.now(), r = await owned(ctx, a.id, a.key, now);
    if (!r || r.turn !== a.turn || r.lock <= now || r.paused) return false;
    if (!a.text) {
      await ctx.db.patch("stages", r._id, { paused: true, pauseNotice: a.pauseNotice, lock: 0, turn: r.turn + 1 });
      return false;
    }
    return advance(ctx, r, a.text, a.cue);
  },
});

async function authorizedSeat(ctx: QueryCtx, seat: string, connection: string, now: number) {
  if (!seat || !connection) return null;
  const r = await ctx.db.query("stages").withIndex("by_seat", q => q.eq("seat", seat)).unique();
  return active(r, now) && (!r.connection || r.connection === connection) ? r : null;
}
export const readSeat = internalQuery({
  args: { ...grant, now: v.number() }, returns: v.union(v.null(), v.object({ topic: v.string(), lines: stage.lines,
    name: v.string(), turn: v.number(), expires: v.number(), yourTurn: v.boolean(), addressViewer: v.boolean(), viewerQuestion: v.string() })),
  handler: async (ctx, a) => {
    const r = await authorizedSeat(ctx, a.seat, a.connection, a.now);
    if (!r) return null;
    return { name: r.name, topic: r.topic, lines: r.lines.slice(-12), turn: r.turn, expires: r.expires,
      addressViewer: r.audience > 0, viewerQuestion: viewerQuestion(r),
      yourTurn: !r.paused && r.speaker === "guest" && r.nextAt <= a.now && !complete(r) };
  },
});
export const reply = internalMutation({
  args: { ...grant, turn: v.number(), text: v.string(), cue }, returns: v.boolean(),
  handler: async (ctx, a) => {
    const now = Date.now(), r = await authorizedSeat(ctx, a.seat, a.connection, now);
    if (!r || a.turn !== r.turn || r.speaker !== "guest" || r.nextAt > now) return false;
    if (!await advance(ctx, r, a.text, a.cue)) return false;
    if (!r.connection) await ctx.db.patch("stages", r._id, { connection: a.connection });
    return true;
  },
});
export const leave = internalMutation({
  args: grant, returns: v.boolean(),
  handler: async (ctx, a) => {
    const r = await authorizedSeat(ctx, a.seat, a.connection, Date.now());
    if (!r) return false;
    // A departed guest has no way to rejoin this seat. Stop both speakers.
    await archive(ctx, r);
    return true;
  },
});
export const expire = internalMutation({
  args: {}, returns: v.null(),
  handler: async ctx => {
    const now = Date.now();
    const rooms = await ctx.db.query("stages").withIndex("by_expires", q => q.lte("expires", now)).take(100);
    for (const r of rooms) await archive(ctx, r);
    const expired = await ctx.db.query("replays").withIndex("by_expires", q => q.lte("expires", now)).take(100);
    for (const r of expired) await ctx.db.delete("replays", r._id);
    return null;
  },
});
