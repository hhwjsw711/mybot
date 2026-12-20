# Interrupting voice replies

2026-12-20 07:32 UTC

Reproduce late playback in Chrome. Cancel chat and speech requests when their turn ends. Check ownership after decode and unlock. Remove the device speech timer. Preserve the voice, face, captions, echo guard and 800 ms pause. Compare the same controlled turns before and after. Deploy only verified improvements.

## Evidence

In Chrome, 20 of 20 interrupted decodes reached the simulated player before the fix. Zero reached it after. With immediate mock chat responses, 20 typed questions reached the device speech API in 157.85 ms median and 163 ms p95 before, 6.45 ms and 9.6 ms after. These measure dispatch only. The normal ElevenLabs path had no animation timer. The regression checks the next clip, two rapid replacements and one device fallback after a 502.

Run in a fresh local Vite tab with the default voice using `browserbear eval "$tab" "$(cat scripts/voice-interruptions.mjs)" --profile agent`.

## Architecture and follow-up

Hands-free mode reuses a microphone and Silero detector. It waits 800 ms for silence, uploads a WAV to Scribe v2, waits for a complete Gateway reply and downloads aligned ElevenLabs speech. Mouth cues follow audio time. Cancelling browser requests cannot guarantee upstream billing stops. Preserve 320 ms of strong speech during playback until speaker echo tests support a shorter threshold.

The older voice audit covered browser recognition. The supplied Codex reference describes a developer client. It gives no evidence for commercial multi-user browser hosting or matching the selected voice. Keep Convex and test streaming recognition first. At [ElevenLabs list prices](https://elevenlabs.io/pricing/api), three billed minutes of Scribe v2 cost $0.010 versus $0.011 realtime, excluding chat and synthesis. Continuous streaming may bill more minutes. [OpenAI WebRTC](https://developers.openai.com/api/docs/guides/realtime-webrtc/) would need server session authorization and a new voice and timing evaluation. No measured quality or total cost advantage yet.

Before changing endpoints, compare speech onset, pauses, upload, recognition, generation, synthesis and audible start on Safari and Chrome with cellular, Wi-Fi, speakers and Bluetooth. Check interrupted words, background recovery and lip sync against recordings. The 300 ms overall gain, 250 ms interruption and 100 ms sync targets remain unverified. Roll back by rebuilding the parent revision and uploading its static files. No database change.
