#version 300 es
precision highp float;
layout(location=0) in vec4 aPlace; // x, z, start height, length
layout(location=1) in vec4 aLight; // half width, heat, distance from centre, crimson
uniform mat4 uVP;
uniform vec3 uEye;
uniform vec4 uPose;  // floor, lean, turn, tallest
uniform vec4 uDraw;  // reflection, brightness, backdrop showing through, flash
out vec2 vAt; out vec4 vLight; flat out vec2 vSize;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  float s = sin(uPose.z), c = cos(uPose.z);
  vec3 foot = vec3(aPlace.x * c + aPlace.y * s, uPose.x, aPlace.y * c - aPlace.x * s);
  // Room for the soft light around the thin core.
  float reach = aLight.x * 5.6 + 0.045, over = reach * 0.7, up = mix(0.0, aPlace.w + over, corner.y);
  float y = aPlace.z + up, top = max(y, 0.0) / uPose.w;
  vec2 away = normalize(uEye.xz - foot.xz + vec2(1e-5));
  vec3 side = vec3(away.y, 0.0, -away.x);
  vec3 p = foot + side * (corner.x * 2.0 - 1.0) * reach * (1.0 + 0.5 * uDraw.x);
  p.x += uPose.y * pow(top, 1.4) * uPose.w * 0.55;
  p.y += y * mix(1.0, -0.58, uDraw.x);
  vAt = vec2((corner.x * 2.0 - 1.0) * reach, up); vLight = aLight; vSize = vec2(aPlace.w, aPlace.z);
  gl_Position = uVP * vec4(p, 1.0);
}
