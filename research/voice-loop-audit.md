# Emily 3D voice loop audit (1.25.10 -> 1.25.11)

Dec 14-15, 2026 (PST). Wayne's ask (t79u): "triple check the voice feature because it's still not working with talking and listening and responding consistently, check docs logs what needs to be fixed".

## 1. Production logs (secret-bass-765)

Pulled with `npx convex logs --prod --history 5000 --success --jsonl --env-file .env.local.cloud` and `npx convex data <table> --prod --env-file .env.local.cloud`. The log history covers Dec 14, 5:07 PM to 11:23 PM PST (380 events). The tables cover the last 24 hours.

| What | Number |
|---|---|
| POST /api/chat calls (log window) | 30. 24 got past the guards (chat:reserve), and 6 were refused before reserve (bad origin, content type or body; these look like the 1.25.6 guard tests) |
| Gateway failures ("chat upstream status/error", token errors) | 0 |
| POST /api/chat time | 0.36 to 0.87 s (all under 1 s) |
| POST /api/tts calls (log window) | 12. ElevenLabs answered in 0.49 to 0.83 s with no "tts upstream" errors |
| TTS refused by the per-minute cap | 1, at 9:46:19 PM PST. That client reached 6 TTS calls in a minute (it made 7 chat turns in that minute) |
| chatDaily | Dec 15 UTC (Dec 14 PST evening): 24 calls (cap 3000) |
| ttsDaily | Dec 13 UTC: 6 calls, 172 chars. Dec 14 UTC: 27 calls, 1161 chars. Dec 15 UTC: 11 calls, 580 chars (cap 5000 chars) |
| Busiest client, last 24 h | 8 chat, 8 TTS, 445 chars (per-client cap 1500 chars); max 7 chat and 6 TTS calls in one minute |

**Reading:** the server side is healthy. The gateway answered every call in under a second, and ElevenLabs never failed. One real limit was hit: TTS allows 6 calls a minute per client, while chat allows 12. A quick back-and-forth (about 7 s per turn) makes the 7th reply in a minute lose its ElevenLabs voice. The browser then cooled down to the device voice for up to 60 s, and on iPhone the device voice often doesn't play outside a tap. Status codes aren't in the Convex HTTP log events, so the refused calls were counted from the reserve rows and the 45-byte reserve result.

## 2. The client loop (src/live.ts, src/voice.ts), ways it could fail

| # | Failure | Where | Desktop Chrome | iPhone Safari |
|---|---|---|---|---|
| 1 | A slow or failed /api/chat (over 7 s, network blip) made that turn AND the next 20 s of turns use the built-in fallback. A 502 cooled the model for 30 s, and a 503 or 403 for 5 minutes. | askBrain | yes | yes, more often on cellular |
| 2 | The client gave up at 7 s while the server allows the gateway 9 s, so a slow but good answer was thrown away | askBrain vs convex/http.ts | yes | yes |
| 3 | A one-off TTS 502, timeout or network error put the voice on the device voice for 30 s | Voice.fetchAudio | yes | yes, and the device voice is unreliable without a tap |
| 4 | TTS per-minute cap of 6 was below chat's 12 (see the logs) | convex/tts.ts | yes | yes |
| 5 | The server TTS fallback shared one AbortController, so after a v4 Turbo timeout the Flash fallback was already aborted and failed at once | convex/http.ts | yes | yes |
| 6 | Results were joined by concatenation. With continuous=true, Safari can repeat the phrase so far in each new result, so the model got "hi emily hi emily how are you" | onresult | no | yes |
| 7 | 850 ms of silence counted as the end of a turn, so a normal pause mid-sentence sent half a sentence and dropped the rest. Chrome also answered on the first final phrase. | ENDPOINT_MS, onresult | yes | yes |
| 8 | A network error on iPhone looked like "Your turn" instead of an error, so the user couldn't tell that something broke | onend (tapOnly) | no | yes |
| 9 | On iPhone, silence left the mic open with nothing happening (Safari never ends the session by itself, per the WebKit bug below) | watchdog | no | yes |
| 10 | No guard against Emily's own voice if a recogniser ever stays live (Safari keeps listening after onend/stop) | finishUtterance | rare | possible |
| 11 | There was no single visible error state. Failures, "your turn" and "didn't catch that" all looked the same. | setPhase / goTap | yes | yes |

Things that were already right: one recogniser per turn (1.22.7); the mic is closed while thinking or speaking; the in-flight turn counter stops stale replies; barge-in by the Stop button; the 1 s watchdog; the iPhone one-tap-per-turn flow (1.25.6); unlocking the audio element inside the tap (1.25.1).

## 3. Docs checked

- **MDN SpeechRecognition:** continuous defaults to false, interimResults to false, and error and end events always follow. Nothing guarantees a final result.
- **WebKit / Safari** (Stack Overflow 75498609, iOS 16+ reports): Safari keeps listening after onend and stop(), and the mic indicator stays on. iOS only starts recognition from a user gesture, and a later start with no tap is refused with not-allowed. That's why the one-tap-per-turn flow and the echo guard are needed.
- **Convex AI Gateway** (docs.convex.dev/ai-gateway/overview): POST /v1/chat/completions, with tokens from getServiceToken("ai-gateway"); getting a token fails with a clear error if the team can't use the gateway. Our code matches, and the logs show no token errors.
- **ElevenLabs latency guide:** v4 Turbo and Flash v2.5 have about 100 ms median model latency, and the streaming endpoints cut time to first byte. We use the non-streaming endpoint (0.5 to 0.8 s total in the logs), which is fine for one or two sentences. Streaming is a later option, not a fix.
- **iOS autoplay:** audio needs a play() inside a gesture first. The existing unlock in the tap (voice.unlock, primeSynth) covers this.

## 4. Reproduction (Playwright, fake SpeechRecognition, mocked /api/chat and /api/tts)

Script: /workspace/voice-audit-1261/repro.mjs. It runs a 10-turn script: normal, silence, TTS 502, an 8 s slow gateway, normal, a 1.1 s pause mid-sentence, voice barge-in while speaking, TTS 429, a memory question and goodbye.

| Build | Desktop: turns answered by the model | iPhone 13: turns answered by the model | Words sent correctly |
|---|---|---|---|
| 1.25.10 (live) | 7 of 9 (the slow turn and the next one fell back to the built-in replies; the paused sentence was cut to "i went to the park") | 6 of 9 (same, plus the paused sentence was lost entirely) | iPhone: 7 of 9 doubled ("what is what is your favourite colour") |
| 1.25.11 | 9 of 9 | 9 of 9 | 9 of 9 on both |

Voice barge-in (talking while Emily speaks) isn't heard on either build. That's on purpose: the mic stays closed while she talks so she can't hear herself. Tapping Stop is the barge-in, and it reopens the mic at once.

## 5. Root causes, ranked

1. Client cooldowns turned one slow or failed call into several turns of built-in replies (20 s to 5 min) and device voice (30 s). The client timeout (7 s) was also shorter than the server's (9 s). This is the main "it's inconsistent" cause.
2. The TTS per-minute cap (6) was half of chat's (12). The production logs show it being hit.
3. iPhone transcript handling: doubled words from Safari's repeated results, and an 850 ms end-of-speech timer that cut sentences.
4. States weren't distinct. Errors on iPhone looked like "Your turn", and silence left the mic open.
5. The server TTS fallback never worked after a v4 Turbo timeout (shared, already-aborted controller).
