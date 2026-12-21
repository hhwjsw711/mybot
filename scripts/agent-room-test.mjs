// Integration check for an isolated, loopback-only Convex backend. No paid services.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { ConvexHttpClient } from "convex/browser";
import { internal } from "../convex/_generated/api.js";
import { setTimeout as wait } from "node:timers/promises";

const origin = "http://127.0.0.1:3377";
const admin = new ConvexHttpClient("http://127.0.0.1:3376");
assert(process.env.CONVEX_SELF_HOSTED_ADMIN_KEY);
admin.setAdminAuth(process.env.CONVEX_SELF_HOSTED_ADMIN_KEY);
const post = async (path, body, cookie = "", status = 200) => {
  const res = await fetch(origin + path, { method: "POST", headers: { Origin: origin, Cookie: cookie,
    "Content-Type": "application/json" }, body: JSON.stringify(body) });
  assert.equal(res.status, status, body.op + " returned " + res.status);
  return res;
};
const open = await post("/api/memory", { op: "open" });
const cookie = open.headers.get("set-cookie").split(";")[0];
const key = createHash("sha256").update(cookie.split("=")[1]).digest("hex");
const mem = async (op, revision, fields = {}) => (await post("/api/memory", { op, revision, ...fields }, cookie)).json();
const recall = () => admin.query(internal.memory.recall, { key, now: Date.now() });
const first = await mem("profile", 0, { name: "Scout", face: "alloy" });
await mem("add", 1, { text: "Private test preference", profile: first.active });
assert.equal((await recall()).facts.length, 1);
await mem("select", 2, { id: "" });
assert.equal((await recall()).facts.length, 0);
await mem("recall", 3, { enabled: false });
assert.equal(await recall(), null);
await mem("recall", 4, { enabled: true });
await mem("select", 5, { id: first.active });
console.log("Private context follows profile selection and pause.");
let id;
const call = async (op, args = {}, session = cookie, status = 200) =>
  (await post("/api/stage", { op, id, ...args }, session, status)).json();
const room = { name: "Scout", face: "auto", topic: "How does a camera work?", mode: "demo" };
for (const minutes of [null, 0, 2, "5", 5.5, 6, 10]) await call("create", { ...room, minutes }, cookie, 400);
const initial = await call("create", { ...room, saveReplay: true });
assert(initial.replayId && initial.replayId !== initial.id);
id = initial.id;
assert.equal(initial.expires - initial.serverNow, 180000);
assert.equal(await admin.query(internal.rooms.read, { id, key, now: initial.expires }), null);
console.log("Three-minute default, invalid lengths and exact deadline passed.");
await call("pause", {}, "", 403);
await call("end", {}, "", 403);
await call("jump", { text: "Unapproved" }, "", 403);
await call("step", { turn: 0 }, "", 409);
await call("ask", { text: "Can you tell me more?" }, "");
assert.deepEqual((await call("read", {}, "")).questions, []);
assert.equal((await call("read")).questions.length, 1);
assert(await admin.mutation(internal.rooms.claim, { id, key, turn: 0 }));
await call("pause");
assert.equal(await admin.mutation(internal.rooms.finish, { id, key, turn: 0, text: "Late answer" }), false);
await call("jump", { text: "Can you tell me more?" });
await call("step", { turn: 2 });
await call("step", { turn: 2 }, cookie, 409);
await wait(2350);
await call("step", { turn: 3 });
const transcript = await call("read", {}, "");
assert.deepEqual(transcript.lines.map(l => [l.by, l.audience]), [["human", true], ["mina", true], ["guest", true]]);
assert.equal(transcript.audience, 0);
assert.equal(transcript.host, false);
assert(!JSON.stringify(transcript).includes("Private test preference"));
assert(!transcript.replayId);
const replay = () => call("replay", { id: initial.replayId }, "");
assert.equal(await replay(), "live");
assert.equal((await admin.query(internal.rooms.replay, { id: initial.replayId, now: initial.expires })).lines.length, 3);
await call("end");
const saved = await replay();
assert.deepEqual(saved.lines, transcript.lines);
assert.deepEqual(Object.keys(saved).sort(), ["expires", "face", "lines", "name", "topic"]);
assert.equal(await call("replay", {}, ""), null);
assert.equal(await admin.query(internal.rooms.replay, { id: initial.replayId, now: saved.expires }), null);
console.log("Replay isolation, live guard, expiry and closed playback passed.");
assert.equal(await call("read"), null);
console.log("Watch permissions, moderation, stale replies, both fourth-wall turns and end passed.");
const form = async (path, fields) => {
  const res = await fetch(origin + path, { method: "POST", body: new URLSearchParams(fields) });
  return res.json();
};
const device = await form("/mcp/oauth/device", { client_id: "mcp-agent", client_name: "Local check" });
assert(device.user_code && device.device_code);
const request = new URL(device.verification_uri_complete).searchParams.get("request");
await wait(3000);
const options = { ...room, mode: "external", minutes: 5, request, code: device.user_code };
await call("create", { ...options, code: "" }, cookie, 403);
const long = await call("create", options);
id = long.id;
assert.equal(long.expires - long.serverNow, 300000);
let token = await form("/mcp/oauth/token", { client_id: "mcp-agent", device_code: device.device_code,
  grant_type: "urn:ietf:params:oauth:grant-type:device_code" });
