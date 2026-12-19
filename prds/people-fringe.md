# Long hair and close portraits

2026-12-19 16:50 UTC

Add an editable adult portrait with a soft fringe. Use the supplied stills and [Sam V2](https://github.com/CharlieDreemur/Anyone3D/releases/tag/sam-showcase-v2) for visual comparison. Keep the existing browser renderer, save keys and motion controls. Check strand separation on long cuts, mouth depth, nose lighting and lip highlights at rest, during speech and from both sides. Compare real frames and test saved links before release.

## Local review, 2026-12-19 16:57 UTC

Hana uses cut 18, appended after Low bun. Existing IDs remain stable. The fallback mesh uses Long. Compare Hana with Long and Long fringe using identical turns and speech. Check the hair part, temple, shoulder contact, nasal wings, highlights on the lower lip and transitions between enamel and tongue. The part and temples still look more uniform than the reference.

[SkinTokens](https://github.com/VAST-AI-Research/SkinTokens) describes how a skeleton and vertex weights work together. Here each pair of hair ribbon vertices shares one rest guide for shoulder weighting and collar side. A test with the Long cut found a pair whose edges straddled the front and back boundary. The renderer reuses the blink attribute on scalp cards while keeping eyelash deformation separate.

Both repositories were read as references only. No code, weights, skills, Blender scenes or dependencies were imported. Keep third-party tools out of the app and review upload permissions and file handling before considering any external rigging pipeline.
