# 1.25.6 Chat fix progress
- 2026-12-14 17:30 PST: started; read-only until fix-1255 deploy is verified. Prod Convex env var NAMES: only ELEVENLABS_API_KEY (no LLM key) -> improve local responder, no /api/chat.
- Plan: new "tap" phase (Tap to talk button) for iOS after every reply + fallback for any mic failure on all browsers; reword offline/local texts; v52 test.
- 17:45 PST: backup /workspace/bak-v1255 done. 1.25.6 code in: live.ts (tap phase, goTap, tapToTalk, failure -> Tap to talk, responder reworded), index.html (livemic button, texts), style.css (tap chip/button), package.json 1.25.6. Build OK. Next: scripts/v52-test.mjs
- 17:58 PST: v52 written; desktop run passed 100%; fixed deferred-start-outside-gesture bug found by v52 (startRec(fromTap)); rerunning all 4 runs
- 18:05 PST: NEW DIRECTION (Wayne): use Convex AI Gateway, cheap Gemini, POST /api/chat. Docs read (setup.md: getServiceToken('ai-gateway') in action, base https://ai-gateway.convex.dev/v1/chat/completions; model google/gemini-2.5-flash-lite default, env CHAT_MODEL override). Writing convex/chat.ts + route + client wiring. v52 tap fixes verified (desktop-refuse 43/43).
- 18:25 PST: convex/chat.ts + /api/chat route + live.ts askBrain done; v52 iphone 54/54 with mocked chat. Running full v52 (4 runs), then v51, v50, then deploy.
- 18:50 PST: full chain v52 -> v51 -> v50 started in background (logs /workspace/v5x-run.log)
- 19:08 PST: tests green (v52 213/213, v51 24/24, v50 80/80). Deploying.
- 18:20 PST: DEPLOYED 1.25.6 (index-DP5Qb-FB.js), live checks pass, docs updated. Done.
