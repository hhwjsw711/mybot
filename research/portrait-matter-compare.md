# Portrait Matter (Portrait.glsl) vs Emily: what it is and what to borrow

Research only, 2026-12-15. Nothing on the site was changed. Live site: https://secret-bass-765.convex.site
Source read: clone of https://github.com/gokayfem/portrait-matter at /workspace/research-portrait-matter (commit 3944497, 2026-12-14 21:11 +0300, which is 10:11 AM PT).

## 0. The one thing to know first

`original/Portrait.glsl` is **not a Shadertoy or WebGL shader**. It is a 3,277-line (about 178 KB) **GLSL 4.60 compute shader for offline Vulkan/Metal ray tracing**. Its header says it "Requires Vulkan rayQuery, accelerationStructure and bufferDeviceAddress", and that "The portrait is static." It builds a fixed front portrait of Leonardo DiCaprio from math: about 12.55 million triangles including individual hair ribbons. It then path-traces that mesh with 256 samples per pixel at 3200 x 4096. A browser cannot run it. The browser demo in the same repo is a separate interactive piece. It uses a pre-baked 3.7 MB mesh (`assets/cast.bin`) exported from the shader, plus WebGL 2 raster shaders (`src/matter.frag`, `src/cast.vert`) that cast the bust in 20 materials (jelly, marble, glass and so on) that you can poke, dent and shatter. It has no expressions, no mouth movement and no emotion.

**Verdict: skip as code or dependency. Borrow 4 or 5 cheap shading ideas** (see section 6).

## 1. What it is (read from source)

| Item | Finding |
| --- | --- |
| Language / stage | `#version 460`, `layout(local_size_x = 128)` compute, std430 storage buffers, `#extension GL_EXT_ray_query` for PASS 2 |
| Pipeline | PASS 0 emits vertices from parametric grids. PASS 1 computes normals and indices. Then the host builds a triangle BLAS/TLAS. PASS 2 traces and accumulates light per pixel. PASS 3 resolves: skin diffusion, tone, grain, sRGB. PASS 4 is the "build" film sequence (wire grid, clay, color, hair) |
| Hosts | `vulkan.cpp` (Vulkan 1.2 ray query) and `mac.mm` (SPIRV-Cross to Metal, "tested ... on an M4"). The kit README says "A single fragment shader editor such as Shadertoy cannot run this pipeline." |
| Geometry | Named curves: `head`, `face`, `orbitalPads`, `lips`, `lids`, `ear`, neck, chest, and 17 garment patches (collar, shirt, lapel, tie). Hair is ribbon grids of up to 73,500 strands-worth per grid |
| Shading | "A large key, bounce from the room and a narrower edge source." Soft shadows use ray queries (`block`). Per-channel wrap diffuse. A GGX-style `micro` specular. Red back-scatter on ears. Iris crypts and fibres. Wet lips |
| Cost | Offline. The 4K hero is 256 samples per pixel over 12.55 M triangles, with a 400 MiB accumulation buffer. The proof render is 800 x 1024 at 56 spp |
| Static? | Yes. The header says "The portrait is static." There is no rig, morph, blendshape, jaw or expression input anywhere |
| Origin | README: "an independent study based on the U.S. Department of State photograph taken during the Our Ocean conference on June 17, 2014." The author posted on X: "DiCaprio as code. GPT-6.3 Astra wrote him as a single GLSL shader" |
| License | **No LICENSE file** in the repo (`raw.../LICENSE` is 404). No license or copyright notice in the README, the shader or the kit README. Treat it as all rights reserved |

## 2. How our rendering works today (read from src)

- **Realistic** (`src/person-real-shaders.ts`, `person-real.ts`): rasterized mesh, GLSL ES 3.00 (`#version 300 es`). The skin shader uses three lights, **per-channel wrap diffuse** (`wrap=mix(vec3(0.58,0.30,0.20)...)`), a two-lobe GGX specular, a separate "diffuse sees blurred normal" path, pores, mottling, zone roughness (lips glossier), ear and nose translucency, a rim term and ACES. The eye shader refracts through a cornea (IOR 1.376), with iris fibres, a limbal ring, a pupil and lid shadow. Expressions are **GPU morph attributes every frame** (jaw, blink, smile, brow), driven by feelings, emotes, assistant states, mimic and talk.
- **Feelings** (default style, `src/engine.ts`): a stylized bust with rim glow and a 1-bit dither look option. It is deliberately not photoreal.

## 3. Side by side

| | Portrait.glsl | Emily Realistic | Emily Feelings |
| --- | --- | --- | --- |
| Runs in browser | No (Vulkan/Metal compute + ray query) | Yes, WebGL2 | Yes, WebGL2 |
| Real-time | No, offline, minutes-class render (not measured) | Yes, every frame | Yes |
| Expressions / mouth / emotions | None, static | Morph-driven, tracked and chat-driven | Face-state driven |
| Any face | One fixed likeness (DiCaprio) | User-built faces via sliders | Stylized |
| Geometry | Procedural, 12.55 M triangles | Mesh + morphs | Mesh |
| License | None stated | Our own code | Our own code |

