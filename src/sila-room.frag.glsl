#version 300 es
precision highp float;
in vec4 vNear, vFar;
out vec4 outColor;
uniform vec3 uEye, uCore, uMid, uOuter;
uniform vec4 uRoom;   // floor, ceiling, wall radius, oculus radius
uniform vec2 uWall;   // wall top, and how far its centre sits in front of the light
uniform vec4 uShow;   // vault, minimal, mirror, wall waves
uniform vec4 uLight;  // wall wash, pool, oculus, overall
uniform vec4 uRipple; // strength, phase, room turn, backdrop showing through
uniform vec4 uWave;   // height, phase, brightness, drift
uniform vec4 uScan;   // reading, searching, error, phase
#include <parts>
const float PI = 3.14159265;
const vec3 RED = vec3(1.0, 0.07, 0.13);
const vec3 STAGE = vec3(0.0196, 0.0314, 0.0588);
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
}
// A line that never gets thinner than a pixel and crawls.
float line(float d, float width, float pixel) { float w = max(width, pixel * 0.8); return exp(-d * d / (w * w)) * width / w; }
float around(vec3 p) { return atan(p.x, p.z) - uRipple.z; }
float height(float y) { return (y - uRoom.x) / (uWall.x - uRoom.x); }

// Three bands of light that run all the way round. Whole-number frequencies join up behind the camera.
vec3 waves(float a, float h, float pixel) {
  vec3 sum = vec3(0.0);
  float back = mod(a + uRipple.z, 2.0 * PI) - PI;   // zero straight behind the light
  float read = exp(-pow((back - 0.55 * sin(uScan.w * 0.9)) / 0.20, 2.0));
  for (int i = 0; i < 3; i++) {
    float n = float(i), way = i == 1 ? -1.0 : 1.0, t = uWave.y * (1.0 + 0.23 * n) * way + n * 2.1 + uWave.w * 3.0;
    float shift = uScan.y * 0.8 * sin(uScan.w * 0.7 + n * 2.1);
    float wave = sin(a * (5.0 + n) + t + shift) + 0.55 * sin(a * (9.0 - 2.0 * n) - t * 1.31) + 0.28 * sin(a * 13.0 + t * 1.9);
    float middle = 0.545 + 0.125 * n + 0.026 * uWave.x * wave;
    middle += uScan.z * 0.05 * exp(-back * back / 0.004) * sin(uScan.w * 5.0 + n);   // the flat line twitches once in the middle
    float d = h - middle, glow = 0.42 * exp(-abs(d) / 0.016) + 0.15 * exp(-abs(d) / 0.062);
    vec3 tint = mix(mix(uMid, uOuter, 0.28 * n), RED, uScan.z * 0.65);
    float level = uWave.z * (1.0 - 0.16 * n) * (1.0 + (i == 1 ? 1.5 * uScan.x * read : 0.0));
    sum += level * (tint * glow + mix(uCore, tint, 0.25) * line(d, 0.0058, pixel) * 0.95);
  }
  return sum * uShow.w;
}
vec3 wall(vec3 p, float pixel, out float lit) {
  p.z -= uWall.y;
  float a = around(p), h = height(p.y), up = clamp(h, 0.0, 1.0);
  float vault = uShow.x, shown = max(vault, uShow.y);
  // Brushed panels: long horizontal grain, then each plate a slightly different grey.
  float tiers = 4.0, plates = 18.0, row = floor(h * tiers);
  vec2 cell = vec2(a / (2.0 * PI) * plates, h * tiers), edge = min(fract(cell), 1.0 - fract(cell));
  float grain = noise(vec2(a * 9.0, h * 210.0)) * 0.6 + noise(vec2(a * 34.0, h * 60.0)) * 0.4;
  float plate = hash(vec2(mod(floor(cell.x), plates), row));
  vec3 steel = vec3(0.034, 0.041, 0.053) * (0.84 + 0.26 * grain + 0.12 * plate);
  float px = pixel * tiers, seam = max(1.0 - smoothstep(0.008, 0.016 + px, edge.y), 0.55 * (1.0 - smoothstep(0.003, 0.008 + px, edge.x)));
  float lip = smoothstep(0.016, 0.024, fract(cell.y)) * (1.0 - smoothstep(0.024, 0.05 + px, fract(cell.y)));
  vec3 plain = vec3(0.021, 0.027, 0.039);
  vec3 c = mix(plain, steel * (1.0 - 0.72 * seam) + vec3(0.014, 0.018, 0.024) * lip, vault);
  // Light: the oculus from above, the pool from below, and the voice across everything.
  c *= 0.45 + 1.5 * vault * uLight.z * pow(up, 3.0) + 0.35 * (1.0 - up);
  vec3 wash = mix(mix(uOuter, uMid, 0.45), RED, uScan.z * 0.5);
  float facing = 0.62 + 0.38 * cos(a + uRipple.z - PI);
  c += wash * uLight.x * (0.030 + 0.115 * exp(-up * 2.1)) * facing * (0.72 + 0.5 * mix(0.5, plate * 0.6 + grain * 0.4, vault)) * (1.0 - 0.45 * seam * vault);
  c += uCore * vault * uLight.z * 0.045 * exp(-(1.0 - up) * 7.0);
  c *= shown * (1.0 - smoothstep(1.0, 1.35, h));
  vec3 bands = waves(a, h, pixel) * shown;
  lit = clamp(dot(bands, vec3(0.5)), 0.0, 1.0);
  return partTint(c, partTrim * shown) + mix(bands, bands * 0.4 + partEyes * lit, uParts);
}
vec3 oculus(vec2 p, float pixel) {
  float d = length(p) - uRoom.w, s = uRoom.w;
  float tube = line(d, 0.030 * s, pixel), well = smoothstep(0.0, -0.10 * s, d);
  vec3 c = uCore * tube * 1.15 + mix(uMid, uCore, 0.35) * (0.34 * exp(-abs(d) / (0.075 * s)) + 0.10 * exp(-abs(d) / (0.30 * s)));
  // A second, dimmer rim inside makes the ring read as recessed.
  c += mix(uMid, uCore, 0.2) * 0.30 * line(d + 0.17 * s, 0.014 * s, pixel);
  return c * uLight.z * mix(1.0, 0.72, well) * uShow.x;
}
vec3 ceiling(vec3 p, float pixel) {
  float r = length(p.xz), a = around(p);
  float spokes = abs(fract(a / (2.0 * PI) * 18.0) - 0.5) * r;
  vec3 c = vec3(0.016, 0.020, 0.027) * (1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.03 + pixel, spokes)) * step(uRoom.w * 1.15, r));
  c *= step(uRoom.w * 0.96, r) * 0.7 + 0.3;
  c += uOuter * uLight.x * 0.018;
  return partTint(c, partTrim) * uShow.x + vec3(0.012, 0.016, 0.024) * uShow.y + oculus(p.xz, pixel);
}
float farSide(vec3 o, vec3 d) {
  o.z -= uWall.y;
  float a = dot(d.xz, d.xz), b = dot(o.xz, d.xz), c = dot(o.xz, o.xz) - uRoom.z * uRoom.z;
  // Rays that pass outside the room take its nearest edge, so a wide screen never shows a gap.
  return a < 1e-7 ? 1e4 : (-b + sqrt(max(b * b - a * c, 0.0))) / a;
}
void main() {
  vec3 from = vNear.xyz / vNear.w, dir = normalize(vFar.xyz / vFar.w - from), o = uEye;
  float tw = farSide(o, dir), tf = dir.y < -1e-5 ? (uRoom.x - o.y) / dir.y : 1e4, tc = abs(dir.y) > 1e-5 ? (uRoom.y - o.y) / dir.y : -1.0;
  float shown = max(uShow.x, uShow.y), perMetre = length(fwidth(dir)), lit = 0.0;
  if (tw < 0.0) tw = 1e4;
  vec3 c; float a = 1.0;
  if (tf > 0.0 && tf < tw + 0.001) {
    vec3 p = o + dir * tf;
    float r = length(p.xz), turn = around(p), pixel = perMetre * tf, slope = max(-dir.y, 0.04);
    float polish = 0.85 + 0.3 * noise(p.xz * vec2(7.0, 9.0));
    vec3 stone = mix(vec3(0.0157, 0.0275, 0.0549), vec3(0.0353, 0.0627, 0.1137), 0.55 * exp(-r * 0.7)) * polish * 0.62;
    float px = pixel / slope;
    float seams = line(r - 1.62, 0.008, px) + line(r - 2.45, 0.010, px) + line(r - 3.3, 0.012, px);
    float joints = step(1.62, r) * line((fract(turn / (2.0 * PI) * 16.0) - 0.5) / 16.0 * 2.0 * PI * r, 0.007, pixel);
    c = stone * (1.0 - 0.55 * min(1.0, seams + joints) * shown);
    if (uShow.z > 0.004) {
      // What the polish shows: the far wall, its waves and the oculus, stronger at a shallow angle.
      vec3 bounce = vec3(dir.x, -dir.y, dir.z), q; float tr = farSide(p, bounce), up = (uRoom.y - uRoom.x) / max(bounce.y, 1e-4), ignore;
      float fresnel = 0.10 + 0.62 * pow(1.0 - clamp(-dir.y, 0.0, 1.0), 4.0);
      vec3 seen = up < tr ? ceiling(p + bounce * up, perMetre * (tf + up)) : wall(p + bounce * tr, perMetre * (tf + tr) * 1.6, ignore);
      c += seen * fresnel * uShow.z * shown * (0.82 + 0.18 * polish);
    }
    // The pool, and rings that travel outward through it.
    float wobble = 0.035 * (noise(vec2(turn * 2.4 + 9.0, uRipple.y * 2.0)) - 0.5) + 0.02 * sin(turn * 3.0 + uRipple.y * 5.0);
    float rr = r * (1.0 + wobble);
    vec3 red = mix(uMid, RED, uScan.z * 0.75);
    vec3 pool = mix(red, uCore, 0.55 * exp(-rr * rr * 9.0)) * (0.62 * exp(-rr * rr * 3.4) + 0.17 * exp(-rr * 1.65)) + uOuter * 0.16 * exp(-rr * 1.05);
    vec3 rings = vec3(0.0);
    for (int i = 0; i < 5; i++) {
      float x = fract(uRipple.y + float(i) / 5.0), d = rr - 0.10 - 1.55 * x;
      rings += mix(uCore, red, 0.35 + 0.6 * x) * line(d, 0.011 + 0.012 * x, px) * smoothstep(0.0, 0.10, x) * (1.0 - x) * (1.0 - x);
    }
    vec3 glow = pool * uLight.y + rings * uRipple.x * 0.85;
    float seen = clamp(dot(glow, vec3(0.6)), 0.0, 1.0);
    // With no walls the floor is only as big as its light.
    float ground = mix(1.0 - smoothstep(1.2, 2.9, r), 1.0, shown);
    c = partTint(c, partBody) * ground + STAGE * (1.0 - ground) * (1.0 - uRipple.w);
    c += mix(glow, partMouth * seen, uParts);
    if (uRipple.w > 0.5) { a = clamp(0.80 * (1.0 - smoothstep(0.5, 1.9, r)) + seen, 0.0, 1.0); c *= max(a, 0.001); }
    tw = tf;
  } else if (tc > 0.0 && tc < tw && o.y < uRoom.y) {
    c = ceiling(o + dir * tc, perMetre * tc) + STAGE * (1.0 - shown);
  } else {
    c = wall(o + dir * tw, perMetre * tw / (uWall.x - uRoom.x), lit) + STAGE * (1.0 - shown);
    if (uRipple.w > 0.5) { a = 0.0; c = vec3(0.0); }
  }
  // Seen from above, the ring hangs in front of the wall.
  if (o.y > uRoom.y && tc > 0.0 && tc < tw) c += oculus((o + dir * tc).xz, perMetre * tc / max(abs(dir.y), 0.04)) * smoothstep(0.0, 0.5, o.y - uRoom.y);
  c *= mix(1.0, uLight.w, 0.7 * (1.0 - uParts));
  c += (hash(gl_FragCoord.xy) - 0.5) / 255.0 * a;   // hide banding in the dark
  outColor = vec4(max(c, 0.0), a);
}
