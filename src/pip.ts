// 1.25.4 Picture-in-picture (Wayne, pt62u): pop Broski out into a small floating window, and make that window full screen.
// Chrome and Edge on desktop: Document Picture-in-Picture. The live stage (the WebGL canvas and the background canvas) moves into the PiP window, so
// Broski keeps animating and talking there. The render loop is handed to the PiP window's requestAnimationFrame (the opener tab may be hidden).
// Safari, iOS and others: the frames are copied each time one is drawn into a small 2D canvas (background plus avatar, so transparency does not go black),
// captured with captureStream(30) into a muted video and sent to the browser's video picture-in-picture. That one is video only, with no controls.
// The buttons hide themselves when neither path exists. P toggles it. Chat voice, captions and emotes keep running in the tab.
import { toast } from "./modes";
import type { BroskiScene } from "./engine";

type PipMode = "doc" | "video" | null;
interface DocPipApi { requestWindow(o?: { width?: number; height?: number }): Promise<Window> }
type PipVideo = HTMLVideoElement & { webkitSetPresentationMode?: (m: string) => void; webkitPresentationMode?: string };
export interface PipDebug {
  support(): PipMode; mode(): PipMode; open(): Promise<void>; close(): void; toggle(): Promise<void>; fullscreen(): Promise<string>;
  win(): Window | null; video(): HTMLVideoElement | null; refresh(): void;
}

function videoPossible(): boolean {
  if (typeof (HTMLCanvasElement.prototype as { captureStream?: unknown }).captureStream !== "function") return false;
  const vp = HTMLVideoElement.prototype as unknown as { requestPictureInPicture?: unknown; webkitSetPresentationMode?: unknown };
  return (!!document.pictureInPictureEnabled && typeof vp.requestPictureInPicture === "function") || typeof vp.webkitSetPresentationMode === "function";
}
export function detectPip(): PipMode {
  const dp = (window as unknown as { documentPictureInPicture?: DocPipApi }).documentPictureInPicture;
  if (dp && typeof dp.requestWindow === "function") return "doc";
  if (typeof HTMLCanvasElement === "undefined" || typeof (HTMLCanvasElement.prototype as { captureStream?: unknown }).captureStream !== "function") return null;
  const vp = HTMLVideoElement.prototype as unknown as { requestPictureInPicture?: unknown; webkitSetPresentationMode?: unknown };
  if (document.pictureInPictureEnabled && typeof vp.requestPictureInPicture === "function") return "video";
  if (typeof vp.webkitSetPresentationMode === "function") return "video";
  return null;
}

const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><rect x="11.5" y="11" width="7" height="5" rx="1.4" fill="currentColor"/></svg>';
const PIP_CSS = "html,body{margin:0;height:100%;overflow:hidden}body{font:600 13px/1 system-ui,-apple-system,Segoe UI,sans-serif;color:#fff}" +
  "#pip-ctl{position:fixed;left:50%;bottom:10px;transform:translateX(-50%) translateY(6px);display:flex;gap:6px;opacity:0;pointer-events:none;transition:opacity 160ms ease-out,transform 160ms ease-out;z-index:5}" +
  "body:hover #pip-ctl,#pip-ctl:focus-within,#pip-ctl.show{opacity:1;pointer-events:auto;transform:translateX(-50%)}" +
  "#pip-ctl button{display:inline-flex;align-items:center;gap:7px;min-height:40px;padding:0 14px 0 11px;border:1px solid rgba(255,255,255,.2);border-radius:999px;color:#fff;font:inherit;cursor:pointer;white-space:nowrap;" +
  "background:rgba(20,20,24,.58);-webkit-backdrop-filter:blur(14px) saturate(1.4);backdrop-filter:blur(14px) saturate(1.4);box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 6px 18px rgba(0,0,0,.28);transition:transform 90ms ease-out,background-color 90ms ease-out}" +
  "#pip-ctl button svg{width:17px;height:17px;flex:none}#pip-ctl button:active{transform:scale(.95);background:rgba(10,10,14,.7);box-shadow:inset 0 2px 5px rgba(0,0,0,.45)}" +
  "#pip-ctl button[aria-pressed=true]{background:rgba(70,110,190,.7)}#pip-ctl button:focus-visible{outline:2px solid #fff;outline-offset:2px}" +
  "#pip-cap{position:fixed;left:8px;right:8px;bottom:60px;text-align:center;font:600 14px/1.35 system-ui,-apple-system,sans-serif;text-shadow:0 1px 3px rgba(0,0,0,.7),0 0 10px rgba(0,0,0,.45);pointer-events:none;max-height:4.2em;overflow:hidden;z-index:4}" +
  "#pip-cap:empty{display:none}@media (prefers-reduced-motion:reduce){#pip-ctl{transition:none}}";

