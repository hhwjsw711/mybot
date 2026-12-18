# Hair and facial hair in realistic People

2026-12-17 23:11 UTC

Wayne asked what we can add from mesh-2-hair. Review the public source, asset terms and relevant dependencies without installing or executing the project. Look for changes that work with the existing editable WebGL2 portraits and phone controls.

Compare close-ups against the shipped version. Prioritize natural growth from the scalp, variation within locks, and the direction of facial hair around the moving lips and jaw. Use the earlier bob comparison as a starting point. Keep the current face rig, speech, hair motion, hats, gradients and editable styles working. Improvements may change the appearance of saved looks.

Check front, profile and rear views, speech with different face shapes, and movement. Run type and geometry checks and inspect browser renders before choosing what to keep. Record results and remaining limitations. Keep this work local pending a release request.

## Decisions

Reviewed [mesh-2-hair at 2d76354](https://github.com/vibegameengine/mesh-2-hair/tree/2d76354a8bb2536d74bdec0741b36208fe2b0740). Its [strand tracer](https://github.com/vibegameengine/mesh-2-hair/blob/2d76354a8bb2536d74bdec0741b36208fe2b0740/packages/plugin-mesh2hair/src/mesh2hair/stages/4_strandTracer.ts#L640-L671) groups fibres within each lock. Its [facial hair model](https://github.com/vibegameengine/mesh-2-hair/blob/2d76354a8bb2536d74bdec0741b36208fe2b0740/packages/plugin-mesh2hair/src/mesh2hair/stages/4c_facialHairModel.ts#L747-L830) varies growth along the upper lip. Emily already owns the editable scalp, expression offsets and hair motion. Reuse these to avoid extracting a scalp from a flattened model or introducing a second renderer.

The source review covered the MIT licence, manifests, lockfile and relevant implementation, including the model loader. The demo requests external fonts. No upstream code was installed or executed. No example heads, images or dependencies were imported. This review does not certify the third-party dependency tree or the sample assets.

- Bob, Long, Waves, Shag and Side part share a small bend between neighbouring ribbons. Narrow the ends by distance from the tip and keep more weight behind the head. Blend the underside of the Bob and Shag fringes into the temples. The extra per-pixel taper trial made little visible difference and was removed.
- Measure growth on the neutral face once, then reuse the existing root attribute as the mouth moves. Upper rows stay shorter. Lower rows sweep towards the corners. Beard growth changes direction and length from cheek to chin. The face and scalp root limits, geometry counts, motion controls and saved format stay intact.

## Local verification

2026-12-17 23:25 UTC. Compared against static release b1666b44. See Threadbear Print `pg_people_hair_and_beards` and `../broski-3d-site-shots/2026-12-17-groom-flow/` for matched frames, build log, capture scripts and test results.

The build, hair and motion tests, 104 BrowserBear avatar checks and all 11 portrait links passed. WebGL mouth and jaw checks passed on 12 skin tones. Across 45 poses each, the bare outline and collar stayed fixed. With a full beard, the 95th percentile outline shift was 5 pixels in a 720 by 760 frame. All 13 hair choices rendered through simulated turns and speech without rebuilding the model. The phone checks used a browser viewport. Physical iPhone performance remains unmeasured.

## Production release

2026-12-17 23:29 UTC. Wayne requested deployment of the verified hair and beard changes. Confirm the build matches the preview, retain b1666b44 for rollback, and publish the static frontend to secret-bass-765. Check both entry URLs and all served files against the release. Compare live portraits and exercise head turns and speech.

2026-12-17 23:32 UTC. The rebuilt files matched the verified preview. Published static release `80e6e07c-6265-4624-82ac-5fa9dae5ebc3` to [Emily 3D People](https://secret-bass-765.convex.site/?style=person). No backend changes. Both production checks confirmed SHA-256 matches for all 19 files, the home page and the People entry URL.

BrowserBear checked 13 hair choices through simulated turns and speech. Loose styles settled with no model rebuilds or WebGL errors. All 11 portrait links passed. The mouth and jaw checks found zero dark seam pixels in the tested regions at both angles across 12 skin tones. The comparison in `pg_people_hair_and_beards` now uses production captures. Evidence and the static build are in `../broski-3d-site-shots/2026-12-17-80e6e07c/`. The prior static files remain in `../broski-3d-site-shots/2026-12-17-b1666b44/release/`.
