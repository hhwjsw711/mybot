// 1.9.0: type each sentence char by char and check the sequence of distinct moods.
import { analyze } from "../src/mood.ts";
const cases = [
  ["I think I'm happy but mad", ["Thinking", "Delighted", "Angry"]],
  ["I'm furious but happy", ["Furious", "Delighted"]],
  ["happy, sad, angry", ["Delighted", "Deflated", "Angry"]],
  ["a stern face", ["Stern"]],
  ["I am skeptical", ["Skeptical"]],
  ["I am scared", ["Afraid"]],
  ["I could scream!", ["Scream"]],
  ["not afraid", ["Calm"]],
  ["I'm not happy", ["Deflated"]],
  ["I am so angry right now!", ["Angry"]],
  ["I think I'm happy but ", ["Thinking", "Delighted"]],
  ["I love it, but I'm sad.", ["Warm", "Deflated"]],
  ["happy although tired", ["Delighted", "Deflated"]],
];
// mimic emote.ts moodFor: neutral never replaces the last strong mood
let fails = 0;
for (const [text, want] of cases) {
  const seq = []; let held = null;
  for (let i = 1; i <= text.length; i++) {
    const m = analyze(text.slice(0, i));
    let label = m.axis === "neutral" ? null : m.label;
    if (label === null) label = held;
    if (label) held = label;
    if (label && seq[seq.length - 1] !== label) seq.push(label);
  }
  const ok = JSON.stringify(seq) === JSON.stringify(want);
  if (!ok) fails++;
  console.log((ok ? "PASS " : "FAIL ") + JSON.stringify(text) + " -> " + seq.join(" > ") + (ok ? "" : "  (want " + want.join(" > ") + ")"));
}
// prefix skip: "Hell" on the way to "Hello"
console.log("prefix Hell ->", analyze("Hell").axis);
process.exit(fails ? 1 : 0);
