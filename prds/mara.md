# Mara portrait prototype
2026-12-17 02:49 UTC

Use one synthetic adult identity as the People quality benchmark. Bind a photographic skin reference to the neutral 3D mesh. Preserve the separate eyeballs, eyelids, hair and moving mouth. Compare neutral, smile, blink, pucker, speech and a tracked head turn. Check saved looks and phone-width rendering. Leave production unchanged.

## Implementation and limits

Use the neutral mesh coordinates to sample a synthetic portrait. Mask the animated eyes, brows and mouth. Keep the skin control optional, preserve saved links and keep editing available while the texture loads. Use the existing rig for asymmetric expressions, camera tracking and speech. This local prototype does not reconstruct head geometry or train Gaussian splats.

## Repeatable review

Select People and Mara, reset the camera and check the hairline and jaw from the front and at 30 degrees. Record the same sentence with captions. Compare lip closure, rounded vowels and open vowels. Test a one-sided smile, blink and pucker. Calibrate Copy face and tilt each way. Compare a 390px editor with the desktop portrait.
