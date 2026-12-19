13:24:30 backup done to /workspace/bak-v1251
13:24:55 read code; plan: dock #livebar+#saybox bottom, rolling caption
13:27:05 edited index.html + live.ts (caption core)
13:27:36 CSS dock written
13:28:40 wrote scripts/v48-test.mjs
13:30:01 person panel CSS appended
13:31:50 v48 first run: 139 pass, 6 fail = slow-frame opacity polls; fixing; person panel css+ptr done, v48b written
13:37:21 v48b passing? see log
13:42:31 v48 145/145, v48b 64/64; rail hides with keyboard; version bumped; running regressions
$(date +%T) regression results (dev server): v48 149/149, v47 128/128, v44 41/41, v43 128/128, v42 270/270, v48b 64/64. v46 failed only on the renamed tab label (Nose & mouth -> Mouth), test updated, rerun pending. v45 fails only the "bundle" check against the dev server (no built bundle), rerun against preview pending. v40 pending.
14:06:40 DEPLOYED 1.25.2 bundle index-eQPgXvKS.js; v40 86/86
14:21:26 v45 92/92 (preview), v46 107 pass / 0 fail after deploy; live shots taken
