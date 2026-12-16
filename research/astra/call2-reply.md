The clumping, shared flow field and split highlights are good upgrades. The biggest risks are **depth ordering, under-layer placement and mobile fragment cost**. I’d prioritize these eight changes:

1. **P0 — Prevent translucent cards from occluding subsequent cards.** The draw state isn’t shown, but depth-writing fragments with `a=0.12` can create obvious holes. For an MSAA framebuffer, use alpha-to-coverage for hair instead of ordinary blending:
   ```ts
   gl.enable(gl.DEPTH_TEST);
   gl.depthMask(true);
   gl.disable(gl.BLEND);
   gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
   // draw hair
   gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
   ```
   Restore the previous state before drawing lashes. Verify `gl.getParameter(gl.SAMPLES) > 1`; otherwise use a cutout depth prepass plus blended color pass.

2. **P0 — Under-layer curvature is inaccurate.** The fixed `0.092` radius ignores scalp shape, and the lateral root jitter isn't curvature-corrected. This can bury or expose cards. Replace the `const q = ...` calculation with local ellipsoid curvature:
   ```ts
   const v = sub(add(root, scl(dir, dist)), p);
   const invR2 = HR.map(r => 1 / (r * r));
   const curvature = v.reduce((s, x, j) =>
     s + x * x * invR2[j], 0);
   const grad = Math.hypot(...p.map((x, j) =>
     (x - HC[j]) * invR2[j]));
   const q = add(add(p, v),
     scl(n, lift - curvature / (2 * Math.max(grad, 1e-6))));
   ```
   Prefer actual scalp-mesh projection if available; this remains a proxy approximation.

3. **P1 — Tied hair can initially flow away from the tie.** The generic backward/downward field is especially problematic on the rear scalp. In `toTie`, replace the `field` declaration:
   ```ts
   const toward = sub(tie, p0);
   const projected = sub(toward, scl(nn, dot(toward, nn)));
   const flow = clumps.direction(guide, p0, nn);
   const field = dot(projected, projected) > 1e-8
     ? tang(add(scl(norm(projected), 0.75), scl(flow, 0.25)), nn)
     : flow;
   ```

4. **P1 — Clumps can cross the part and reverse local flow.** The guide contributes 82% even when the local field points oppositely. In `get()`, compute:
   ```ts
   const localDir = flowDir(p, n, style);
   ```
   Then change the guide acceptance test to:
   ```ts
   if (dd < bestD && dot(n, g.n) > 0.92 &&
       dot(localDir, g.dir) > 0.35)
   ```
   Reuse `dir: localDir` when creating a new guide.

5. **P1 — Sway separates otherwise coherent locks.** Independent per-card amplitude produces up to 2.8 mm of differential displacement at maximum sway. Replace the VS displacement with:
   ```glsl
   float sw = aUV.y * aUV.y;
   p += uSway * (uSwayAmt * freeHair * sw);
   ```
   If variation is desired, supply a shared clump random value rather than `aM.x`.

6. **P1 — Reduce highlight energy, especially on dark hair.** Three lights, wrapped visibility and additive lobes can create a silvery plastic sheen. Start with:
   ```glsl
   vec3 sp = vec3(0.060 * lb.x * mix(0.82,1.12,fiber))
           + tint * (0.105 * lb.y * breakup);
   float specVis = smoothstep(-0.15,0.65,dot(N,L));
   col += Cs[i] * (alb * vis * 0.26 + sp * specVis * sm);
   ```
   Tune against actual light intensities. The existing lobe squaring correctly produces sin¹²⁸ and sin³².

7. **P1 — Skip expensive specular work on under-cards and lashes.** Their highlights are already heavily suppressed. Insert immediately after computing `alb`, before `j`:
   ```glsl
   if (under > 0.5 || uLash > 0.5) {
     vec3 diff = C0 * clamp(dot(N,L0)*0.5+0.5,0.0,1.0)
               + C1 * clamp(dot(N,L1)*0.5+0.5,0.0,1.0)
               + C2 * clamp(dot(N,L2)*0.5+0.5,0.0,1.0);
     vec3 c = aces(alb * (diff*0.26 + hemi(N)*0.32));
     o = vec4(fxA(pow(max(c,vec3(0.0)),vec3(1.0/2.2))),a);
     return;
   }
   ```
   Particularly worthwhile on iPhone if the under-layer increases overdraw substantially.

8. **P2 — Make card metadata explicitly non-interpolated.** Tiny interpolation differences can cause discontinuities in `fract()`-based randomization and highlight selection. Change both declarations:
   ```glsl
   // VS
   flat out vec2 vM;
   // FS
   flat in vec2 vM;
   ```
   This assumes each triangle has constant card metadata, as intended.

**GLSL ES 3.00 verdict:** No definite compilation error in the shown shader code, assuming `${NOISE}` supplies the referenced functions and lighting constants. The more significant mobile risk is fragment overdraw, not the CPU spring or the lobe arithmetic.