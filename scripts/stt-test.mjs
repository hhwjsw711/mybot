// Validate the actual Convex action against in-memory limits and a stubbed provider.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { wav } from "../src/conversation.ts";

const origin = "https://avatar-test.convex.site";
process.env.CONVEX_SITE_URL = origin;
const result = await build({ entryPoints:["convex/http.ts"], bundle:true, platform:"node", format:"esm", write:false });
const router = (await import("data:text/javascript;base64," + Buffer.from(result.outputFiles[0].text).toString("base64"))).default;
const handler = router.lookup("/api/stt","POST")[0]._handler;
const clip = wav(new Float32Array(16000));
let slot = {ok:true}, provider = 200, calls = 0, checks = 0, reservations = [];
const ctx = {
  async runMutation(_, args) { if ("client" in args) reservations.push(args); return slot; },
  async runQuery(_, {service}) { return service + " notice"; },
};
globalThis.fetch = async (url, opt) => {
  calls++;
  assert.equal(url, "https://api.elevenlabs.io/v1/speech-to-text");
  assert.equal(opt.headers["xi-api-key"],"fixture");
  assert.equal(opt.body.get("model_id"),"scribe_v2");
  assert.equal(opt.body.get("file").type,"audio/wav");
  return Response.json({text:"  example  ",words:["private"]},{status:provider});
};
async function check(status, body=clip, headers={}) {
  const res = await handler(ctx,new Request(origin+"/api/stt", {method:"POST",body,headers:{origin,"content-type":"audio/wav",...headers}}));
  assert.equal(res.status,status);
  assert.equal(res.headers.get("cache-control"),"no-store");
  checks++;
  return res;
}
delete process.env.ELEVENLABS_API_KEY;
await check(503);
process.env.ELEVENLABS_API_KEY="fixture";
for(const flag of ["STT_DISABLED","TTS_DISABLED"]) {
  process.env[flag]="1"; await check(503); delete process.env[flag];
}
await check(403,clip,{origin:"https://elsewhere.invalid"});
await check(415,clip,{"content-type":"audio/mpeg"});
await check(413,clip,{"content-length":"960045"});
await check(413,new ArrayBuffer(960046));
await check(400,wav(new Float32Array(2700)));
for(const pos of [0,4,8,12,16,20,22,24,28,32,34,36,40]){
  const broken=clip.slice(0);
  new Uint8Array(broken)[pos] ^= 1;
  await check(400,broken);
}
assert.equal(reservations.length,0);
slot = {ok:false,reason:"rate",retryAfter:29};
assert.equal((await check(429)).headers.get("retry-after"),"29");
assert.equal(calls,0);
slot = {ok:true};
assert.deepEqual(await (await check(200)).json(),{text:"example"});
assert.equal(reservations.at(-1).chars,2);
assert.equal(reservations.at(-1).speechInput,true);
const max = wav(new Float32Array(31*16000));
assert.equal(max.byteLength,960044);
await check(200,max);
assert.equal(reservations.at(-1).chars,30);
provider = 401;
assert.deepEqual(await (await check(503)).json(),{error:"access", message:"elevenlabs notice", retryAfter:60});
provider = 429;
assert.equal((await (await check(429)).json()).message,"elevenlabs notice");
provider = 500;
assert.deepEqual(await (await check(502)).json(),{error:"transcription"});
console.log(checks,"STT route cases passed, including provider errors, WAV format, limits and switches");