export function initPip(scene: BroskiScene): PipDebug {
  const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
  const railBtn = $<HTMLButtonElement>("pipbtn"), pillBtn = $<HTMLButtonElement>("cleanpip"), note = $("pipnote"), noteBack = $<HTMLButtonElement>("pipback");
  let mode: PipMode = null, busy = false;
  // document PiP state
  let pw: Window | null = null, stageEl: HTMLElement | null = null, marker: HTMLElement | null = null, savedStyle = "", capTimer = 0, fsBtn: HTMLButtonElement | null = null;
  // video PiP state
  let video: PipVideo | null = null, stream: MediaStream | null = null, pump = 0;

  const paint = (): void => {
    const on = mode !== null;
    for (const b of [railBtn, pillBtn]) { b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); b.title = on ? "Close picture in picture (P)" : "Picture in picture (P)"; }
    document.body.classList.toggle("pip-on", on); document.body.classList.toggle("pip-doc", mode === "doc");
    note.hidden = mode !== "doc";
  };
  const refresh = (): void => { const s = detectPip(); railBtn.hidden = !s; pillBtn.hidden = !s; };

  function copyStyles(to: Document): void {
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        const st = to.createElement("style"); st.textContent = Array.from(sheet.cssRules).map((r) => r.cssText).join("\n"); to.head.appendChild(st);
      } catch {
        if (sheet.href) { const l = to.createElement("link"); l.rel = "stylesheet"; l.href = sheet.href; to.head.appendChild(l); }
      }
    }
    const own = to.createElement("style"); own.textContent = PIP_CSS; to.head.appendChild(own);
  }

  // ---------------- document PiP (Chrome, Edge) ----------------
  async function openDoc(): Promise<void> {
    const dp = (window as unknown as { documentPictureInPicture: DocPipApi }).documentPictureInPicture;
    const stage = $("stage"), r = stage.getBoundingClientRect(); stageEl = stage;
    const w = Math.round(Math.min(520, Math.max(320, r.width * 0.32))), h = Math.round(w * 1.2);
    const win = await dp.requestWindow({ width: w, height: h });
    pw = win; const d = win.document;
    d.documentElement.lang = "en"; d.title = "Emily 3D";
    d.documentElement.className = document.documentElement.className;
    copyStyles(d);
    d.body.style.background = getComputedStyle(document.body).backgroundColor;
    marker = document.createElement("div"); marker.hidden = true; marker.id = "pipmarker"; stage.before(marker);
    savedStyle = stage.getAttribute("style") ?? "";
    stage.style.cssText = "position:fixed;inset:0;width:100%;height:100%;height:100dvh;overflow:hidden";
    d.body.appendChild(stage);
    const cap = d.createElement("div"); cap.id = "pip-cap"; cap.setAttribute("aria-hidden", "true"); d.body.appendChild(cap);
    const ctl = d.createElement("div"); ctl.id = "pip-ctl"; ctl.setAttribute("role", "group"); ctl.setAttribute("aria-label", "Picture in picture controls");
    ctl.innerHTML =
      '<button type="button" data-act="full" aria-pressed="false" aria-label="Full screen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Full screen</span></button>' +
      '<button type="button" data-act="back" aria-label="Back to tab"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7l-5 5 5 5M4 12h11a5 5 0 0 1 5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Back to tab</span></button>';
    d.body.appendChild(ctl); fsBtn = ctl.querySelector<HTMLButtonElement>('[data-act="full"]');
    ctl.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-act]"); if (!b) return;
      if (b.dataset.act === "back") close(); else void fullscreen();
    });
    ctl.classList.add("show"); win.setTimeout(() => ctl.classList.remove("show"), 2600);
    d.addEventListener("keydown", (e) => { if (e.key.toLowerCase() === "p" && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) { e.preventDefault(); close(); } });
    d.addEventListener("fullscreenchange", () => { const on = !!d.fullscreenElement; if (fsBtn) { fsBtn.setAttribute("aria-pressed", String(on)); fsBtn.setAttribute("aria-label", on ? "Exit full screen" : "Full screen"); const sp = fsBtn.querySelector("span"); if (sp) sp.textContent = on ? "Exit full screen" : "Full screen"; } });
    win.addEventListener("pagehide", () => closeDoc());
    scene.setFrameWindow(win);
    // mirror the chat caption into the small window (the live bar stays in the tab)
    const mirror = (): void => {
      const bar = document.getElementById("livebar"), tx = document.getElementById("livetext");
      const show = !!bar && !bar.hidden && bar.dataset.faded !== "1" && !!tx && !!tx.textContent;
      cap.textContent = show && tx ? tx.textContent!.trim().slice(-140) : "";
    };
    capTimer = window.setInterval(mirror, 250);
    mode = "doc"; paint();
  }
  function closeDoc(): void {
    if (mode !== "doc") return;
    const win = pw; mode = null; pw = null; fsBtn = null; clearInterval(capTimer);
    const stage = stageEl; stageEl = null;
    scene.setFrameWindow(window);
    if (marker && stage) { marker.replaceWith(stage); marker = null; }
    if (stage) { stage.setAttribute("style", savedStyle); if (!savedStyle) stage.removeAttribute("style"); }
    try { if (win && !win.closed) win.close(); } catch { /* already closed */ }
    paint();
    window.dispatchEvent(new Event("resize"));
  }

  // ---------------- video PiP (Safari, iOS, Firefox and others) ----------------
  async function openVideo(): Promise<void> {
    const view = $<HTMLCanvasElement>("view"), bg = $<HTMLCanvasElement>("bgview");
    const w = Math.max(2, Math.min(720, view.width || 640)), h = Math.max(2, Math.round(w * (view.height || 640) / (view.width || 640)));
    const comp = document.createElement("canvas"); comp.width = w; comp.height = h;
    const ctx = comp.getContext("2d"); if (!ctx) throw new Error("no 2d canvas");
    const fill = getComputedStyle(document.body).backgroundColor;
    // the WebGL drawing buffer is only valid right after a frame is drawn, so the copy happens in that same task
    scene.onDrawn = (): void => { ctx.fillStyle = fill; ctx.fillRect(0, 0, w, h); if (!bg.hidden) ctx.drawImage(bg, 0, 0, w, h); ctx.drawImage(view, 0, 0, w, h); };
    scene.pump();
    stream = comp.captureStream(30);
    const v = document.createElement("video") as PipVideo;
    v.id = "pipvideo"; v.muted = true; v.defaultMuted = true; v.playsInline = true; v.setAttribute("playsinline", ""); v.setAttribute("aria-hidden", "true"); v.tabIndex = -1;
    v.style.cssText = "position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:.01;pointer-events:none";
    v.srcObject = stream; document.body.appendChild(v); video = v;
    await v.play();
    if (typeof v.requestPictureInPicture === "function" && document.pictureInPictureEnabled) await v.requestPictureInPicture();
    else if (typeof v.webkitSetPresentationMode === "function") v.webkitSetPresentationMode("picture-in-picture");
    else throw new Error("no video picture in picture");
    v.addEventListener("leavepictureinpicture", () => closeVideo());
    v.addEventListener("webkitpresentationmodechanged", () => { if (v.webkitPresentationMode !== "picture-in-picture") closeVideo(); });
    pump = window.setInterval(() => { if (document.hidden) scene.pump(); }, 33);   // a hidden tab gets no requestAnimationFrame
    mode = "video"; paint();
  }
  function closeVideo(): void {
    const v = video, s = stream; video = null; stream = null; clearInterval(pump); scene.onDrawn = null;
    if (s) for (const t of s.getTracks()) t.stop();
    if (v) { try { if (document.pictureInPictureElement === v) void document.exitPictureInPicture(); } catch { /* ignore */ } v.srcObject = null; v.remove(); }
    if (mode === "video") { mode = null; paint(); }
  }

  // ---------------- public actions ----------------
  async function open(): Promise<void> {
    if (busy || mode) return;
    const want = detectPip(); if (!want) { toast("Picture in picture is not available in this browser."); return; }
    busy = true;
    try {
      if (want === "doc") {
        try { await openDoc(); return; }
        catch (e) { closeDoc(); try { pw?.close(); } catch { /* ignore */ } pw = null; mode = null; if (!videoPossible()) throw e; }   // otherwise fall through to the video path
      }
      await openVideo();
    } catch (e) {
      closeVideo(); mode = null; paint();
      const msg = e instanceof Error ? e.message : String(e);
      toast("Picture in picture could not open" + (msg ? ": " + msg.slice(0, 60) : "."));
    } finally { busy = false; }
  }
  function close(): void { if (mode === "doc") closeDoc(); else if (mode === "video") closeVideo(); }
  async function toggle(): Promise<void> { if (mode) close(); else await open(); }
  /** Full screen: the PiP window if the browser allows it, otherwise close PiP and fill the tab (Clean view plus the Fullscreen API). Returns what happened. */
  async function fullscreen(): Promise<string> {
    if (mode !== "doc" || !pw) return "none";
    const d = pw.document;
    if (d.fullscreenElement) { try { await d.exitFullscreen(); } catch { /* ignore */ } return "exited"; }
    try { await d.documentElement.requestFullscreen(); return "pip"; } catch { /* the browser refused full screen in the PiP window */ }
    closeDoc();
    (window as unknown as { broskiClean?: { set(v: boolean): void } }).broskiClean?.set(true);
    try { await document.documentElement.requestFullscreen(); } catch { /* needs a fresh tap in the tab */ }
    toast("Full screen in the tab. Esc to leave.");
    return "tab";
  }

  railBtn.addEventListener("click", () => { void toggle(); });
  pillBtn.addEventListener("click", (e) => { e.stopPropagation(); void toggle(); });
  noteBack.addEventListener("click", () => close());
  window.addEventListener("keydown", (e) => {
    if (e.key.toLowerCase() !== "p" || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    if (!detectPip()) return;
    e.preventDefault(); void toggle();
  });
  window.addEventListener("pagehide", () => close());
  refresh(); paint();
  const dbg: PipDebug = { support: detectPip, mode: () => mode, open, close, toggle, fullscreen, win: () => pw, video: () => video, refresh };
  (window as unknown as { broskiPip: PipDebug }).broskiPip = dbg;
  return dbg;
}
