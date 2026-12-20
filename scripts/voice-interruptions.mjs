// Run with BrowserBear eval in a fresh local Vite tab using the default voice.
(async () => {
  const { Voice } = await import("/src/voice.ts");
  const voice = new Voice();
  let starts = 0;
  voice.el = {
    paused: true,
    pause() {},
    play() {
      starts++;
      queueMicrotask(() => this.onended?.());
      return Promise.resolve();
    },
  };
  voice.envelope = async () => null;
  for (let i = 0; i < 20; i++) {
    const clip = voice.play(new ArrayBuffer(4), () => {});
    voice.stop();
    if (await clip !== "stopped" || starts) throw Error("Late playback");
  }
  if (await voice.play(new ArrayBuffer(4), () => {}) !== "done" || starts !== 1) {
    throw Error("Next clip failed");
  }

  const original = window.fetch, speak = speechSynthesis.speak;
  const calls = [], aborted = [], spoken = [];
  const send = () => {
    document.querySelector("#sayin").value = "Tell me about whales";
    document.querySelector("#saybox").requestSubmit();
  };
  try {
    window.fetch = async (url, { signal }) => {
      calls.push(url);
      if (calls.length === 2 || calls.length === 4) return Response.json({ reply: "Whales swim." });
      if (calls.length === 5) return Response.json({}, { status: 502 });
      return new Promise((_, reject) => signal.addEventListener("abort", () => {
        aborted.push(url);
        reject(signal.reason);
      }));
    };
    speechSynthesis.speak = u => {
      if (!u.text) return;
      spoken.push(u.text);
      u.onstart?.();
      u.onend?.();
    };
    for (const ms of [20, 20, 200]) {
      send();
      await new Promise(resolve => setTimeout(resolve, ms));
    }
    if (aborted.join() !== "/api/chat,/api/tts" || spoken.join() !== "Whales swim.") {
      throw Error(JSON.stringify({ calls, aborted, spoken }));
    }
    return { starts, aborted, spoken };
  } finally {
    window.fetch = original;
    speechSynthesis.speak = speak;
  }
})()
