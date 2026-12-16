# Realistic Person: research and build plan (charbaby + @jgrebski post)

Research only, Dec 14, 2026, PT. No app code under src was edited and nothing was deployed. charbaby cloned to /tmp/charbaby at commit 047e164 (Dec 14, 2026, 11:01 AM PT). MPFB2 data read from a sparse clone in /tmp/mpfb2-data and the CC0 system assets pack.

Live site: https://secret-bass-765.convex.site

Wayne's ask (pt63u): "I want my people avatar to look more real, more human, versus like a Nintendo game. So, I don't care if you have to start over, like the options, but make it more realistic. Learn from the link I posted." And the post https://x.com/jgrebski/status/2132579816498925906 plus https://github.com/directed-games/charbaby.

## 1. The X post

- Author: @jgrebski (Jacuńa, "Indy solo game dev using AI"). Posted Dec 14, 2026, 12:53 PM PT. At read time: 107 likes, 8 reposts, 177 bookmarks, about 4.9k views, 8 replies.
- The post text: "Ok, here it is. Reference photos → rigged, relightable 3D characters. Local, headless, MIT, CC0 base meshes. Here's what charbaby does today, and everything we (that means you too) still need to fix." It links an X Article, "Introducing charbaby: Reference Photos to Rigged, Realistic 3D Characters (Local, Headless, MIT)".
- Article content (read in full): AI 3D generators give "slop" or triangle soup with baked shadows, no rig, no blendshapes. charbaby is a headless CLI and MCP server that turns reference photos (front, three-quarter, profile, back, optional eye close-ups and expressions) into a rigged, relightable, animation-ready character for Three.js / WebGPU, Blender / Cycles and Unreal. Six stages: ingest (MediaPipe 478 landmarks, segmentation, Gabor hair fields, Marigold normals), base mesh (mpfb2_hd_v1 or vitruvian_cc0_v1, fixed quad topology, 53 bones, 67 morphs = 52 ARKit + 15 visemes, 4-layer eyes: iris, cornea, eye occlusion, tearline), face fit (multi-view PyTorch optimization, deformation transfer of the 67 morphs), skin (4K de-lit PBR maps), hair (2,048 B-spline guides, up to 125K strands, several render targets), eval and delivery (glTF conformance, LOD0-4, GLB/FBX/USD). Browser target: Three.js WebGPU TSL materials, "1440p at 60 fps", "123.5K tris, 67 morphs / 53 bones, 59.9 fps".
- Author's own status: "work in progress ... nothing has passed independent human visual review yet (or what it's passed form me it's failed)". Working: deterministic fitting, topology, 4K skin baking, glTF conformance, WebGPU rendering. Open: "Hair is still trash", eye canthus, tearline and wet caruncle, oral polish, wrinkle maps, neck and shoulder deformation.
- Article images (viewed): a bald grey-blue head with makeup and realistic eyes; a 5-panel sheet (clay, normal, albedo, wireframe, clay profile); a 3-row, 6-view hair comparison (development reference bob vs "archived Cycles" vs "Cycles") where the result hair looks like a pale sculpted shell, not strands; a lighting strip (neutral diffuse, hard side, backlight, daylight, low light); an expression strip (neutral, blink, smile, jaw open, neck turn). The faces read as real human anatomy, but the skin is a flat grey-blue clay tone and the eyes look slightly doll-like in the strips.
- Author replies in the thread: posted the corrected GitHub link (the article text points to directed-games/directed-charbaby, an old link); "it should fit on a 10GB" (answering a 12 GB VRAM question); thanks to a contributor.
- Other replies: "Github gone?" / link broken (before the fix); "Local + MIT is the right call"; a Unity-team note; someone submitted hair PRs built from procedural hair equations; a question about hair compare sheets.
- Note: the article lists a GitHub link that did not work at first; the repo that clones is https://github.com/directed-games/charbaby.

