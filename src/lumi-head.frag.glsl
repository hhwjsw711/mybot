#version 300 es
precision highp float;
in vec3 vPos; in vec3 vWorld;
layout(location=0) out vec4 outColor; layout(location=1) out vec4 outEye;
uniform mat4 uRigid;
uniform vec3 uSquash, uCam, uCore, uRim;
uniform vec4 uShape;                      // power, radius, edge glow, time
uniform vec4 uBlink, uGaze;               // left, right, smile, eye scale / x, y, squint, pucker
uniform vec4 uSize, uLids, uFace;         // left w h, right w h / slant, half moon, lid, brow / droop, gap, height, stretch
uniform vec4 uTint, uOrb, uRing, uLevel;  // uLevel: eyes visible, dim, grey, ring angle
uniform float uTyping, uWaiting, uFlash, uMask;
#include <parts>
uniform vec4 uMouth;                      // visible, open, curve, width
float sdRoundBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
// A bent capsule at every opening, so small vowels stay as round as a shout.
float mouth(vec2 q, float narrow) {
  float open = clamp(uMouth.y, 0.0, 1.0), thick = 0.0105 + 0.062 * open;
  float w = max(uMouth.w * 0.80 * (1.0 - 0.48 * open) * narrow, thick);
  float x = clamp(q.x / w, -1.0, 1.0);
  q.y += uMouth.z * (uMouth.z < 0.0 ? 1.5 : 1.0) * (1.0 - x * x) * 0.060 * (1.0 - 0.88 * smoothstep(0.12, 0.55, open)) + 0.30 * (thick - 0.0105);
  return sdRoundBox(q, vec2(w, thick), thick * 0.995);
}

// One white pill. Lids and brows trim it, a big smile folds it into an arch.
float eye(vec2 p, float side, float blink, vec2 size) {
  float smile = uBlink.z, lid = uLids.z;
  vec2 q = p - vec2(side * 0.168 * uFace.y, 0.045 + uFace.z - 0.016 * lid) - uGaze.xy * vec2(0.062, 0.048);
  float turn = -side * 0.34 * uLids.x;
  q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * q;
  float open = max(1.0 - blink, 0.0) * (1.0 - 0.5 * uGaze.z);
  float w = 0.049 * mix(1.0, size.x, 0.62) * uBlink.w * (1.0 + 0.34 * (1.0 - open));
  float h = max(0.085 * mix(1.0, size.y, 0.72) * uBlink.w * (1.0 - 0.26 * lid) * open, 0.0115);
  float d = sdRoundBox(q, vec2(w, h), min(w, h) * 0.99);
  d = max(d, -q.y - h * mix(1.02, 0.08, uLids.y * open));
  d = max(d, q.y - h * mix(1.02, 0.12, smoothstep(0.45, 1.0, lid)));
  float brow = 0.62 * uLids.w, droop = 0.62 * uFace.x;
  d = max(d, dot(q, vec2(-side * sin(brow), cos(brow))) - h * mix(2.0, 0.22, uLids.w));
  d = max(d, dot(q, vec2(side * sin(droop), cos(droop))) - h * mix(2.0, 0.20, uFace.x));
  vec2 a = vec2(abs(q.x), q.y + 0.048);
  const vec2 reach = vec2(0.891, 0.454);
  float arch = (reach.y * a.x > reach.x * a.y ? length(a - reach * 0.072) : abs(length(a) - 0.072)) - 0.0185;
  return mix(d, arch, smoothstep(0.75, 0.9, smile) * smoothstep(0.1, 0.6, open));
}