## 4. Pros and cons

**Pros**
- Very high-quality skin, eye and lip shading ideas, written out in readable GLSL with comments that give units in millimetres.
- Fully procedural: no texture downloads, so its techniques add no asset weight.
- The build film (grid, clay, color, hair) is a nice visual idea for a demo.

**Cons**
- It cannot run in our pipeline. WebGL2 has no compute shaders and no hardware ray queries, so it would need a full rewrite as raster plus baked or screen-space approximations.
- It is static, with one face. It does nothing for expressions, mouth sync or emotions, which are the core of Emily.
- It costs far too much for real time, especially on iPhone.
- No license, so copying code is legally unclear. It is also a real person's likeness based on a government photo, which we should not reuse.
- The browser demo's materials (jelly, marble, glass fracture) are a toy effect that does not fit a talking avatar.

## 5. UX, AX, DX

- **UX:** a material-sculpture toy is fun for a few seconds but hides emotion. Any borrowed realism must keep expressions readable on a phone screen. Subtle grain and softer skin help the look. Heavy blur or noise hurts readability.
- **AX (accessibility):** keep contrast between brow, eye and mouth shapes. Film grain and diffusion must be reduced under `prefers-reduced-motion` or low-power settings, and must not flicker.
- **DX (agent experience):** the file is a compute/ray-query program, so an agent or dev asked to "port it" would spend a lot of effort for no expression support. The useful part is about 150 lines of shading math, which is easy to reimplement independently.

## 6. Ideas worth borrowing (reimplemented, not copied), ranked

1. **Red-channel back-scatter on ears and nose** (`scatter += ... vec3(.138,.044,.027) * sat(-dot(geo, R))`). We already have an ear and nose translucency term. Tuning its red tint toward theirs is cheap. Impact: small to medium. Effort: tiny.
2. **Per-channel wrap widths** (`wrap = vec3(.196,.113,.063)`, so red wraps furthest). Ours already does this with wider values. Worth an A/B only. Impact: small. Effort: tiny.
3. **Soft highlight shoulder** (their resolve: `overflow/(1+overflow/.364)` above 0.636) instead of hard clipping. Compare against our ACES. Impact: small. Effort: tiny.
4. **Fine output grain plus dither before 8-bit** (`.0142*(grain-.5)`, plus a triangular dither). This reduces banding on skin gradients on phones. Keep it static and very low amplitude. Impact: small to medium. Effort: small.
5. **Screen-space skin diffusion**, a cheaper version of their 56-tap depth-limited bilateral blur (separable SSS). This needs a render-to-texture pass and float or half-float color buffers. On iPhone it costs fill rate. Only worth it as an optional "cinematic" toggle on desktop. Impact: medium on desktop. Effort: medium to large.
6. **Iris detail** (crypts, collarette, limbal pigment). Ours already has fibres and a limbal ring. Optional polish. Effort: small.
7. **Build-sequence reveal** for the queued Realistic demo (BRO-44): wire grid, clay, color, hair. This is a presentation idea only. Effort: medium.

## 7. Things to avoid

- Porting the compute or ray-query code, or shipping `cast.bin`.
- Copying shader text while there is no license.
- Using the DiCaprio likeness or the State Department photo.
- Adding the jelly, marble or glass fracture modes.

## 8. License notes

The repo has no LICENSE file and no license statement. By default, public code without a license is all rights reserved, so we may read it and learn from it but should not copy it. The ideas listed above are general rendering techniques (wrap lighting, SSS, grain), and we would write our own versions.

## 9. Overall verdict

**Skip** as code or a feature. It is an offline ray-traced, static portrait in a pipeline the browser cannot run, and it has no expressions. **Learn from** its skin, lip and eye shading and its film finish, as small optional polish after push to talk and the queued items.

## 10. Resources (checked: HTTP 200 unless noted)

- Repo: https://github.com/gokayfem/portrait-matter
- File: https://github.com/gokayfem/portrait-matter/blob/main/original/Portrait.glsl
- Live browser sculpture: https://gokayfem.github.io/portrait-matter/
- Build film: https://gokayfem.github.io/portrait-matter/original/Build.mp4
- Author's X post ("DiCaprio as code"): https://x.com/gokayfem/status/2132541014644576368
- Related studies cited in the README: https://github.com/gokayfem/glsl-studies
- Separable subsurface scattering (the real-time SSS approach): https://www.iryoku.com/separable-sss/ and https://github.com/iryoku/separable-sss
- WebGL overview (WebGL2 = OpenGL ES 3.0): https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API
- GitHub on repos without a license: https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository
- Our site: https://secret-bass-765.convex.site

## 11. Not verified

- I did not render Portrait.glsl. It needs Vulkan ray query or an Apple M-series GPU, and the box has neither. Render times are unknown.
- I did not open the live demo in a browser, and I did not measure its frame rate on iPhone.
- The GitHub API was rate-limited, so the license status comes from the cloned files (no LICENSE) and a 404 on the raw LICENSE URL. The GitHub page's license badge was not read directly.
- I did not benchmark any borrowed idea.
