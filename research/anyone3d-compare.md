# Anyone3D vs Emily: portrait-to-3D head, and what to borrow

Written 2026-12-15 (Pacific). Research only. No source files were edited. The clone is at /workspace/research-anyone3d/Anyone3D (commit a93933c).

## 0. The short answer

**Anyone3D is not a browser product and not real-time.** It is an agent skill (SKILL.md) that drives **Blender on a desktop or server**, plus optional paid cloud services.

- **Input:** one portrait photo.
- **Output:** an editable **Blender file (Head.blend)**, not a web asset.
- **Where it runs:** desktop/agent side. It needs Python 3.10+ and Blender (tested with Blender 5.2.5 LTS). It does not run in a phone browser or on iPhone.
- **Animation:** the generated head has only **two facial shape keys, `smile` and `jawOpen`** (scripts/head.py `evaluate`/`activate`, lines ~73-98). The showcase Sam .blend has five sliders (Smile, Open, Blink, Frown, Sad).
- **Relation to Emily:** its head is a dense scan-style mesh (Sam's source GLB had about 4.8 million triangles) that is not our topology. It has no ARKit blendshapes and no web export. It **cannot drive Emily's head.bin morphs directly.**

## 1. What Anyone3D is

From the README and SKILL.md:

1. **Expression sheet (GPT Image).** The agent attaches the portrait to a fixed prompt (references/prompt.md) and asks GPT Image for one 3:1 sheet. It shows three front views: **smile, relaxed closed mouth, open mouth**. The agent splits the sheet into three PNGs and checks them for identity drift, scale, clips and wrong expressions.
2. **Human approval gate.** The agent shows all three images and **stops until the user explicitly approves that revision**. Approval is tied to a SHA-256 digest of the revision (scripts/sheet.py `approve`, `verify`). A changed sheet needs a new review. This is enforced in code.
3. **Starting mesh.** One of three:
   - an existing GLB;
   - **Tripo** image-to-3D (optional, recommended), which uploads only the closed-mouth PNG, after separate consent for upload and charges;
   - a **local approximation** (scripts/baseline.py) that estimates skull depth, ears, hair and the back of the head from the front image.
4. **Fit and rig in Blender.** The agent marks pupils, nose, mouth seam and chin (scripts/marks.py, examples/sam/points.json). Blender aligns the mesh, cuts the lip seam, builds teeth, gums and tongue (scripts/oral.py), and creates the smile and jawOpen keys. It checks that no triangles flip across 7 pose mixes, and delivers five review renders.
5. **Licenses and dependencies.**
   - Code: **MIT** (Copyright (c) 2026 CharlieDreemur).
   - Python: Pillow.
   - Node (optional): three 0.187.0, only for the optional mesh-reduction pre-pass.
   - Blender: GPL. It is used as a tool, and its output is not affected by Blender's licence.
   - **GPT Image and Tripo are hosted paid services.** Their own terms govern the images and generated meshes. I could not read Tripo's terms (403 on fetch).
   - **There are no model weights in the repo.**
6. **Maturity.** A new repo, one author, a Codex-style skill, with tests (smoke, sheet, oral, tripo, baseline) and a GitHub workflow. The post links the repo with no text. Its card reads "A portrait to an editable 3D head in Blender". I did not count stars.
7. **Speed.** Not stated. A Tripo API fetch timeout of 900 s is allowed, and the fit is iterative, with drafts at 512 px and then refinement at 768 px. Treat it as **minutes to much longer per head**, and not interactive. I did not run it (it needs Blender, and it would be heavy while another worker tests).

## 2. Ours, for comparison

- **Realistic look (1.25.5 and later).** A lazy-loaded **CC0 MPFB2 / MakeHuman head** (head.bin in public/person-real), drawn with raw WebGL2.
  - Shape sliders map to morphs, with a 140 ms debounce.
  - Expression morphs are GPU attributes: jawOpen, blinkL/R, smile, browUp, squint, surpL/R, browDown, frown, pucker (person-real.ts `EXPR`, L100).
- **Edit person / face builder (1.25.0).** Ten creator tabs (skin, face, eyes, brows, nose & mouth, hair, glasses, hat, age, body), Randomize, saved looks and share link. **No photo-to-face feature is live.**
- **Clone mode (photo on the face), 1.21-1.22.**
  - It took a photo with consent, aligned it with MediaPipe Face Landmarker, and drew it onto the head as a flat texture.
  - Wayne asked to remove it ("Remove the clone features, it's terrible", pt55u), and it was removed in 1.25.1.
  - Any photo-likeness idea has to beat that result.
- **Copy face.** MediaPipe FaceLandmarker, on-device, drives head, blinks, mouth and 4 feelings. See research/visi-compare.md.

| | Emily | Anyone3D |
|---|---|---|
| Input | Sliders, randomize, share link | One portrait |
| Runtime | Browser, iPhone, real time | Blender, desktop/agent, offline-ish batch |
| Output | Live rigged avatar | Head.blend, five renders |
| Facial rig | 11 expression morphs plus shape sliders | 2 shape keys (smile, jawOpen); the showcase has 5 sliders |
| Identity from a photo | None live (Clone removed) | Yes, from a generated reference sheet and optional Tripo mesh |
| Cost/privacy | On-device | Portrait goes to GPT Image; closed-mouth image may go to Tripo; possible charges |
| License | Our code; MPFB2 head CC0 | MIT code; third-party service terms apply |

## 3. Pros and cons

**Pros**
- It is a real likeness pipeline: it models the mouth interior (teeth, gums, tongue) and separates the lips, which is where open-mouth expressions look wrong on most heads.
- The **approval gate** before spending time or money on a generated likeness is a good product pattern.
- It has a **local, offline fallback** (the approximation) when the paid mesh route is declined.
- It checks **flipped triangles and shape-key travel** across mixed poses, which is a good QA idea for morphs.
- It sends only the closed-mouth image to Tripo, not the portrait.

**Cons**
- It needs Blender and an agent, so it is **not usable on the live site or an iPhone**.
- Its facial rig is weaker than ours: 2 shape keys against our 11 morphs plus Copy face.
- It depends on paid third parties (GPT Image, optional Tripo) and sends the user's face to them.
- Output is huge (Sam's scene is a 243 MB .blend; the source scan is millions of triangles).
- Identity drift is possible because the expression sheet is AI-generated. The approval step exists because of that.
- No speed numbers.
- It overlaps with a feature Wayne already rejected (Clone, a photo likeness).

## 4. Why or why not, and what I'd do

- **Why not integrate it:** it cannot run in the browser, its rig doesn't match head.bin, and its output is far too heavy for phones.
- **Why learn from it:** the checks, the approval gate, the mouth interior and the "reference sheet" idea are transferable.
- **What I'd do:** do not add Anyone3D. Borrow a few small ideas. Treat photo-to-3D likeness as a **pass** unless Wayne asks for it again, because he removed Clone.
  - If he ever wants likeness again, use a **different approach than Clone's flat texture**: fit our MPFB2 head's shape parameters to the photo's landmarks (a parametric fit to one head we already ship), which keeps one rig, one topology and iPhone performance.
  - That would stay on-device: MediaPipe landmarks already exist in camhub.ts.

## 5. UX, AX, DX

- **UX:**
  - Best likeness UX on a phone would be: take or upload a photo, show the fitted result next to the photo, and let the user nudge sliders. No upload, no waiting minutes, no paid step.
  - If a generated image is ever shown, use Anyone3D's "show the three, wait for approval" step, with a clear "this is an AI approximation" note.
- **AX:**
  - Anyone3D shows a good agent workflow: explicit stages, digest-bound approvals, resumable jobs, and consent separate for spending and uploading.
  - For an agent that builds Emily looks, expose "set these sliders" and "describe the look" as tools, keeping our existing share link as the exchange format.
  - Never let an agent send a user's photo off-device without a specific yes.
- **DX:**
  - Borrow its pose-mix checks: render each morph and pairs of morphs, and test for flipped triangles and enough travel. We can do this as a script on head.bin offline.
  - Keep jobs resumable and versioned the way its JOB/v01, v02 drafts are.

## 6. Ideas ranked by impact and effort

Effort: S = under half a day, M = 1 to 2 days, L = 3 or more days.

| # | Idea | Impact | Effort | Where in our code | Verdict |
|---|---|---|---|---|---|
| 1 | **Morph QA script:** for every expression morph in head.bin, and for pairs (smile + jawOpen, blink + squint), check for flipped triangles, degenerate faces and minimum travel. This mirrors Anyone3D's `evaluate` | Medium. It catches bad morphs before a release (the wink closure issue was one) | S | New scripts/morph-qa.mjs reading public/person-real/head.bin; run in CI-like checks | **ADD** |
| 2 | **Mouth interior:** make sure teeth, gums, tongue and a dark mouth interior show when the jaw opens in Realistic, with lip separation | Medium-high for realism and talking | M | person-real.ts / person-geo.ts, and head.bin if new geometry is needed | **PASS until checked.** I did not verify what Realistic shows inside an open mouth today |
| 3 | **Approval/preview gate for any generated or uploaded likeness** (show result, user approves, revision tracked) | Medium, only if likeness returns | S | Future feature only | **PASS** (no such feature now) |
| 4 | **On-device photo-to-face fit:** MediaPipe landmarks -> fit MPFB2 shape sliders (face width, jaw, nose, mouth, eyes) -> show and let user adjust. No upload, same rig | High if Wayne wants likeness; but he removed Clone | L | camhub.ts (landmarks exist), person-params.ts, person-ui.ts, person-real.ts | **PASS**: only if Wayne asks again |
| 5 | **Reference expression sheet** (generate smile/closed/open references with an image model) to tune our morphs | Low for the app; useful as an offline art reference | M | Offline only | **SKIP for the product** |
| 6 | **Use Anyone3D/Tripo heads as Emily's head** | Negative: heavy meshes, 2 shape keys, no ARKit morphs, different topology, paid upload | L | n/a | **SKIP** |
| 7 | **Run Blender or Tripo from Convex** | Negative: server, GPU/desktop tool, cost, privacy | L | n/a | **SKIP** |

## 7. Overall verdict

**SKIP integrating Anyone3D. ADD the morph QA script. PASS on everything likeness-related unless Wayne asks again.** Anyone3D is a Blender agent pipeline for making one offline rigged head from a photo. It is impressive as a workflow and weak as a rig (2 shape keys). It doesn't help iPhone or real-time avatar work, and it conflicts with the earlier "Clone is terrible" decision.

**License notes:** the code is MIT, so copying would require keeping the notice. Its ideas (approval gate, pose-mix checks) need no licence. Third-party outputs (GPT Image, Tripo) carry those services' terms, which I did not verify. The MPFB2 head we use is CC0 per task.md.

## 8. Resources (HTTP status checked)

- Repo: https://github.com/CharlieDreemur/Anyone3D (200)
- Post: https://x.com/charliedreemur/status/2132830301953180117 (read via https://api.fxtwitter.com/CharlieDreemur/status/2132830301953180117)
- Sam scene release: https://github.com/CharlieDreemur/Anyone3D/releases/tag/sam-showcase-v1 (200)
- Sam 360 video: https://raw.githubusercontent.com/CharlieDreemur/Anyone3D/main/media/sam-360.mp4 (200)
- Tripo API pricing: https://developers.tripo3d.ai/en/pricing (200)
- OpenAI image generation docs: https://platform.openai.com/docs/guides/image-generation (200)
- OpenAI services agreement: https://openai.com/policies/services-agreement/ (200)
- MPFB: https://static.makehumancommunity.org/mpfb.html (200) and https://github.com/makehumancommunity/mpfb2 (200)
- Blender licence pages returned 403 to my fetch: https://www.blender.org/about/license/ (not verified).
- Tripo terms returned 403: https://www.tripo3d.ai/terms (not verified).

## 9. Unverified

- Build time per head, and the quality of the local approximation.
- Tripo and GPT Image terms, pricing and data retention.
- GitHub stars and maturity signals.
- What Realistic currently shows inside an open mouth.
- Whether the MPFB2 head licence is CC0 beyond the task.md statement.
