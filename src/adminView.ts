import { controls, keys, validate, type Control, type Limits, type Dashboard } from "../shared/limits";

export const element = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const focusStyles = () => document.querySelectorAll("a,button,input,select").forEach(e => e.classList.add("t-focus-ring"));
const groups = [
  ["voice", "What visitors say", ["inputRate", "inputClient", "inputSite"]],
  ["speech", "What Avatar says", ["outputRate", "outputClient", "outputSite", "deviceVoice"]],
  ["chat", "Chat", ["chatRate", "chatClient", "chatSite"]],
  ["search", "Web search", ["searchCents", "credits"]],
  ["calls", "Calls", ["callRate", "callHours"]],
] as const;
const number = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 3 });
const field = (k: Control) => element<HTMLInputElement>(k);

function meter(label: string, value: number, max: number) {
  const reading = document.createElement("div");
  reading.className = "reading";
  const count = document.createElement("b");
  count.textContent = max ? number(value) + " of " + number(max) : "Off";
  reading.append(label, count);
  const track = document.createElement("div");
  track.className = "track";
  track.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 32; i++) {
    const bar = document.createElement("i");
    bar.style.setProperty("--used", Math.min(100, Math.max(0, ((max ? value / max : 0) * 32 - i) * 100)) + "%");
    track.append(bar);
  }
  return [reading, track];
}

function usage(data: Dashboard) {
  const { usage: u, limits: l, providers: p } = data;
  element("date").textContent = data.day + " · Site totals reset at 00:00 UTC";
  element("identity").textContent = data.username;
  element("updated").textContent = data.updated
    ? "Last saved by " + data.updated.by + " on " + new Date(data.updated.at).toLocaleString() : "Using deployment defaults.";
  element("voiceInfo").textContent = (p.input ? "ElevenLabs Scribe" : "Transcription unavailable") + " · " + number(u.recordings) + " recordings";
  element("voiceUsage").replaceChildren(...meter("Minutes", Math.round(u.seconds / 6) / 10, l.inputSite));
  element("speechInfo").textContent = (p.output ? "ElevenLabs" : "Hosted speech unavailable") + " · " + number(u.replies) + " replies";
  element("speechUsage").replaceChildren(...meter("Characters", u.characters, l.outputSite));
  element("chatInfo").textContent = p.chat ? "Talk, Type and Agent Rooms share this limit." : "Chat is disabled on this deployment.";
  element("chatUsage").replaceChildren(...meter("Messages", u.chats, l.chatSite));
  element("searchInfo").textContent = p.firecrawl ? "Firecrawl key configured. Each lookup reserves two credits." : "Keyless Firecrawl. The credit cap applies after you connect a key.";
  element("searchUsage").replaceChildren(...meter("Gemini cents reserved", u.milliUsd / 10, l.searchCents),
    ...(p.firecrawl ? meter("Credits reserved", u.credits, l.credits) : []));
  element("callsInfo").textContent = "Applies to new call links. Existing calls keep their expiry.";
}

export function dashboard(load: () => Promise<Dashboard>, save: (limits: Limits, revision: number) => Promise<void>) {
  const form = element<HTMLFormElement>("editor");
  const notice = element("notice");
  const submit = form.querySelector<HTMLButtonElement>(".primary")!;
  const discard = element<HTMLButtonElement>("discard");
  const refresh = element<HTMLButtonElement>("refresh");
  let current: Dashboard | undefined;
  let busy = false;
  let dirty = false;
  const read = () => Object.fromEntries(keys.map(k => [k, field(k).value === "" ? NaN : Number(field(k).value)])) as Limits;
  element("groups").innerHTML = groups.map(([id, title, fields]) =>
    '<section class="group" id="' + id + '"><div><h2>' + title + '</h2><p id="' + id + 'Info"></p><div id="' + id + 'Usage"></div></div><div class="fields">' +
    fields.map(k => {
      const [label, , min, max] = controls[k];
      // A 0 to 1 control is a switch, so show it as Off and On.
      if (max === 1) return '<label>' + label + '<select id="' + k + '"><option value="0">Off</option><option value="1">On</option></select></label>';
      return '<label>' + label + '<input required type="number" inputmode="numeric" id="' + k + '" min="' + min + '" max="' + max + '" step="' + (k === "credits" ? 2 : 1) + '"></label>';
    }).join("") + "</div></section>").join("");
  focusStyles();
  function check() {
    if (!current) return;
    const next = read();
    const changed = keys.filter(k => next[k] !== current!.limits[k]);
    dirty = changed.length > 0;
    for (const k of keys) field(k).classList.toggle("dirty", changed.includes(k));
    discard.disabled = !dirty || busy;
    submit.disabled = !dirty || busy || !!validate(next);
    refresh.disabled = busy;
    notice.textContent = validate(next) ?? (dirty ? changed.length + " unsaved " + (changed.length === 1 ? "change" : "changes") : "All changes saved");
  }
  function fill(data: Dashboard) {
    current = data;
    usage(data);
    for (const k of keys) field(k).value = String(data.limits[k]);
    check();
  }
  form.oninput = check;
  discard.onclick = () => { if (current) fill(current); };
  refresh.onclick = async () => {
    refresh.disabled = true;
    try {
      const data = await load();
      if (!dirty) fill(data);
      else if (current?.revision === data.revision) usage(data);
      else notice.textContent = "Settings changed elsewhere. Discard edits and refresh to reload.";
    } catch { notice.textContent = "Could not refresh. Your edits are still here."; }
    finally { refresh.disabled = false; }
  };
  form.onsubmit = async e => {
    e.preventDefault();
    if (!current || busy || !dirty || validate(read())) return;
    busy = true;
    check();
    for (const k of keys) field(k).disabled = true;
    notice.textContent = "Saving…";
    let message = "";
    try {
      await save(read(), current.revision);
      message = "Saved. Refresh to load the latest settings.";
      fill(await load());
      message = "Changes saved";
    } catch {
      message ||= "Could not save. Refresh to check for changes.";
    } finally {
      busy = false;
      for (const k of keys) field(k).disabled = false;
      check();
      notice.textContent = message;
    }
  };
  window.addEventListener("beforeunload", e => { if (dirty) e.preventDefault(); });
  return { fill, clear() {
    current = undefined;
    dirty = false;
    form.reset();
    element("identity").textContent = "";
    element("updated").textContent = "";
    for (const [id] of groups) {
      element(id + "Info").textContent = "";
      element(id + "Usage").replaceChildren();
    }
  }, dirty: () => dirty };
}
