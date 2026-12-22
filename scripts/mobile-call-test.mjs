// Run two local peers through BrowserBear without using the camera, mic or system clipboard.
import { execFileSync } from "node:child_process";
const bear = (...args) => execFileSync("browserbear", [...args, "--profile", "agent"], { encoding: "utf8" }).trim();
const url = new URL(process.argv[2] ?? "http://127.0.0.1:5173/");
const tab = bear("open", new URL("/docs.html", url).href, "--id");

async function verify() {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const check = (ok, reason) => { if (!ok) throw Error(reason); };
  const until = async (ready, reason) => {
    for (let i = 0; i < 120 && !ready(); i++) await wait(50);
    check(ready(), reason);
  };
  document.body.replaceChildren();
  async function peer(width) {
    const frame = document.createElement("iframe");
    frame.width = width;
    frame.height = 560;
    frame.src = "/?style=feelings";
    document.body.append(frame);
    await until(() => frame.contentWindow.broskiCall, "Load app");
    const win = frame.contentWindow;
    win.navigator.mediaDevices.getUserMedia = async () => { throw new Error("No media"); };
    const doc = win.document;
    const get = id => doc.getElementById(id);
    function tap(id) {
      const button = get(id);
      const r = button.getBoundingClientRect();
      const target = doc.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      // A scripted click alone would miss the canvas intercepting the invite.
      check(button.contains(target) && r.left >= 0 && r.right <= win.innerWidth && r.bottom <= win.innerHeight, id + " unreachable");
      button.click();
    }
    return { frame, win, doc, get, tap, call: win.broskiCall };
  }

  const host = await peer(440), guest = await peer(320);
  const { call, win, doc, get, tap } = host;
  let copied;
  win.navigator.clipboard.writeText = async value => { copied = value; };
  const id = await call.startRoom({ local: true });
  const link = location.origin + "/?call=" + id;
  const invite = get("call-invite-copy");
  for (const duo of [false, true]) {
    call.setCallMode(duo);
    for (let i = 0; i < 2; i++) {
      tap("call-invite-copy");
      await wait(20);
      check(copied === link + (duo ? "&duo=1" : "") && invite.innerText === "Copied", "Wrong invite or feedback");
    }
  }
  await until(() => invite.innerText === "Copy call link to share", "Reset label");
  win.navigator.clipboard.writeText = async () => { throw new Error("Blocked"); };
  doc.execCommand = () => false;
  tap("call-invite-copy");
  await wait(20);
  const manual = doc.querySelector(".cb-manual");
  check(manual?.value === link + "&duo=1" && manual.selectionEnd === manual.value.length && !invite.dataset.copied, "Manual copy");
  tap("call-end");
  check(call.state().phase === "idle" && !win.location.search.includes("call=") && !manual.isConnected, "Cancel waiting call");

  for (const caller of [guest, host]) {
    const room = await call.startRoom({ local: true });
    await guest.call.joinRoom(room);
    await until(() => [host, guest].every(p => p.call.state().phase === "live"), "Connect peers");
    check(invite.hidden && !get("call-copy-ico").hidden, "Compact copy");
    for (const width of [320, 341, 375, 390, 440, 561, 844, 1024]) {
      host.frame.width = width;
      host.frame.height = width === 844 ? 390 : 560;
      await wait(30);
      const pill = get("call-pill");
      const end = get("call-end");
      const r = end.getBoundingClientRect();
      check(pill.scrollWidth <= pill.clientWidth && r.right <= width && end.contains(doc.elementFromPoint(r.x + 20, r.y + 20)), "Hangup at " + width);
      if (width <= 440) check(end.innerText === "End call" && r.height >= 44, "Mobile label and target");
    }
    host.frame.width = 390;
    tap("call-hide");
    tap("call-restore");
    caller.tap("call-end");
    await until(() => [host, guest].every(p => p.call.state().phase === "idle"), "Both peers hang up");
  }
  return "Call and Duo copy, retry, manual selection, waiting, hide/restore and two-way hangup passed across 8 widths";
}

try {
  console.log(bear("eval", tab, "(" + verify + ")()"));
} finally {
  bear("close", tab);
}
