#version 300 es
precision highp float;
in vec2 vCard; in vec3 vLocal;
layout(location=0) out vec4 outColor; layout(location=1) out vec4 outEye;
uniform vec3 uLocalEye, uHalo;
uniform vec4 uShape, uPulse, uTint, uLevel; // pulse: listening, sweep, angle, voice / level: glow, dim, grey, flash
#include <parts>
void main() {
  float power = uShape.x;
  vec3 o = uLocalEye / uShape.y, d = normalize(vLocal - uLocalEye);
  // The distance function is convex along the ray. Halving on its slope finds the closest pass for any turn of either shape.
  float t = -dot(o, d), width = 1.3;
  for (int i = 0; i < 9; i++) {
    width *= 0.5;
    vec3 q = o + d * t;
    t -= width * sign(dot(sign(q) * pow(max(abs(q), 1e-4), vec3(power - 1.0)), d));
  }
  vec3 q = pow(max(abs(o + d * t), 1e-5), vec3(power));
  float away = max(pow(q.x + q.y + q.z, 1.0 / power) - 1.0, 0.0);
  float spread = 1.0 + 0.55 * uPulse.w + 0.35 * uLevel.w;
  float a = 0.66 * exp(-away * 13.0 / spread) + 0.34 * exp(-away * 4.2 / spread);
  float behind = mod(uPulse.z - atan(vCard.y, vCard.x), 6.2831853);
  a *= mix(1.0, 0.22 + 1.7 * exp(-behind * 1.1) * smoothstep(0.0, 0.7, behind), uPulse.y);
  a *= 0.82 * uLevel.x + 0.25 * uLevel.w;
  for (int i = 0; i < 2; i++) {
    float ripple = fract(uShape.w * 0.55 + float(i) * 0.5), x = (away - ripple * 0.85) / 0.032;
    a += 0.62 * exp(-x * x) * (1.0 - ripple) * smoothstep(0.0, 0.2, ripple) * uPulse.x;
  }
  a = clamp(a, 0.0, 1.0) * clamp(uShape.z, 0.0, 1.0) * (1.0 - smoothstep(0.72, 1.0, length(vCard))) * uLevel.y;
  vec3 color = mix(uHalo, uTint.rgb, clamp(uTint.w * 1.9, 0.0, 0.92));
  color = mix(color, vec3(dot(color, vec3(0.2126, 0.7152, 0.0722))), uLevel.z);
  outColor = vec4(partTint(color, partTrim) * a, a);
  outEye = vec4(0.0);
}
