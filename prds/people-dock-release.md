# People and playground controls release

2026-12-17 20:37 UTC

Wayne asked to publish the verified People hairline, beard and jaw shading changes with three adjustments to the playground. Remove the visible Emily heading, retain the live status, and make the bottom dock easy to hide and restore. Keep Move usable with the dock hidden. Position its joystick at the lower left, above the dock when the two would otherwise overlap.

Preserve avatars, shared links, active sessions, Clean view and existing keyboard controls. Check phone, landscape, compact desktop and wide layouts, including the panel, movement and keyboard focus. Verify the production build and compare its People rendering to the tested preview. Keep the previous static release for rollback. Publish only frontend files to secret-bass-765 and confirm both entry URLs and live controls in Chrome.

## Release

2026-12-17 20:57 UTC

Release 40c1efef-02ce-40ff-83c3-af1e8baaee6e is live. The renderer and its assets matched the verified preview after accounting for the new entry module filename. The local browser suite passed 340 checks, with simulated camera, microphone and voice services. Separately verified 19 viewport sizes. The production files, homepage and People URL matched the staged checksums. Live Chrome checks covered joystick input, restoring controls by button and keyboard, a 390 px phone layout, all 11 presets and 12 skin tones. Phone coverage used Chrome viewport simulation. No backend code, database changes or reference software shipped.

The approved package, SHA-256 manifests, previous release, test logs and report are in `../broski-3d-site-shots/2026-12-17-40c1efef`. The prior release is in `baseline`. The report is also available as Threadbear print `pg_emily_3d_live_controls_and_portr`.

## Lessons from the Blender clip

The [nine-second clip](https://x.com/0x_rody/status/2133656508944797999) shows an animated character with reference angles beside the viewport. The footage alone cannot verify a complete one-prompt build. I applied the inspection method to the released People renderer using one neutral pose, camera distance and light setup per look. The profile and rear shots make it easier to see where Mina’s hair ends clump together below the ears. Compare those ends during a slow turn before changing the whole hairstyle.

Separate geometry checks from material checks. [Hunyuan3D](https://github.com/Tencent-Hunyuan/Hunyuan3D-2) separates shape and texture generation. [TRELLIS.2](https://github.com/microsoft/TRELLIS.2) documents a Linux and NVIDIA workflow for asset generation. [UniRig](https://github.com/VAST-AI-Research/UniRig) predicts skeletons and skin weights. These might help with offline prototypes. Emily relies on editable facial expressions, speaking poses and stored looks, which need their own validation. This was a documentation review. No external models, scripts or Blender services were installed or executed.
