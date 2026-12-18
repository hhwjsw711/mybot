// Run with Node 24. No network or account required.
import assert from "node:assert/strict";
import { answerWeb, dailyBudget, formatAnswer, GATEWAY, lookup, searchHits, webQuery, webReserve } from "../convex/search.ts";

for (const text of ["Can you access the internet?", "Can you search the web?", "What did I tell you today?", "I had a really hard day.", "Look up", "How are you today?", "What is my current mood?", "How do you feel?", "What is a star?"]) {
  assert.equal(webQuery(text), null, text);
}
for (const text of ["I heard the news.", "What did I tell you about the news?"]) assert.equal(webQuery(text), null, text);
for (const text of ["Weather in Tokyo", "What's the latest news?", "What's the news?", "Tell me the news", "Who won last night?", "What is the price of gold?", "Hey Avatar, tell me today's forecast", "Search the web for live scores"]) {
  assert.equal(webQuery(text)?.kind, "current", text);
}
for (const prefix of ["Search for", "Please look up", "Can you search online for", "Google", "Hey Avatar, check the web for"]) {
  assert.deepEqual(webQuery(prefix + " moons of Mars"), { kind: "lookup", query: "moons of Mars" });
}
assert.equal(dailyBudget(undefined), 100);
assert.equal(dailyBudget("4"), 40);
const day = "2026-12-18";
const initial = webReserve("lookup", day);
const fallback = webReserve("current", day, day);
assert.equal(initial, 1);
assert.equal(fallback, 9);
assert.equal(initial + fallback, dailyBudget("1"));
assert.equal(webReserve("current", day), 10);
assert.equal(webReserve("current", "2026-12-19", day), 10);
for (const value of ["0", "-1", "1.5", "", "NaN", "5c", "999999"]) assert.equal(dailyBudget(value), 0);
const mars = { title: "Mars", url: "https://science.nasa.gov/mars/", description: "  Has two  moons. " };
const other = { title: "Planets", url: "https://www.esa.int/", description: "A planet." };
for (const url of ["javascript:alert(1)", "data:text/html,a", "http://news.org", "https://user@example.org", "https://x.local", "https://127.0.0.1", "https://[::1]", "https://news.org:8443/"]) {
  assert.deepEqual(searchHits([{ ...mars, url }]), []);
}
const hits = searchHits([null, {}, mars, mars, other, { ...other, description: false }]);
assert.equal(hits.length, 2);
assert.equal(hits[0].description, "Has two moons.");
assert.deepEqual(formatAnswer("**Two moons** [2, 3][2].", [null, ...hits], "test"), {
  reply: "Two moons.", sources: hits.map(({ title, url }) => ({ title, url })), model: "test",
});
assert.equal(formatAnswer("Fact A [1]. Fact B [2].", [mars, { url: "javascript:alert(1)" }], "test"), null);
for (const reply of ["No evidence", "Unknown [9]", "Fact A [1]. Fact B [99].", "Fact [1, 0]", "https://fake.org [1]", "[1]", "See [site](http://fake.org) [1]"]) {
  assert.equal(formatAnswer(reply, hits, "test"), null);
}
const realFetch = globalThis.fetch;
const signal = new AbortController().signal;
try {
  const requests = [];
  globalThis.fetch = async (url, options) => {
    const body = JSON.parse(options.body);
    requests.push(body);
    assert.equal(options.signal, signal);
    if (url === "https://api.firecrawl.dev/v2/search") {
      assert.equal(options.headers.authorization, undefined);
      assert.equal(body.query, "Mars");
      return Response.json({ data: { web: [mars] } });
    }
    assert.equal(url, GATEWAY);
    assert.equal(body.max_tokens, 140);
    assert.equal(body.messages.length, 2);
    return Response.json({ choices: [{ message: { content: "Two moons.[1]", annotations: [] } }], citations: [other.url] });
  };
  const result = await lookup("Mars", signal);
  assert.equal((await answerWeb("test", "Mars", result, signal)).sources[0].url, mars.url);
  assert.equal((await answerWeb("test", "Mars", null, signal)).sources[0].url, other.url);
  assert.equal(requests[1].provider.max_price.request, 0);
  assert.equal(requests[2].provider.max_price.request, 0.005);
  assert.equal(requests[2].web_search_options.search_context_size, "low");
  assert.equal(await answerWeb("test", "x".repeat(2501), null, signal), null);
  assert.equal(requests.length, 3);
  globalThis.fetch = async () => new Response("", { status: 429 });
  assert.deepEqual(await lookup("Mars", signal), []);
  assert.equal(await answerWeb("test", "Mars", null, signal), null);
} finally { globalThis.fetch = realFetch; }
console.log("Search routing, caps, source validation, speech cleanup and provider requests passed.");
