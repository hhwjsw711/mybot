// Exercise the real HTTP handlers without sending prompts or audio to providers.
import assert from "node:assert/strict";
import { build } from "esbuild";

const origin = "https://avatar-test.convex.site";
process.env.CONVEX_SITE_URL = origin;
process.env.ELEVENLABS_API_KEY = crypto.randomUUID();
const bundle = await build({ entryPoints: ["convex/http.ts"], bundle: true, platform: "node", format: "esm", write: false });
const router = (await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].text).toString("base64"))).default;
const calls = [];
let slot = { ok: true, hitId: "local", day: "2026-12-21", searchEnabled: true };
const ctx = {
  async runMutation(_, args) { calls.push(args); return slot; },
  async runQuery(_, { service }) { return service + " notice"; },
};
const post = async (path, from = origin) => {
  calls.length = 0;
  const body = path === "tts" ? { text: "Hello" } : { messages: [{ role: "user", text: "Tell me a joke" }] };
  return router.lookup("/api/" + path, "POST")[0]._handler(ctx, new Request(origin + "/api/" + path, {
    method: "POST", headers: { origin: from, "content-type": "application/json" }, body: JSON.stringify(body),
  }));
};
assert.equal((await post("view", "https://other.invalid")).status, 403);
assert.equal(calls.length, 0);
assert.equal((await post("view")).status, 204);
assert.deepEqual(calls, [{}]);

const original = globalThis.fetch;
globalThis.Convex = { asyncSyscall: async () => JSON.stringify("") };
try {
  for (const [path, service] of [["tts","elevenlabs"], ["chat","gemini"]]) {
    for (const [status, kind] of [[429,"rate"], [402,"quota"], [401,"quota"], [403,"access"]]) {
      globalThis.fetch = async () => Response.json({detail:{status: status === 401 ? "quota_exceeded" : "private"}}, {status});
      const response = await post(path);
      assert.equal(response.status, status === 403 ? 503 : 429);
      const data = await response.json();
      assert.equal(data.message, service + " notice");
      assert.equal(data.error, kind);
      assert(!JSON.stringify(data).includes("private"));
      assert.deepEqual(calls.filter(c => c.refusal), [{ refusal: { service, kind } }]);
      assert.equal(calls.filter(c => c.hitId).length, 1);
    }
    let attempt = 0;
    globalThis.fetch = async () => ++attempt === 1 ? new Response(null, { status: 429 })
      : Response.json({ choices: [{ message: { content: "Success" } }] });
    assert.equal((await post(path)).status, 200);
    assert.equal(calls.length, 1);
    const initial = slot;
    for (const reason of ["daily", "client_daily", "rate"]) {
      slot = { ok: false, reason, retryAfter: 13 };
      const response = await post(path);
      assert.equal(response.status, 429);
      const data = await response.json();
      assert.equal(data.message === service + " notice", reason === "daily");
      if (reason === "rate") assert.match(data.message, /13 seconds/);
      assert.equal(calls.length, 1);
    }
    slot = initial;
  }
} finally {
  globalThis.fetch = original;
  delete globalThis.Convex;
}
console.log("Page loads, provider limits, refunds, fallback recovery, personal and shared notices passed.");
