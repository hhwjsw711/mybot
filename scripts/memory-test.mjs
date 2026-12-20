// Run against an isolated local Convex instance. This creates and erases only its own guests.
import assert from "node:assert/strict";
const origin = new URL(process.argv[2] || "http://127.0.0.1:3377").origin;
assert.equal(new URL(origin).hostname, "127.0.0.1");
function session() {
  let cookie = "", revision = -1;
  return async (op, values = {}, status = 200, from = origin) => {
    const res = await fetch(origin + "/api/memory", {
      method: "POST", headers: { Origin: from, "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ op, revision, ...values }),
    });
    const result = await res.json();
    assert.equal(res.status, status, op + " " + result?.error);
    assert.match(res.headers.get("cache-control"), /no-store/);
    if (res.ok && result) revision = result.revision;
    const c = res.headers.get("set-cookie");
    if (c && op !== "erase") {
      assert.match(c, /^__Host-avatar=.+; Path=\/; Secure; HttpOnly; SameSite=Lax/);
      cookie = c.split(";")[0];
    }
    return result;
  };
}
const a = session(), b = session();
await a("read", {}, 401);
await a("open", {}, 403, "https://example.org");
await a("open"); await b("open");
const agent = await a("profile", { name: "Scout", face: "alloy" });
const other = await b("profile", { name: "Scout", face: "alloy" });
assert.notEqual(agent.active, other.active);
const profile = agent.active;
await b("select", { id: profile }, 400);
await b("drop", { id: profile }, 400);
await b("add", { text: "Keep this", profile }, 400);
await a("add", { text: "Use English", profile: "" });
const { facts } = await a("add", { text: "Call me W", profile });
assert.equal(facts.length, 2);
assert.equal((await a("add", { text: "Call me W", profile })).facts.length, 2);
const id = facts[0].id;
await b("edit", { id, text: "No" }, 400);
await b("remove", { id }, 400);
assert.equal((await b("read")).facts.length, 0);
await a("edit", { id, text: "Call me Wayne" });
assert.equal((await a("read")).facts[0].text, "Call me Wayne");
await a("edit", { id, text: "Old draft", revision: 0 }, 409);
assert.equal((await a("recall", { enabled: false })).enabled, false);
assert.equal((await a("drop", { id: profile })).facts[0].text, "Use English");
assert.equal((await a("read")).facts.length, 1);
await a("remove", { id: facts[1].id });
assert.equal((await a("read")).facts.length, 0);
await a("erase"); await a("read", {}, 401);
assert.equal((await b("read")).profiles.length, 1);
await b("erase");
console.log("Passed: secure cookie, origin, guest isolation, profiles, stale edits, recall, cascade, erasure.");
