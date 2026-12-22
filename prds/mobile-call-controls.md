# Mobile call controls

2026-12-21 02:27 UTC

On iPhone, the toolbar hid End call beyond the screen edge. A failed copy left the invitation in a temporary message that was hard to select.

Keep a red End call button visible without swiping while the host waits and after a guest joins. Preserve the desktop toolbar and the option to hide and restore controls. Confirm a successful copy on the tapped button. If the browser blocks copying, show a selectable link. Keep the room code and Duo mode intact.

Check narrow phones, landscape and desktop with local calls. Verify link contents, blocked clipboard access, repeated taps and hangup on both sides.

## Production verification

2026-12-21 02:36 UTC

Static release `3135f65c` is live on mybot.wtf. All 76 files, the homepage and the admin route matched the tested build. BrowserBear checked eight viewport widths. In a production room, the host saw Copied after the clipboard write, the guest joined with that link and End call cleared the room for both browsers. Camera and microphone access were disabled for this check. Safari on a physical iPhone remains unverified.
