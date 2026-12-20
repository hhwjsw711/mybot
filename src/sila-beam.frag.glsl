#version 300 es
precision highp float;
in vec2 vAt; in vec4 vLight; flat in vec2 vSize;
out vec4 outColor;
uniform vec3 uCore, uMid, uOuter;
uniform vec4 uDraw;
uniform float uMask, uCold;
#include <parts>
void main() {
  float along = clamp(vAt.y / max(vSize.x, 0.01), 0.0, 1.0), width = vLight.x, heat = clamp(vLight.y, 0.0, 1.2);
  // Narrow to a point. Past the tip only the rounded glow is left.
  float taper = mix(1.0, 0.16, along * along), beyond = max(vAt.y - vSize.x, 0.0), d = length(vec2(vAt.x, beyond));
  float edge = 1.0 - smoothstep(0.55, 1.0, abs(vAt.x) / (width * 5.6 + 0.045));
  float thread = exp(-pow(d / (width * 0.42 * taper), 2.0)), body = exp(-pow(d / (width * 1.15 * mix(taper, 1.0, 0.25)), 2.0));
  float aura = exp(-d / (width * 1.9 + 0.012)) * edge;
  // A short spike is only a shimmer on the pool. Soft light lifts off the floor, so no foot draws a hard line.
  aura *= smoothstep(0.0, 0.10, vAt.y + vSize.y); body *= mix(0.55, 1.0, smoothstep(0.0, 0.06, vAt.y + vSize.y));
  float present = smoothstep(0.01, 0.42, vSize.x + vSize.y), fade = pow(1.0 - along, 0.42) * 0.9 + 0.1, base = exp(-max(vAt.y, 0.0) * 5.0);
  vec3 red = vec3(1.0, 0.07, 0.13), mid = mix(uMid, red, vLight.w), outer = mix(uOuter, red * 0.6, vLight.w);
  vec3 blue = mix(mid, outer, clamp(0.15 + vLight.z * 0.8 + 0.35 * along, 0.0, 1.0));
  vec3 c = uCore * thread * (0.10 + 0.80 * heat) + blue * body * (0.42 + 0.34 * heat) + outer * aura * (0.17 + 0.10 * heat);
  // Error drains the blue from the core.
  c = mix(c, vec3(0.86, 0.93, 1.0) * (thread + body * 0.45 + aura * 0.10), uCold * (1.0 - vLight.w));
  c *= mix(0.30, 1.0, present) * fade * (0.75 + 0.45 * base) * (1.0 + 0.35 * uDraw.w);
  if (vSize.y > 0.02) c *= 1.35;   // a falling drop
  if (uDraw.x > 0.5) c *= 0.46 * exp(-(vAt.y + vSize.y) * 1.15);
  float a = clamp(max(c.r, max(c.g, c.b)), 0.0, 1.0);
  if (uMask > 0.5) { outColor = vec4(body, 0.0, 0.0, body); return; }
  c = mix(c, partHead * a * 0.8, uParts) * uDraw.y;
  // Add light to the dark room. Over a bright backdrop, cover some of it so the spikes still show.
  outColor = vec4(c, a * 0.75 * uDraw.z * uDraw.y);
}
