// Share the face-space stroke and speech shape across both WebGL renderers.
export interface MouthFrame {
  mouthVis: number;
  mouthOpen: number;
  mouthCurve: number;
  mouthW: number;
}

// Dampen small Copy face fluctuations on a held vowel. Quick syllables,
// closed lips, wide openings and the first frame after a gap pass through.
export function steadyJaw(current: number, previous: number, elapsedMs: number): number {
  if (!(elapsedMs > 0 && elapsedMs < 100)) return current;
  const delta = previous - current;
  const middle = Math.max(0, 1 - ((current - 0.5) / 0.36) ** 2);
  const slow = Math.max(0, 1 - Math.abs(delta) / (0.0025 * elapsedMs));
  return current + delta * Math.exp(-elapsedMs / 65) * middle * slow;
}

export const MOUTH_GLSL = /* glsl */ `
uniform vec4 uMouth;
float sdRoundBox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float mouthShape(vec2 q) {
  float w = uMouth.w, open = clamp(uMouth.y, 0.0, 1.0);
  float xn = clamp(q.x / max(w, 1e-3), -1.0, 1.0);
  float bow = uMouth.z * (1.0 - xn * xn);
  float th = 0.012;
  float ws = w * (1.0 - 0.30 * open);
  vec2 qc = q; qc.y += bow * 0.062 * (1.0 - 0.35 * open);
  float dClosed = sdRoundBox(qc, vec2(w, th), th * 0.98);
  // open shape: a rounded box whose corner radius is its half-height (round ends), bowed by the curve.
  // The mouth opens downward from the closed stroke; the upper lip lifts a little.
  // Above the ordinary smile width, keep a shouted vowel tall as it widens.
  float hO = th + 0.074 * open * max(1.0, w / 0.118);
  float cy = -0.30 * (hO - th) + bow * 0.030;
  vec2 qo = q - vec2(0.0, cy);
  qo.y += bow * 0.036;
  float dOpen = sdRoundBox(qo, vec2(ws, hO), hO * 0.98);
  return mix(dClosed, dOpen, smoothstep(0.0, 0.30, open));
}
`;