### Post verdict for Broski: Pass on adopting; learn from it
- Pros: MIT code and CC0 bases; the right ingredients for realism (clean human topology, ARKit morphs, separate eye layers, de-lit PBR skin); honest about its defects; browser delivery is a stated goal.
- Cons: it is an announcement of an offline photo-to-character pipeline, not a runtime avatar or a customizer; it needs Python, Blender 5.3 with MPFB2 and ideally an NVIDIA GPU; the author says it has not passed visual review and hair is weak; its browser path is three.js WebGPU.
- What we would do: use it as a reference for how realistic heads are built (base mesh + morphs + layered eyes + PBR skin), not as something to run or ship.
- UX: users want to pick options and see a human face; a photo-fitting pipeline is a different product. AX: keep Person a small named-parameter record. DX: keep raw WebGL2.
- Lessons: realism comes mostly from correct human anatomy and from material response (skin, eyes), not from triangle count alone; relightable skin (no baked shadows) matters; judge by human eyes, not metrics ("Tests pass" is not "it looks right").

## 2. charbaby, studied

**What it is.** A Python 3.12 package (plus Blender scripts in blender/, optional Rust core, and three browser JS files in web/). Input: reference photos. Output: GLB, FBX, USD. It is not a web app and does not include a character customizer.

**License.** LICENSE is MIT (c) 2026 charbaby contributors. LICENSES.md: MPFB2 base mesh and targets are "CC0 assets (MPFB2 add-on code GPL)"; Vitruvian base "CC0 assets"; Blender GPL (tool only); MediaPipe Apache-2.0; Marigold weights "OpenRAIL-style - check"; several models marked TEST ONLY (non-commercial or restricted). The README says four hair pieces were withheld for provenance (scalp rectified-flow prior, UE groom Alembic exporter, CUDA tile rasterizer, legacy scalp templates). LICENSES.md also says "Marigold weights and MPFB2 target provenance also need confirmation before shipping". Separately, MPFB2's own LICENSE.md (github.com/makehumancommunity/mpfb2) says its assets, including base mesh, targets, textures, clothes, rigs and expressions, are CC0 1.0, and the MakeHuman FAQ says you may build your own character generator from them. So: charbaby code MIT; use MPFB2 assets directly from MakeHuman under CC0 rather than trusting a derived copy.

