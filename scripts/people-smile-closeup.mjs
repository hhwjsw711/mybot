// Node 24. Saves matched People smile close-ups from a local dev or preview server.
//   node scripts/people-smile-closeup.mjs <port|url> <out dir> [--size=700] [view ...]
// Each view holds a mood the way the app poses it, so two builds can be compared.
import { captureAll } from "./people-eye-closeup.mjs";
import { defaultPerson, portraits } from "../src/person-params.ts";

const look = (name, extra) => ({ ...defaultPerson(), ...portraits[name], ...extra });
const mouth = { zoom: 6, mouth: 62 }, face = { zoom: 2.4, eye: 0 };
const faces = ["Mei", "Sam", "Zuri", "Hana"];
export const views = {
  ...Object.fromEntries(faces.map(n => [n.toLowerCase() + "-smile", { person: look(n), mood: "delighted", ...mouth }])),
  "mei-closed": { person: look("Mei", { smile: 0 }), mood: "delighted", ...mouth },
  "mei-broad": { person: look("Mei", { smile: 2 }), mood: "delighted", ...mouth },
  "mei-rest": { person: look("Mei"), ...mouth },
  "mei-warm": { person: look("Mei"), mood: "warm", ...mouth },
  ...Object.fromEntries(faces.flatMap(n => [["soft", "softSmile"], ["smirk", "smirk"]].map(([k, mood]) =>
    [n.toLowerCase() + "-" + k, { person: look(n), mood, ...mouth }]))),
  "mei-soft-face": { person: look("Mei"), mood: "softSmile", ...face },
  "mei-smirk-face": { person: look("Mei"), mood: "smirk", ...face },
  "sam-smirk-face": { person: look("Sam"), mood: "smirk", ...face },
  "zuri-smirk-face": { person: look("Zuri"), mood: "smirk", ...face },
  "nola-broad": { person: look("Nola", { smile: 2 }), mood: "delighted", ...mouth },
  "darius-smile": { person: look("Darius"), mood: "delighted", ...mouth },
  "old-smile": { person: look("Mei", { age: 90 }), mood: "delighted", ...mouth },
  "soft-side": { person: look("Mei"), mood: "softSmile", ...mouth, yaw: .6 },
  "smirk-side": { person: look("Mei"), mood: "smirk", ...mouth, yaw: -.6 },
  "alloy-smile": { alloy: true, mood: "delighted", ...mouth },
  "mei-smile-side": { person: look("Mei"), mood: "delighted", ...mouth, yaw: .6 },
  "mei-smile-face": { person: look("Mei"), mood: "delighted", ...face },
  "sam-smile-face": { person: look("Sam"), mood: "delighted", ...face },
  "zuri-smile-face": { person: look("Zuri"), mood: "delighted", ...face },
};

if (import.meta.url === new URL(process.argv[1], "file://").href) {
  const [base = "5173", out = "smile-closeups", ...rest] = process.argv.slice(2);
  const only = rest.filter(arg => !arg.startsWith("--"));
  const size = Number(rest.find(arg => arg.startsWith("--size="))?.slice(7)) || 700;
  await captureAll(new URL("/?style=person", /^\d+$/.test(base) ? "http://127.0.0.1:" + base : base), out,
    Object.fromEntries(Object.entries(views).filter(([name]) => !only.length || only.includes(name))), size);
}
