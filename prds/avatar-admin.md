# Avatar administration

2026-12-20 22:30 UTC

Wayne needs to diagnose a stopped conversation and adjust the limiting service from a phone or desktop. Keep the public playground anonymous. At /admin require Convex Auth with password and an invitation bound to one of Wayne’s two email usernames. Enforce access on every settings read and write. Use a versioned settings row, private account data and the existing indexed daily counters. Never return provider credentials.

Start at 100 recordings per minute and 100 minutes of input per client per rolling day and per site per UTC day. Keep output, chat, search and call controls independent. Use keyed Firecrawl when configured and cap estimated credits separately from Gemini. Show reservation units, provider status and reset times. Reject stale saves and invalid limits.

Voice clips, transcripts, spoken characters, chat turns and web lookups each have a distinct unit. Use Avatar’s Figtree at 14, 16, 22 and 36 px on a 4 px grid. Use paper, graphite, slate, mist and the blue of the Avatar icon. Keep the workspace flat with recessed fields. Pair an input and output meter with their controls in place of a grid of stat tiles. Replace sidebar navigation with section links and status badges with readable usage. Support keyboard, night mode, narrow screens and reduced motion.

Verify sign-up restrictions, server authorization, concurrent saves, voice boundaries above 500 records, provider request headers and responsive layouts. No production release without permission.

## First admin account

Convex Auth 2.1.0 uses email addresses as usernames. It does not send email. Only the addresses in the `ADMIN_EMAILS` Convex environment variable (comma-separated) can register, and each needs its own invitation. Keep the addresses out of the repo.

1. Agent: Set `ADMIN_EMAILS` on the target deployment with `npx convex env set ADMIN_EMAILS "you@example.com"` (add `--prod` for production). Confirm the target deployment. Build with its VITE_CONVEX_URL and verify the site serves /admin. The dev server uses the development cloud URL from .env.local.
2. Agent: Issue a private setup code with the internal users:invite mutation. For development on macOS, run the command below to put the code on the clipboard without printing it. A new code replaces the previous one for that username.
3. Wayne: Within 15 minutes, open /admin on that deployment, choose Create an admin account and enter the invited email, a password of at least 12 characters and the setup code.
4. Agent: Confirm setup finished and the invitation was consumed. Never request the password in chat.

```sh
npx convex run users:invite '{"username":"you@example.com"}' | node -e 'process.stdout.write(JSON.parse(require("node:fs").readFileSync(0,"utf8")))' | pbcopy
```

## Firecrawl

1. Wayne: Set FIRECRAWL_API_KEY in the target deployment’s Convex environment variables. Leave it unset for keyless search. Never put the key in a browser variable.
2. Agent: Verify the key status and credit reservations. Each five-result lookup reserves two credits. Defaults allow 2,000 credits and 100 cents of Gemini reservations per UTC day. WEB_SEARCH_DAILY_CENTS seeds the initial budget. After the first save, the dashboard controls it.

## Verification

2026-12-20 22:45 UTC. Isolated local Convex passed invited registration, competing attempts, direct signup denial, sign-in, password rejection, token refresh, sign-out and settings writes. BrowserBear confirmed the saved limit after another sign-in and a session after reload. The named development deployment rejected anonymous access and missing invitations. No accounts were created on that deployment.