**Assets in the repo.** No character head, body or skin texture is shipped. The only meshes are 6 hair-card GLBs in benchmarks/hair/library/v5/*/ (each 124,940 bytes, 1,680 triangles, 1,920 vertices, 120 cards, one material, no images, skinned with JOINTS_0/WEIGHTS_0), plus .cbhair and .usda files. assets/ holds face_landmarker.task (3.7 MB) and a landmark map. The MPFB2 and Vitruvian bases are generated by Blender (blender/build_base_hd.py) or fetched to .cache, so there is no ready-made realistic head to drop into Broski.

**Rendering stack.** Offline: Blender 5.3 / Cycles. Browser: web/charbaby-materials.js ("Zero-dependency Three.js (0.187+)"), web/charbaby-materials-webgpu.js (imports three/webgpu and three/tsl), web/charbaby-hair-webgpu.js (own WGSL renderer, falls back to canvas2d cards). The materials upgrade glTF materials tagged with extras.charbaby. The shading maths is plain and can be rewritten as GLSL for raw WebGL2; the files themselves need three.js.

**How it gets realistic humans (from the code):**
- Base mesh: CC0 MPFB2 HD at subdivision 1, 53,514 vertices (docs/bald_head_photoreal_process.md), quad topology, 67 morphs. Raw MPFB2 base.obj (measured): 19,158 vertices, 18,486 quads; body group = vertices 0-13379; head and neck above y=3.0 in MakeHuman units = 5,993 vertices, 5,946 quads.
- Morphs: identity from MPFB2 targets; expression from 52 ARKit + 15 visemes. Vitruvian maps ARKit names to its FACS morphs (blender/build_vitruvian_cc0.py, ARKIT_AND_VISEME_RECIPES). MPFB2 ships FACS-style expression units in src/mpfb/data/targets/expression/units/{african,asian,caucasian}/ (34 files for caucasian: eye closure, brows, mouth open, corner puller, pursing, and so on), not ARKit-named targets, so ARKit mapping would be ours to write.
- Skin: baked 4K PBR maps (de-lit albedo, normal, roughness, thickness, cavity AO, zone masks). Shader buildSkinMaterial in web/charbaby-materials.js: MeshPhysicalMaterial, roughness about 0.56, specularIntensity 0.48, clearcoat oil layer (0.16, roughness 0.28), sheen 0.22; 10-zone roughness/SSS multipliers from a zone mask; cavity AO; distance-faded micro-pore normal tiled 26x; chromatic wrap-diffuse SSS (falloff about 0.85, 0.34, 0.28, strength 0.38) with a grazing term; wrinkle flush tint. The WebGPU version adds backlit transmission and clamps roughness to 0.40-0.88 "ZERO plastic nose/scalp specular". SSS here is a cheap wrap approximation, not a screen-space blur.
- Eyes: blender/build_eyes_hd.py build_4layer_eyes: iris/sclera sphere (radius x0.985, iris plane recessed), cornea sphere (x1.015, front bulge), occlusion shell, tearline strip along the lower lid. Procedural 1024 iris texture with radial fibers, collarette, limbal ring. Runtime: cornea is near-invisible glossy (opacity 0.03, IOR 1.38, clearcoat); iris shader does view-dependent parallax refraction (refract with 1/1.38), iris tint, inner ring, dark limbus, pupil, sclera warmth at corners; eye occlusion is a multiply shadow from the upper lid and corners; tearline is a Fresnel wet line (IOR 1.35). MPFB2 system assets also include a high-poly eye (1,064 vertices) and 1024x1024 eye textures, CC0.
- Hair: strand-first pipeline with derived cards (src/charbaby/hair/canonical_cards.py). Hair cards use two passes (opaque core with alpha test 0.62, alphaHash fringe), dual-lobe Kajiya-Kay (powers 96 and 28), tangent from UV derivatives plus a flow map, root-to-tip color, per-strand jitter. docs/hair_runtime_support.md: browser budgets verified only on an RTX 4090 desktop; "mobile/iGPU budgets are NOT certified". Author calls hair the weakest part.
- Lighting and tone: studio rigs in Blender; Cycles parity uses AgX. The WebGL materials rely on three.js lights and environment. No HDR environment is shipped.

**Portability to raw WebGL2.** Techniques: yes, all of the shader ideas above are standard fragment maths. Assets: none of the realistic head assets are in the repo. Running charbaby on the box: no Blender and no GPU here, and it targets Windows/PowerShell, so producing a character with it here is not practical as-is. License: code reuse allowed under MIT with notice; realistic meshes should come from MPFB2 under CC0.

## 3. Why Person looks like a game character today (checked in code)
- src/person-geo.ts builds the head from an SDF recipe (ellipsoids and capsules blended with smin) meshed by rays. SDF blends give soft, rounded, toy-like forms without the bony landmarks, lid rims, lip volume and ear structure of a real head.
- shapeOf uses a stylize default of 60: eye radius R = 0.107 * ... * (0.88 + 0.3 * st), nose size scaled by (1.05 - 0.25 * st). Bigger eyes and a smaller nose push toward cartoon.
- Eyes, brows, lips, lashes are drawn as flat SDF decals on the head surface in the fragment shader (person-gl.ts, uMat 0 and 1). Real eyes sit in sockets with lids wrapping a sphere; decal eyes read as painted.
- Skin uses wrap lighting with a warm terminator (shadeSkin), GGX and ACES-fit tonemap. It is good but has no per-region roughness, no cavity AO texture and no thickness-based transmission.
- Expressions are a small set: jawOpen moves the jaw in the vertex shader (uJaw), smile/frown change the mouth SDF, blink/squint/wide change lid SDFs. No morph targets.

## 4. Options ranked

| Rank | Option | Effort (estimate) | Quality ceiling | Mobile | Download size | License risk | Keeps options and share links | three.js? |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | (b) CC0 human base mesh (MPFB2) with morph targets, plus realistic skin, eye and hair shaders written in raw WebGL2, learning from charbaby's shaders | About 2 to 3 weeks of build-and-review cycles | High: real anatomy, real morphs; limited by mobile texture budget and by hair | Good if the head is kept near the base resolution (about 12k triangles for head and neck) with 1-2K textures | Rough estimate 1.5 to 4 MB of mesh and textures, loaded only when Person opens | Low: MPFB2 assets CC0; charbaby ideas/code MIT | Yes: same P_DEFS keys drive morph weights | No |
| 2 | (a) Keep our SDF head, port charbaby shading (SSS wrap, zones, pores, layered eye look) and push stylize down | About 3 to 5 days | Medium-low: better skin and eyes, but the SDF shape stays soft and toy-like | Best (no new assets) | None added | None | Yes | No |
| 3 | (c) Adopt charbaby itself | Unknown; needs Blender, MPFB2, GPU pipeline offline, then three.js runtime | Potentially high later, but author says not visually signed off and hair is weak | Unproven on mobile | Large (three.js plus 4K maps) | Medium: provenance items still open per its own docs | Poor: it fits photos, not sliders | Yes, breaks the rule |

Recommendation: option (b). Option (a) can be a quick interim if Wayne wants a visible improvement sooner, but it will not remove the Nintendo feel because the shape is the problem. Option (c) is skipped.

## 5. Build plan for option (b)

Goal: a realistic human head and the existing neutral bust, driven by the same Person options, saved looks and share links.

### Step 0. Spike (1 day), decide go/no-go with Wayne
1. Download MPFB2 base.obj (CC0) and a small set of targets. Offline script (Python on the box, no Blender needed): read OBJ, keep body vertices, cut below the upper chest, keep UVs.
2. Export a compact binary: positions (int16 quantized), normals (int8), UVs (uint16), indices (uint16 or uint32), morph deltas (int16). Record file sizes.
3. Render it untextured in a throwaway WebGL2 page and compare with today's Person. Show Wayne before building further.

### Step 1. Offline asset build (tools/, not shipped)
- tools/person-real/build_mesh.py: parse base.obj and mesh_metadata/basemesh_vertex_groups.json; drop helper geometry (helper-*, joint-*); keep helper eyes only if using MPFB eyes; cut the body below the chest with a clean loop; recompute smooth normals; export public/person/head.bin.
- Neutral body: keep the 1.25.3 neutral bust rule (pt60u). Either keep our bust mesh (bodyMesh in person-geo.ts) and blend the MPFB neck into it, or take the MPFB neck and shoulders and shape them to the neutral bust profile. Do not use gendered macro or breast/torso targets.
- Morphs for options, from MPFB2 targets (CC0): head (head-scale-horiz/vert/depth, head-oval/round/square), jaw and chin (chin targets), cheeks (cheek targets), ears (l/r-ear-scale), eyes (l/r-eye-scale, height), nose (nose-scale-depth, nose-width1, nose-scale-horiz), mouth (mouth targets for width and lip volume), age (head-age-incr/decr and macrodetails age targets; use non-gendered or averaged targets so no male/female body type appears).
- Expression morphs: build ARKit-named morphs from MPFB2 expression units (for example eye-left-closure for eyeBlinkLeft, mouth-open plus jaw for jawOpen, mouth-corner-puller for smile, brows-*-inner-up for browInnerUp). MediaPipe FaceLandmarker in camhub.ts already returns ARKit names, so camera mimic can drive them.

### Step 2. Runtime loader and morphs (new src/person-real-mesh.ts)
- Fetch head.bin lazily when Person is first shown; decode to typed arrays.
- Apply morphs on the CPU into a dynamic position buffer when sliders change (about 6k vertices, cheap), then recompute normals for changed vertices. Or apply in the vertex shader with morph data in textures if CPU proves slow.
- Map sliders: each P_DEFS key becomes a weight curve over one or more targets. Keep key order and ranges in person-params.ts unchanged, so old share links decode to the same look intent.
- stylize: keep the key; at low values it already means less cartoon. Default for the realistic Person should be low; old links keep their stored value but the realistic mesh ignores the cartoon eye enlargement.

### Step 3. Skin shader (new program or new uMat cases in person-gl.ts)
Learn from buildSkinMaterial (web/charbaby-materials.js) and buildSkinNodeMaterial (web/charbaby-materials-webgpu.js):
- Textures: albedo (skin detail without baked light), normal, packed map (thickness, cavity AO, zone roughness, zone SSS). Generate these offline from a CC0 MPFB skin or procedurally; keep each at 1024 or 2048 and compress to WebP.
- Skin tone: the 12 SKIN swatches tint or replace the albedo's base tone in shader (for example in a luminance-preserving way), so one texture serves all tones.
- Lighting: GGX with per-zone roughness (T-zone oilier, cheeks matte, lips moist), light oil clearcoat on T-zone and lips, chromatic wrap SSS with thickness, cavity AO in creases and nostrils, distance-faded pores (we already fade procedural pores by footprint), wrinkle normals driven by Age and by expression weights (compute_wrinkle_region_weights in src/charbaby/rig/wrinkles.py).
- Keep our existing 4x MSAA framebuffer, geometric specular AA and tonemap.

### Step 4. Eyes (new draws)
Learn from blender/build_eyes_hd.py (build_4layer_eyes, _build_uv_sphere_eye, _create_procedural_iris_image) and the iris/cornea/occlusion/tearline builders in web/charbaby-materials.js:
- Eyeball sphere with iris texture (procedural fibers or CC0 MPFB eye texture), recessed iris.
- Cornea dome: draw after the eyeball, write depth off, add a sharp catchlight and environment reflection; parallax-shift the iris UV by refraction (IOR 1.38).
- Lids: real lid geometry from the mesh; blink by morph, with the lid wrapping the eyeball. Occlusion shadow under the upper lid (multiply).
- Tearline strip on the lower lid with Fresnel wetness.
- Eye color from the 10 EYES swatches tints the iris.

### Step 5. Brows, lashes, lips, mouth interior
- Brows: alpha cards or thin geometry fitted to the brow ridge (MPFB2 system assets include eyebrow meshes, CC0), 6 brow styles mapped to shapes; brow color swatch.
- Lashes: alpha cards along lid edges.
- Lips: geometry from the mesh, lower roughness, moist highlight.
- Mouth interior: teeth and tongue meshes (MPFB2 system assets have teeth and tongue, CC0) shown when jawOpen > 0.

### Step 6. Hair, glasses, hats
- Hair: keep our 8 styles as geometry fitted to the new head, but make them read as hair: strand-like alpha cards or fine clumps, dual-lobe Kajiya-Kay as in buildHairCardMaterial (powers 96 and 28), root darkening, root-to-tip gradient. charbaby's own cards are 120 cards / 1,680 triangles each and bound to its heads, so use them only as reference. Realistic hair is the hardest part; plan a separate review with Wayne.
- Glasses and hats: refit anchors (eye line, ears, head top) to the new head; keep Forward/Backward cap.

### Step 7. Expressions and voice
- Map FaceWeights (person-gl.ts) ARKit names to morph weights; keep emotes, assistant states, lip-sync (jawOpen from audio) and mimic working.
- Blink timing and speech smoothing can follow ideas in src/charbaby/anim/lipsync.py (_synthesize_blink_curve, text_to_viseme_segments), rewritten in TS.

### Step 8. Test and release
- New scripts/v5x-test.mjs: loads realistic Person on desktop and iPhone 13 emulation, checks each option changes the mesh or material, old share links decode, saved looks load, no WebGL errors, frame time budget, asset bytes.
- Visual review by Wayne with screenshots from fixed views (front, three-quarter, profile, eye close-up). charbaby's lesson: metrics are not visual signoff.
- Regressions v49 down to v40. Backup, bump version, docs, deploy only under the stop line.

### Risks
- Download size and decode time on phones; mitigate with quantization, lazy loading and a loading state.
- Realistic hair and lashes are where realism usually fails (charbaby's author says hair is its weakest part).
- Uncanny valley: semi-real can look worse than stylized; review with Wayne at the spike and after the skin and eyes land.
- The current Person look disappears; keep a switch back to the stylized Person until Wayne approves.

## Sources read
- X post and article via X tools; replies via conversation search.
- /tmp/charbaby: README.md, LICENSE, LICENSES.md, docs/ROADMAP.md, docs/RESEARCH_AND_LEARNINGS.md, docs/bald_head_photoreal_process.md, docs/hair_runtime_support.md, docs/hair_license_provenance.md, web/*.js, blender/build_eyes_hd.py, src/charbaby/base/mpfb2_hd_adapter.py, hair card GLBs.
- MPFB2 GitHub data and LICENSE.md; MakeHuman system assets pack listing.
- /workspace/broski-3d-site/src/person-geo.ts, person-gl.ts, person-params.ts, person-ui.ts (read only).
