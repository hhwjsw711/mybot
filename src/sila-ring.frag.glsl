#version 300 es
precision highp float;
in vec2 vAt; flat in vec4 vRing;
out vec4 outColor;
uniform vec3 uCore, uMid, uOuter;
uniform vec4 uOrbit, uPose;
uniform float uOpen;
#include <parts>
void main() {
  float r = length(vAt), d = r - vRing.x, pixel = fwidth(r), w = max(0.011, pixel * 0.8);
  float thread = exp(-d * d / (w * w)) * 0.011 / w, glow = exp(-abs(d) / max(0.055, pixel)) * (1.0 - smoothstep(0.22, 0.33, abs(d) / vRing.x));
  float turn = atan(vAt.y, vAt.x) - vRing.z, arc = pow(0.5 + 0.5 * cos(turn), 6.0), twin = pow(0.5 + 0.5 * cos(turn * 2.0), 3.0);
  float part = mix(0.55 + 0.9 * arc, 0.10 + 1.15 * twin, uOrbit.w);
  vec3 c = (mix(uCore, uMid, 0.25) * thread * 1.25 + uMid * glow * 0.34) * part * vRing.y * uOrbit.x * uPose.w;
  float a = clamp(max(c.r, max(c.g, c.b)), 0.0, 1.0);
  outColor = vec4(mix(c, partMouth * a, uParts), a * 0.75 * uOpen);
}
