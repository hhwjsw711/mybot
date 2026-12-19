11:55:52 1.25.0 live (bundle kdwHpM50); backup at /workspace/bak-v1250; starting 1.25.1 clone removal + voice fix
11:55:56 backup done
11:56:20 engine.ts clone removed
11:56:36 ts/html clone removed, clone.ts deleted
11:56:52 css cleaned, tsc ok; now voice investigation
11:58:01 reading voice/live code; plan: harden device voice (GC ref, cancel/speak delay, resume, prime in every gesture), audio unlock, + v47
11:58:45 voice.ts: unlock race fix (silent clip .then pause killed real reply), AbortError retry
11:59:00 live.ts: primeSynth every tap, keepU, cancel/speak gap
12:00:18 scripts/v47-test.mjs written
12:02:30 v47 vs live 1.25.0: 108 pass / 20 fail (device voice dropped after cancel); running vs new build
12:04:01 added global tap re-arm; rerun v47 + regressions
12:05:31 v40 test updated for no Clone; running regressions v46..v40 vs :4321
12:09:02 steering: add Baseball cap to Person; v46 killed, will rerun all regressions after cap
12:10:28 cap: params(hatTurn), ui, geo(brim curl/backward/brimInfo), gl(shadow, seams) edited; building
12:12:36 scripts/v47-cap-test.mjs written; running
12:22:28 regression chain started in background (/tmp/chain1251.sh)
12:23:41 v47: 128 passed, 0 failed (exit 0)
12:37:36 v46: 106 passed, 1 failed (exit 0)
12:41:46 v45: 91 passed, 1 failed (exit 0)
12:43:14 v44: 41 passed, 0 failed (exit 0)
12:45:21 v43: 128 passed, 0 failed (exit 0)
12:48:45 v42: 270 passed, 0 failed (exit 0)
12:53:39 v40: 86 passed, 0 failed (exit 0)
12:53:39 chain done
12:53:49 v45 1 flake (View reset cue desktop), v46 1 flake (iphone Brows diff); rerunning both (/tmp/*-1251b.log)
12:54:13 docs written (changelog, task, files, history)
12:58:00 v45 rerun: 91 passed, 1 failed
13:03:12 v45 cue root cause: reset fires and #resetcue gets .on, but under box load (avg 11-15, v46 running) document.timeline stalls ~1s so the 140ms opacity fade-in never advances before the 1100ms timer removes .on; same repro fails on live 1.25.0, v45 test unchanged since bak-v1250 -> test-timing/environment, not app
13:06:27 v46 iphone rerun: 54 passed, 0 failed
13:06:44 v46 iphone rerun (/tmp/v46-1251b.log): 54/54, Brows diff 0.09 passed because noise floor was 0.02 (first run noise 0.07 made threshold 0.21) -> flake. v45: making cue check observe .on instead of opacity
13:10:57 v45 rerun with observer cue check (/tmp/v45-1251c.log): 92/92
13:16:21 sanity v47 128/128, v47-cap 26/26 vs :4321; deploying
13:16:42 deployed 1.25.1, bundle index-Bs5bC1sH.js
13:18:28 live shots taken; changelog, files.md, history.md updated
