// Parses a phrase table with the real src/voicecmd.ts (bundled with esbuild). Run: node scripts/v42-phrases.mjs   Exit 1 on any miss.
import { build } from "esbuild";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
await build({ entryPoints: ["src/voicecmd.ts"], bundle: true, format: "esm", outfile: "/tmp/voicecmd.mjs", logLevel: "error" });
const { parseVoiceCommands } = await import("/tmp/voicecmd.mjs?" + Date.now());
const BG = [["headroom", "Headroom"], ["aurora", "Aurora"], ["halftone", "Halftone Pop"], ["cyc", "Studio Cyc"], ["contour", "Contour Field"], ["synth", "Synthwave Dusk"], ["riso", "Riso Paper"], ["warp", "Hyperspace"], ["mercury", "Liquid Mercury"], ["rain", "Rain"], ["clouds", "Clouds"], ["chroma", "Chroma Key"], ["pinkdither", "Pink Dither"]].map(([id, name]) => ({ id, name }));
// [phrase, expected key of the first command ("k:detail"), or "" when it must NOT be a command]
export const TABLE = [
  ["Hey Avatar, blink", "gesture:blink"], ["Smile, Avatar", "gesture:smile"],
  ["blink", "gesture:blink"], ["Broski, blink", "gesture:blink"], ["can you blink please", "gesture:blink"], ["double blink", "gesture:doubleBlink"], ["blink twice", "gesture:doubleBlink"],
  ["tilt your head", "gesture:tilt"], ["can you tilt", "gesture:tilt"], ["shake your head", "gesture:shake"], ["say no", "gesture:shake"], ["look around", "gesture:lookAround"], ["glance around the room", "gesture:lookAround"],
  ["be surprised", "feeling:startled"], ["look surprised", "feeling:startled"], ["gasp", "feeling:startled"], ["think", "feeling:thinking"], ["think about it", "feeling:thinking"], ["thinking face", "feeling:thinking"],
  ["wink", "gesture:winkRight"], ["give me a wink", "gesture:winkRight"], ["wink left", "gesture:winkLeft"], ["nod", "gesture:nod"], ["nod your head", "gesture:nod"], ["say yes", "gesture:nod"], ["squint", "gesture:squint"],
  ["smile", "gesture:smile"], ["can you smile", "gesture:smile"], ["hey Broski, smile for me", "gesture:smile"], ["give me a big smile", "gesture:smile"], ["grin", "gesture:smile"], ["show me a smile", "gesture:smile"],
  ["frown", "feeling:deflated"], ["make a sad face", "feeling:deflated"], ["be sad", "feeling:deflated"], ["pout", "feeling:deflated"],
  ["be happy", "feeling:delighted"], ["look happy", "feeling:delighted"], ["be mad", "feeling:angry"], ["look angry", "feeling:angry"], ["get angry", "feeling:angry"], ["make an angry face", "feeling:angry"],
  ["calm down", "feeling:calm"], ["be calm", "feeling:calm"], ["relax", "feeling:calm"], ["be warm", "feeling:warm"], ["feel curious", "feeling:curious"], ["look curious", "feeling:curious"],
  ["look confused", "feeling:unsure"], ["be unsure", "feeling:unsure"], ["be startled", "feeling:startled"], ["look scared", "feeling:afraid"], ["be deflated", "feeling:deflated"], ["be delighted", "feeling:delighted"], ["be excited", "feeling:delighted"],
  ["idle", "state:idle"], ["go idle", "state:idle"], ["loading", "state:loading"], ["show loading", "state:loading"], ["act like you're loading", "state:loading"], ["searching", "state:searching"], ["start searching", "state:searching"],
  ["thinking state", "state:thinking"], ["enter", "state:enter"], ["press enter", "state:enter"], ["listening", "state:listening"], ["listen to me", "state:listening"], ["go back to idle", "state:idle"], ["show the typing state", "state:typing"],
  ["look up", "look:0,0.9"], ["look down", "look:0,-0.9"], ["look left", "look:-0.9,0"], ["look right", "look:0.9,0"], ["Broski, look up", "look:0,0.9"], ["can you look to the left", "look:-0.9,0"], ["look up and to the right", "look:0.9,0.9"], ["look straight ahead", "look:0,0"], ["look at me", "look:0,0"], ["turn your head left", "look:-0.9,0"], ["glance up", "look:0,0.9"],
  ["close your eyes", "eyes:closed"], ["shut your eyes", "eyes:closed"], ["open your eyes", "eyes:open"], ["open eyes", "eyes:open"],
  ["mouth off", "mouth:off"], ["turn the mouth on", "mouth:on"], ["hide your mouth", "mouth:off"], ["show your mouth", "mouth:on"],
  ["go to sleep", "sleep:on"], ["wake up", "sleep:off"],
  ["switch to Gloss", "style:broski"], ["Emily style", "style:broski"], ["switch to Emily", "style:broski"], ["try Flat", "style:joystick"], ["use Visi", "style:visi"], ["switch to Visor", "style:visor"],
  ["switch to Alloy", "style:alloy"], ["use silver robot", "style:alloy"], ["switch to orb colour", "style:orb"],
  ["switch to Baymax", "style:baymax"], ["use bay max", "style:baymax"], ["switch to Big Hero 6", "style:baymax"],
  ["hug me", ""], ["wave", ""], ["give me a fist bump", ""],
  ["look stern", "feeling:stern"], ["get really angry", "feeling:furious"], ["be furious", "feeling:furious"],
  ["scream", "feeling:scream"], ["look skeptical", "feeling:skeptical"], ["look afraid", "feeling:afraid"],
  ["switch to orb", "style:orb"], ["change to clay", "style:clay"], ["go to feelings", "style:feelings"], ["blue glow style", "style:visi"], ["switch to Broski 3D", "style:broski"], ["use the joystick style", "style:joystick"], ["show me the orb", "style:orb"], ["change style", "style:next"],
  ["change background", "bg:next"], ["next background", "bg:next"], ["can you change the background", "bg:next"], ["background off", "bg:off"], ["turn the background on", "bg:on"], ["switch to aurora background", "bg:aurora"], ["change the background to contour field", "bg:contour"], ["show me hyperspace", "bg:warp"], ["pink dither background", "bg:pinkdither"], ["use the clouds background", "bg:clouds"],
  // must stay normal conversation
  ["hello", ""], ["how are you", ""], ["I'm so happy today", ""], ["I smile when I see you", ""], ["what's your name", ""], ["tell me a joke", ""], ["the weather is nice", ""], ["I think it's going to rain", ""], ["look up the weather in Paris", ""], ["what time is it", ""], ["thank you", ""], ["I'm done", ""], ["do you like pizza", ""], ["my name is Wayne", ""], ["good morning", ""], ["happy birthday", ""], ["that was really funny", ""], ["what does the orb do", ""], ["turn the volume up", ""],
];
function key(c) { return c.k + ":" + (c.k === "gesture" ? c.g : c.k === "feeling" ? c.f : c.k === "state" ? (c.s ?? "idle") : c.k === "look" ? c.x + "," + c.y : c.k === "eyes" ? (c.closed ? "closed" : "open") : c.k === "mouth" ? (c.on ? "on" : "off") : c.k === "sleep" ? (c.on ? "on" : "off") : c.k === "style" ? c.id : c.k === "bg" ? (c.op === "name" ? c.name : c.op) : ""); }
let bad = 0;
for (const [p, want] of TABLE) {
  const r = parseVoiceCommands(p, BG); const got = r.cmds.length ? key(r.cmds[0]) : "";
  if (got !== want) { bad++; console.log("MISS  " + JSON.stringify(p) + "  want " + (want || "(none)") + "  got " + (got || "(none)") + (r.rest ? "  rest=" + r.rest : "")); }
}
const multi = parseVoiceCommands("smile and look up, then close your eyes", BG).cmds.map(key).join(" | ");
const mixed = parseVoiceCommands("wink and tell me a joke", BG);
assert.deepEqual(parseVoiceCommands("switch to Baymax and wave then give me a fist bump and hug me", BG).cmds.map(key),
  ["style:baymax", "gesture:wave", "gesture:fistBump", "gesture:hug"]);
assert.deepEqual(parseVoiceCommands("wave hello", BG, "baymax").cmds.map(key), ["gesture:wave"]);
assert.deepEqual(parseVoiceCommands("Hey Bay Max give me a fist bump", BG, "baymax").cmds.map(key), ["gesture:fistBump"]);
assert.deepEqual(parseVoiceCommands("Baymax, give me a hug", BG, "baymax"), { cmds:[{ k:"gesture",g:"hug",label:"Hug" }], rest:"" });
assert.equal(parseVoiceCommands("Baymax what do you think", BG, "baymax").rest, "Baymax what do you think");
assert.equal(parseVoiceCommands("switch to Clay and hug me", BG, "baymax").rest, "hug me");
console.log("multi:", multi, "| mixed rest:", mixed.rest, "| cmds:", mixed.cmds.map(key).join());
console.log(bad ? bad + " misses of " + TABLE.length : "all " + TABLE.length + " phrases ok");
process.exit(bad ? 1 : 0);
