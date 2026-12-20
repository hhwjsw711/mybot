// Exercise local rooms in Chrome without opening the real camera or microphone.
import { execFileSync } from "node:child_process";
const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], { encoding: "utf8" }).trim();
const url = new URL(process.argv[2] ?? "http://127.0.0.1:4173/");
url.search = "?call=local-preview";
const tab = bear("open", url.href, "--id");

async function verify() {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const check = (ok, label) => { if (!ok) throw Error(label); };
  const until = async (ready, label) => {
    for (let i = 0; i < 80 && !ready(); i++) await wait(25);
    check(ready(), label);
  };
  await until(() => window.broskiCall, "Call UI");
  const call = window.broskiCall, button = document.getElementById("call-face");
  const canvas = document.createElement("canvas");
  const timer = setInterval(() => canvas.getContext("2d").fillRect(0, 0, 20, 20), 40);
  window.__broskiStubLandmarker = { detectForVideo: () => ({ faceLandmarks: [] }) };
  let track, pending, deny = false, delay = false;
  navigator.mediaDevices.getUserMedia = async ({ video }) => {
    if (!video || deny) throw new DOMException("Blocked", "NotAllowedError");
    if (delay) await new Promise(resolve => { pending = resolve; });
    const stream = canvas.captureStream(25);
    track = stream.getVideoTracks()[0];
    return stream;
  };
  for (const duo of [false, true]) {
    for (const host of [false, true]) {
      if (host) await call.startRoom({ local: true, duo });
      else if (!duo) document.getElementById("calljoin-go").click();
      else await call.joinRoom("local-preview", { duo });
      await until(() => call.state().faceOn, "Tracking for host=" + host + " duo=" + duo);
      check(button.ariaPressed === "true", "Face toggle");
      button.click();
      check(!call.state().faceOn && track.readyState === "ended", "Turn off");
      button.click();
      await until(() => call.state().faceOn, "Turn back on");
      call.endCall();
      check(track.readyState === "ended", "Camera release");
    }
  }
  deny = true;
  await call.startRoom({ local: true });
  await until(() => button.ariaPressed === "false", "Permission denied");
  check(call.state().phase === "waiting" && !call.state().faceOn, "Voice fallback");
  call.endCall();
  deny = false; delay = true;
  await call.startRoom({ local: true });
  check(pending, "Permission pending");
  call.endCall();
  track = null;
  pending();
  await until(() => track?.readyState === "ended", "Late permission release");
  check(!call.state().faceOn, "Tracking after hangup");
  pending = null;
  const joining = call.joinRoom("local-cancel");
  await wait(20);
  call.endCall();
  check(!await joining && !pending && call.state().phase === "idle", "Cancelled join opened camera");
  clearInterval(timer);
  return "Call and Duo hosts and guests, toggle, denial and late camera release passed";
}
try {
  console.log(bear("eval", tab, "(" + verify + ")()"));
} finally {
  bear("close", tab);
}
