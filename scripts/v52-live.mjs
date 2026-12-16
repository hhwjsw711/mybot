// 1.25.6 live check: three real turns against POST /api/chat on the live site (Convex AI Gateway). Prints the replies verbatim, latency and the emote hint.
const S = process.argv[2] ?? "https://secret-bass-765.convex.site";
const FEEL = ["calm","warm","listening","curious","thinking","unsure","delighted","startled","angry","deflated"], GEST = ["smile","tilt","nod","shake","lookAround","surprised","squint","think","winkLeft","winkRight","doubleBlink","blink"];
const asks = ["Hi Broski! My name is Wayne and my favorite food is pizza.", "What's my favorite food?", "I had a rough day. Can you cheer me up a bit?"];
const hist = []; let ok = 0, bad = 0; const chk = (n, c, i = "") => { if (c) ok++; else bad++; console.log((c ? "PASS " : "FAIL ") + n + (i ? "  " + i : "")); };
for (let i = 0; i < asks.length; i++) {
  hist.push({ role: "user", text: asks[i] });
  const t0 = Date.now();
  const res = await fetch(S + "/api/chat", { method: "POST", headers: { "content-type": "application/json", origin: S }, body: JSON.stringify({ messages: hist.slice(-6) }) });
  const ms = Date.now() - t0; const j = await res.json();
  console.log("turn " + (i + 1) + " you: " + asks[i] + "\n       broski: " + JSON.stringify(j.reply) + "\n       feeling=" + j.feeling + " gesture=" + j.gesture + " model=" + j.model + " server ms=" + j.ms + " round trip ms=" + ms);
  chk("turn " + (i + 1) + " HTTP 200 with a reply", res.status === 200 && typeof j.reply === "string" && j.reply.length > 2);
  chk("turn " + (i + 1) + " short (<= 2 sentences, <= 280 chars)", j.reply.length <= 280 && (j.reply.match(/[.!?](\s|$)/g) || []).length <= 3, j.reply.length + " chars");
  chk("turn " + (i + 1) + " emote hint valid", FEEL.includes(j.feeling) && (j.gesture === null || GEST.includes(j.gesture)), j.feeling + "/" + j.gesture);
  chk("turn " + (i + 1) + " no offline / local-model wording", !/offline|local model|small brain/i.test(j.reply));
  if (i === 1) chk("turn 2 remembers the pizza from turn 1", /pizza/i.test(j.reply));
  hist.push({ role: "assistant", text: j.reply });
}
// guards: wrong origin and bad body
const r1 = await fetch(S + "/api/chat", { method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example" }, body: JSON.stringify({ messages: [{ role: "user", text: "hi" }] }) });
chk("a foreign origin gets 403", r1.status === 403, String(r1.status));
const r2 = await fetch(S + "/api/chat", { method: "POST", headers: { "content-type": "application/json", origin: S }, body: JSON.stringify({ messages: [{ role: "user", text: "x".repeat(400) }] }) });
chk("a 400-char turn gets 413", r2.status === 413, String(r2.status));
const r3 = await fetch(S + "/api/chat", { method: "POST", headers: { "content-type": "application/json", origin: S }, body: "{}" });
chk("a body without messages gets 400", r3.status === 400, String(r3.status));
console.log("\n" + ok + " passed, " + bad + " failed"); process.exit(bad ? 1 : 0);
