# fix-1264 progress: 1.25.14 hold to talk

Wayne: "The push to talk doesn't work. it still only does one reply on mobile. double check the push to talk, also update the UI for push to talk. doesn't look intuitive when I try to do in chat mode, so make sure that works."

## Root cause
- No hold-to-talk code existed. The Chat voice button was "Tap to talk", visible only in the iPhone "Your turn" state; a tap opened listening that ended on a pause. Holding and releasing did nothing special, and on iPhone the mic rested after each reply until the next tap.
- Also guarded against: a press is not always accepted as the user gesture for speech recognition on iPhone (some versions count the lift or the click). If a press is refused, listening starts on release and the button becomes tap to talk / tap to send. Remembered in localStorage broski.pttUp.

## Changes
- src/live.ts, index.html, src/style.css: hold to talk button (see changelog 1.25.14).
- Bugs found and fixed while testing: a finger tap also fired the click handler and cancelled the turn (click handler now acts only for keyboard/screen reader clicks, detail 0); a late "tap to send" after the pause already sent the turn interrupted the reply (ignored within 1.5 s); a refused restart mid-hold no longer downgrades hold to talk for good.
- UI fixes after looking at screenshots: thinking/speaking button was white text on a see-through white fill, unreadable on the light desktop background, now dark glass; on phones the button overlapped the left style rail, now narrower and shifted right.

## Tests (local preview, before deploy)
- v59 desktop 32/32, iPhone 13 29/29, iPhone "up-only" 24/24, iPhone "click-only" 24/24 (last two before the final CSS-only tweaks).
- v56 desktop 36/36, iPhone 36/36. v52 213/213.
- v57 iPhone recheck of the 3 failing checks: first run crashed (page closed during a screenshot, likely the interruption), second run failed the 2 Emotes Angry weight checks (weights ~0 while the face edge diff passed), two later runs passed all (delighted morph 0.90). Probe showed the Emotes Angry button sets angry on the Person face and the weights reach 1 after the engine steps. Judged a timing flake under load; v57 now waits up to 4 more stepped seconds for the weights.

## Deploy
- 1.25.14 deployed, status 200, live bundle assets/index-Bk7Zf3ds.js, .env.local back to the anonymous local config, no .env.local.anon. Backup /workspace/bak-v12513.