void main() {
  float power = uShape.x;
  vec3 local = sign(vPos) * pow(max(abs(vPos), 1e-5), vec3(power - 1.0)) / uSquash;
  vec3 n = normalize(mat3(uRigid) * local), v = normalize(uCam - vWorld);
  float facing = clamp(dot(n, v), 0.0, 1.0), rim = 1.0 - facing;
  const vec3 key = vec3(-0.452, 0.724, 0.521);

  // Coloured jelly: a full body, light pooling at the far side and a bright, thin edge.
  float lit = 0.5 + 0.5 * dot(n, key);
  vec3 color = uCore * mix(0.80, 1.07, smoothstep(0.1, 0.95, lit));
  color = mix(color, uRim, 0.30 * pow(max(dot(n, normalize(vec3(0.42, -0.82, 0.28))), 0.0), 1.8));
  float edge = smoothstep(0.30, 0.98, rim);
  color = mix(color, uRim, edge * mix(0.46, 0.96, uShape.z));
  color += uRim * pow(rim, 5.0) * 0.34 * uShape.z;
  // The sharp highlight sits above the brow so it never reads as a third eye.
  float sheen = max(dot(n, normalize(key + v)), 0.0);
  float shine = max(dot(n, normalize(normalize(vec3(-0.66, 0.96, -0.22)) + v)), 0.0);
  color += 0.11 * pow(sheen, 7.0) + 0.80 * smoothstep(0.9835, 0.994, shine) * smoothstep(0.05, 0.25, facing);
  color += uRim * 0.20 * uFlash * (0.3 + rim);
  color = mix(color, uTint.rgb * (0.72 + 0.28 * lit), clamp(uTint.w * (2.2 + 0.6 * rim), 0.0, 0.94));

  vec2 p = vPos.xy * uShape.y;
  float front = smoothstep(0.04, 0.17, vPos.z * uShape.y);
  float de = min(eye(p, -1.0, uBlink.x, uSize.xy), eye(p, 1.0, uBlink.y, uSize.zw));
  float aa = max(fwidth(de), 1e-4) * 0.8;
  float ink = (1.0 - smoothstep(-aa, aa, de)) * front * uLevel.x;
  float bloom = 0.20 * exp(-max(de, 0.0) / 0.022) * front * uLevel.x;
  vec3 part = mix(partHead, partEyes, ink);
  if (uMouth.x > 0.001) {
    // Narrow for a kiss or OO, wider for EE.
    float dm = mouth(p - vec2(uGaze.x * 0.040, -0.128 + uGaze.y * 0.030), 1.0 - 0.46 * uGaze.w + 0.22 * uFace.w), am = max(fwidth(dm), 1e-4) * 0.8;
    float m = (1.0 - smoothstep(-am, am, dm)) * front * uMouth.x * (1.0 - max(uTyping, uWaiting));
    part = mix(part, partMouth, m);
    ink = max(ink, m);
  }
  float dots = max(uTyping, uWaiting);
  if (dots > 0.001) {
    // Typing bounces. Waiting fills in one dot at a time.
    for (int i = 0; i < 3; i++) {
      float beat = max(0.0, sin(uShape.w * 7.0 - float(i) * 0.95)) * uTyping;
      float on = mix(1.0, 0.22 + 0.78 * step(float(i), mod(uShape.w * 1.6, 4.0) - 1.0), uWaiting);
      vec2 c = vec2(float(i - 1) * 0.074, -0.150 + 0.042 * beat);
      float d = length(p - c) - (0.021 + 0.006 * beat), a = max(fwidth(d), 1e-4);
      ink = max(ink, (1.0 - smoothstep(-a, a, d)) * front * dots * on);
    }
  }
  color = mix(color, vec3(1.0), bloom);
  color = mix(color, vec3(1.0), ink);

  if (uOrb.w > 0.001) {
    vec2 o = p - uOrb.xy * 1.1;
    float near = length(o);
    color += uRim * exp(-near * near / (uOrb.z * uOrb.z * 4.0)) * 0.6 * uOrb.w * front;
    color = mix(color, vec3(1.0), smoothstep(uOrb.z, uOrb.z * 0.7, near) * uOrb.w * front);
  }
  float ring = uRing.w * (1.0 - uLevel.x); // Only the spinner, which takes the place of the eyes.
  if (ring > 0.001) {
    vec2 r = p - vec2(0.0, 0.01);
    float band = 1.0 - smoothstep(0.016, 0.021, abs(length(r) - uRing.z * 1.5));
    float behind = mod(uLevel.w - atan(r.y, r.x), 6.2831853);
    color = mix(color, vec3(1.0), clamp(band * (0.16 + 0.84 * exp(-behind * 0.75)) * ring * 1.1 * front, 0.0, 1.0));
  }
  color = mix(color, vec3(dot(color, vec3(0.2126, 0.7152, 0.0722))), uLevel.z);
  color = partTint(min(color, 1.0) * uLevel.y, part);
  outColor = uMask > 0.5 ? vec4(1.0, 0.0, 0.0, 1.0) : vec4(color, 1.0);
  outEye = vec4(ink, 0.0, 0.0, 1.0);
}
