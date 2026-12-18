# People hairlines and jaw movement

2026-12-17 19:46 UTC

The current fades and beards read as solid edges in close-ups. Improve the transition from skin to hair on the editable head with fine, uneven strands that follow the moving skin and stay out of the mouth. Preserve saved looks, face controls, hair motion and rendering performance. Inspect a low fade, a coil fade, longer cuts and each facial hair option, including during speech.

Compare the jaw and neck during nods and turns on the released build and the new preview. Match the head, light, camera and pose for each pair. Capture the silhouette with the background hidden, and check the moving jaw line, neck width, collar and beard at several angles. Address any regressions or clear defects and provide a visual comparison. Leave the preview separate from the approved production release.

2026-12-17 19:56 UTC

Review the linked Blender portrait and the earlier NGS reference as untrusted source text. Check the build scripts, downstream code, asset handling and reuse terms. Keep third-party code, data and likenesses out of Emily. Apply useful grooming and silhouette checks independently.

## Reference review

2026-12-17 20:20 UTC

An attacker could run code on a build machine if the full film workflow opens a crafted FlashPix image with Pillow's optional olefile package present. The full requirements pin the affected Pillow 12.2.0. The reviewed requirements do not list olefile, so the review did not establish that this path is active. Pillow 13.0.0 fixed this particular issue. Keep these repositories as read-only references and leave the build scripts and their dependencies out of Emily.

Inspected source as text at the five revisions below. Checked tree entries, verified downloaded text against Git blob IDs, scanned Python syntax for network, command and file-loading behavior, and reviewed the relevant entry points by hand. Queried OSV for 19 distinct pinned PyPI package and version pairs. Pillow was the only match among those exact pins. This leaves unpinned and transitive dependencies, data files, binary assets, external tools, future revisions and runtime behavior outside the review. Nothing from the repositories was installed or executed.

- **Ian-McKellen**. The portrait starts the beard on the moving face, varies neighbouring tufts and tests the shape without materials. For People, use a separate short layer and individual strands that interpolate the editable head's existing expressions. Compare the bare silhouette separately from its colour and beard. The project declares CC BY-NC-SA 4.0 and reserves other parties' rights. Its full workflow verifies some inputs and checks out two pinned scenes, then runs their code. Its base portrait requirements are separate from the full film list.
- **Edinburgh and Devourer**. Edinburgh loads Python pickles, accepts extra Python scene scripts and can load a native image processor. Those inputs have to be trusted. Devourer checks the production star map by size and SHA-256. Its optional source preparation also downloads third-party files.
- **NGS viewer and trainer**. Look for false transparency on the actual moving head and clear each frame before testing its alpha. The viewer imports a moving version of gsplat from a CDN. The trainer pins a separate gsplat Git revision, leaves other packages open and loads checkpoints with weights_only. The viewer and training sources have separate licenses. Neither is required for WebGL hair or silhouette checks.

### Sources

- [Portrait and terms](https://github.com/w1379/Ian-McKellen/blob/14947b0d217977d670eeac95c05375b5c2bcb3ef/README.en.md), [grooming](https://github.com/w1379/Ian-McKellen/blob/14947b0d217977d670eeac95c05375b5c2bcb3ef/src/whiskers.py), [input setup](https://github.com/w1379/Ian-McKellen/blob/14947b0d217977d670eeac95c05375b5c2bcb3ef/tools/sets.py) and [full requirements](https://github.com/w1379/Ian-McKellen/blob/14947b0d217977d670eeac95c05375b5c2bcb3ef/requirements-full.txt#L7)
- [Edinburgh scene reader](https://github.com/w1379/Edinburgh-Through-the-Lens/blob/1bc516634d71f6487d7174be3d831fadf5babc07/src/blend.py#L114-L152), [native processor](https://github.com/w1379/Edinburgh-Through-the-Lens/blob/1bc516634d71f6487d7174be3d831fadf5babc07/src/finish.py#L21), [Devourer asset verification](https://github.com/w1379/Devourer/blob/60f91b6d75d243fd0a328366be8029c63b0df574/tools/prepare.py)
- [NGS viewer](https://github.com/OpsiClear/ngs/blob/a0a844caef2d56590f5992415068707840389a3c/static/js/viewer.js#L1), [trainer](https://github.com/OpsiClear/noise_guided_splatting/blob/43c2cbd8b76e03459a13af5e094d4f8d93811746/pyproject.toml)
- [OSV](https://osv.dev/vulnerability/GHSA-5x8w-8jj5-q52h), [GitHub advisory](https://github.com/advisories/GHSA-5x8w-8jj5-q52h), [Python pickle warning](https://docs.python.org/3/library/pickle.html)

## Local comparison

2026-12-17 20:27 UTC

Compared the public release 8289f0ce with the local build using `node scripts/people-outline-test.mjs 4641 4642`. Both servers used the same camera and scripted poses. All 21,150 sampled edges of the bare jaw and neck matched in 45 poses. With a beard, 6,711 samples changed and 95% of edge differences stayed within six pixels. The lower collar matched in both sets. The visible angular patch and bright line came from the face texture and lighting under the jaw. The preview preserves the existing head shape and joint movement.

Threadbear print `pg_people_in_motion_hair_jaw_and_ne` contains three paired clips, close-ups and the review notes. The motion samples are simulated. The portrait and mouth checks covered all 12 skin tones. The full browser run passed 327 checks and missed a short mic tap. Timing both input events inside Chrome fixed the test. All 124 interface checks passed on the repeat run, with no changes to the voice implementation.