assert(token.access_token && !token.refresh_token);
assert.equal(token.expires_in, 300);
async function tool(name, args = {}) {
  const version = "2026-07-28";
  const res = await fetch(origin + "/mcp", { method: "POST", headers: {
    Authorization: "Bearer " + token.access_token, "Content-Type": "application/json",
    "MCP-Protocol-Version": version, "Mcp-Method": "tools/call", "Mcp-Name": name,
  }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args,
    _meta: { "io.modelcontextprotocol/protocolVersion": version, "io.modelcontextprotocol/clientCapabilities": {} } } }) });
  const { result, error } = await res.json();
  assert(!error && !result.isError, name + " failed " + error?.code);
  return result.structuredContent ?? JSON.parse(result.content[0].text);
}
for (let round = 0; round < 3; round++) {
  if (round === 1) await call("jump", { text: "Where is Kyoto?" });
  const { turn } = await call("read");
  assert(await admin.mutation(internal.rooms.claim, { id, key, turn }));
  assert(await admin.mutation(internal.rooms.finish, { id, key, turn, cue: "curious", text: "Tell me how light enters a camera." }));
  await wait(6100);
  const input = await tool("read_turn");
  assert(!JSON.stringify(input).includes("Private test preference"));
  assert(input.yourTurn);
  assert.equal(input.lines.at(-1).cue, "curious");
  assert.equal(input.viewerQuestion, round === 1 ? "Where is Kyoto?" : "");
  assert.equal(input.expires, long.expires);
  const args = { turn: input.turn, ...(round === 0 ? {} : { cue: "nod" }), text: "Light enters through the lens." };
  const accepted = await tool("submit_reply", args);
  assert.equal(accepted.result ?? accepted, true);
  const visible = (await call("read", {}, "")).lines.at(-1);
  assert.equal(visible.text, args.text);
  assert.equal(visible.cue, args.cue);
  const replay = await tool("submit_reply", args);
  assert.equal(replay.result ?? replay, false);
  await wait(6100);
}
const seventh = await call("read");
assert.equal(seventh.lines.filter(l => l.by !== "human").length, 6);
assert(await admin.mutation(internal.rooms.claim, { id, key, turn: seventh.turn }));
assert(await admin.mutation(internal.rooms.finish, { id, key, turn: seventh.turn, text: "What else would you try?" }));
await call("pause");
assert.equal((await call("read")).expires, long.expires);
assert.equal((await call("read")).lines.filter(l => l.by !== "human").length, 7);
console.log("Five-minute room passed seven replies. Pausing preserved its deadline.");
await call("end");
const closed = await tool("read_turn");
assert(!closed || closed.result === null);
const again = await form("/mcp/oauth/device", { client_id: "mcp-agent", client_name: "Second connection" });
const nextRequest = new URL(again.verification_uri_complete).searchParams.get("request");
const short = await call("create", { ...options, minutes: 1, request: nextRequest, code: again.user_code });
id = short.id;
assert.equal(short.expires - short.serverNow, 60000);
const stale = await tool("read_turn");
assert(!stale || stale.result === null);
token = await form("/mcp/oauth/token", { client_id: "mcp-agent", device_code: again.device_code,
  grant_type: "urn:ietf:params:oauth:grant-type:device_code" });
const left = await tool("leave_room");
assert.equal(left.result ?? left, true);
assert.equal(await call("read"), null);
await call("resume", {}, cookie, 403);
console.log("New room rejects previous seat. Departed agent closes room and blocks resume.");
await wait(5100);
const five = await call("create", { ...room, minutes: 5 });
assert(!five.replayId);
assert.equal(five.expires - five.serverNow, 300000);
await mem("erase", 6);
assert.equal(await call("read", { id: five.id }), null);
console.log("Official MCP device approval, three exchanges, duplicate rejection and access revocation passed.");
