# People lip sync in Talk

2026-12-20 23:42 UTC

Wayne saw the mouth move out of step with the ElevenLabs voice on mybot.wtf. The existing speech checks hold a single shape at a time. A real reply also has quick transitions, quiet sounds and pauses.

## What to check

1. Agent: Start Talk on the live People page with a synthetic microphone. Save a short ElevenLabs reply outside the repo and compare its audio time, letter timings and rendered mouth.
2. Agent: Fix the cause in the playback or animation code. Keep Soft, Natural and Expressive distinct. Preserve Copy face, recording, captions and interruption.
3. Agent: Replay the same audio on the local build. Check vowels, closed lips on M, B and P, pauses and the return to listening. Cover the failure with a repeatable test that needs no paid calls.

Keep the existing voice and service settings. The fix only requires a frontend release.

## What failed

BrowserBear opened mybot.wtf, selected People and started Talk. A synthetic microphone asked Mei to repeat “Maybe we can meet by the blue boat. Bring five peaches for me.” Transcription, chat and ElevenLabs all succeeded. The reply lasted 3.84 seconds.

The player held near 33 ms while the wall clock kept advancing. The jaw changed on 11 of 18 repeated audio timestamps. The first syllable appeared more than once. Later, at 1.27 seconds, the jaw closed on a space while the vowel in “blue” was still audible.

## How the fix works

Talk reads the audio element’s current time. Talk and Record use the same function to blend nearby sounds and measure the opening from the decoded voice. Low and higher frequencies help place the lip seal near M, B and P. The original letter offsets stay available to captions. Soft, Natural and Expressive still control how far the face moves.

## Verification

2026-12-21 00:00 UTC

Replaying the saved audio in the built app produced 188 frames. The jaw held still on all 13 repeated timestamps. It stayed closed for the first M, opened through “blue” and closed for the next B, the P in “peaches” and the sentence break. Talk returned to listening. Hear Avatar played a second saved reply and Record produced a captioned video.

The comparison uses the same browser renderer and audio time at 30 fps on both sides. It isolates the word transitions. The real-time run above checks the startup delay separately. On this reply, the largest change in jaw opening between adjacent frames fell from 0.385 to 0.252 in Natural. Soft and Expressive also kept their distinct range.

The build and local checks passed for 92 portrait views, 12 skin tones and 21 simulated Copy face poses. The speech tests use synthetic cues and a held media clock. No reply audio is stored in the repo. The letter groups approximate English sounds. Physical iPhone and Bluetooth playback remain untested.

One repeated browser run missed the listening nod before transcription. A controlled replay confirmed that an automatic blink can suppress that nod. The test now starts its first utterance with the face at rest, then allows blinks again. The app’s listening behavior stays the same. All 205 checks passed on the rerun at desktop and phone widths.
