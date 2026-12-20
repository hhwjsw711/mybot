// Run against Vite preview. Capture the join request locally without opening a mic or contacting a room.
import { execFileSync } from "node:child_process";

const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], { encoding: "utf8" }).trim();
const base = new URL(process.argv[2] ?? "http://127.0.0.1:4173/");
const tab = bear("open", new URL("voice-licenses.txt", base).href, "--id");

async function verify() {
  const expect = (value, message) => { if (!value) throw Error(message); };
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const frame = document.createElement("iframe");
  frame.width = 320; frame.height = 568; frame.src = "/voice-licenses.txt";
  document.body.replaceChildren(frame);
  await new Promise(resolve => frame.onload = resolve);
  const w = frame.contentWindow, doc = w.document, q = id => doc.getElementById(id);
  const html = await (await fetch("/")).text();
  doc.open();
  w.history.replaceState(null, "", "/?call=preview&style=feelings");
  doc.write(html.replace("<head>", `<head><script>
    window.media = 0; window.requests = [];
    navigator.mediaDevices.getUserMedia = async () => { window.media++; throw Error("blocked"); };
    const realFetch = window.fetch;
    window.fetch = (url, opts) => {
      if (!String(url).startsWith("/api/call/")) return realFetch(url, opts);
      window.requests.push(JSON.parse(opts.body));
      return Promise.resolve(Response.json({ok:false,error:"ended"}));
    };
  <\/script>`));
  doc.close();
  for (let i = 0; i < 100 && !w.broskiCall; i++) await wait(50);
  const card = q("calljoin"), picker = q("calljoin-style"), preview = q("calljoin-preview");
  expect(!card.hidden && picker.length === 10 && [...picker.options].some(o => o.value === "sila"), "Missing invite or avatar options");
  const images = new Set();
  for (let i = 0; i < picker.length; i++) {
    await wait(490);
    expect(w.broski.styleId === picker.value, "Wrong preview style");
    // Portrait assets can take longer to arrive on a cold connection.
    const hasPortrait = () => {
      const pixels = preview.getContext("2d").getImageData(0, 0, preview.width, preview.height).data;
      return new Set(new Uint32Array(pixels.buffer)).size > 40;
    };
    for (let retry = 0; retry < 80 && !hasPortrait(); retry++) await wait(100);
    expect(hasPortrait(), "Blank " + picker.value);
    images.add(preview.toDataURL());
    q("calljoin-next").click();
  }
  expect(images.size === 10 && picker.value === "feelings", "Styles did not wrap");
  q("calljoin-prev").click();
  expect(picker.value === "clay", "Previous avatar");
  q("calljoin-mode-duo").click();
  expect(w.broskiDuo.state().active, "Duo preview");
  for (const [width, height] of [[320,568],[390,844],[667,320],[1280,800]]) {
    frame.width = width; frame.height = height; await wait(120);
    const box = card.getBoundingClientRect();
    expect(box.top >= 0 && box.bottom <= height && card.scrollWidth <= card.clientWidth, "Overflow at " + width);
    card.scrollTop = card.scrollHeight;
    expect(q("calljoin-go").getBoundingClientRect().bottom <= height, "Cannot reach Join call");
  }
  q("calljoin-cancel").click();
  expect(card.hidden && !w.broski.onInviteFrame && !w.broskiDuo.state().active, "Cancel did not release preview");
  q("call-code-in").value = "guestroom";
  q("call-join-btn").click();
  expect(!card.hidden && q("calljoin-code").textContent === "guestroom", "Room code skipped preview");
  picker.value = "lumi"; picker.dispatchEvent(new w.Event("change"));
  expect(!w.media && !w.requests.length && w.broskiCall.state().phase === "idle", "Joined too early");
  q("calljoin-go").click();
  for (let i = 0; i < 50 && !w.requests.length; i++) await wait(40);
  expect(card.hidden && !w.broski.onInviteFrame && w.requests.length === 1 && w.requests[0].roomId === "guestroom" &&
    new URLSearchParams(w.requests[0].look).get("style") === "lumi", "Wrong join payload");
  return "10 distinct previews, 4 layouts, arrows, Duo, cancel, code entry, privacy and Lumi join payload passed";
}
try {
  // Keep each BrowserBear call below its timeout even on a cold cache.
  bear("eval", tab, `window.previewResult = null; (${verify})().then(
    value => window.previewResult = { value },
    error => window.previewResult = { error: String(error) }
  ); true`);
  let result;
  for (let i = 0; i < 120 && !result; i++) {
    await new Promise(resolve => setTimeout(resolve, 500));
    result = JSON.parse(bear("eval", tab, "JSON.stringify(window.previewResult)"));
  }
  if (!result?.value) throw Error(result?.error ?? "Preview verification timed out");
  console.log(result.value);
} finally {
  bear("close", tab);
}
