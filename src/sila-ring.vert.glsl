#version 300 es
precision highp float;
uniform mat4 uVP;
uniform vec4 uOrbit; // strength, rise, spin, searching
uniform vec4 uPose;  // floor, rings, mirror, overall
out vec2 vAt; flat out vec4 vRing; // radius, brightness, angle, direction
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  float count = uPose.y, n = mod(float(gl_InstanceID), count), below = step(count, float(gl_InstanceID)), way = mod(n, 2.0) * 2.0 - 1.0;
  float climb = count < 1.5 ? 0.22 + 0.05 * sin(uOrbit.z * 0.6) : fract(uOrbit.y + n / count);
  float radius = mix(0.60, 0.86, 0.5 + 0.5 * sin(n * 2.4)) * mix(1.06, 0.72, climb), y = 0.05 + climb * 1.42;
  vec2 flatAt = corner * radius * 1.35;
  float tip = uOrbit.w * 0.22 * way, roll = uOrbit.z * 0.4 + n;
  y += tip * (flatAt.x * cos(roll) + flatAt.y * sin(roll));
  vAt = flatAt;
  vRing = vec4(radius, smoothstep(0.0, 0.14, climb) * (1.0 - smoothstep(0.62, 1.0, climb)) * mix(1.0, 0.30 * uPose.z, below), uOrbit.z * way * (1.0 + 0.2 * n), way);
  gl_Position = uVP * vec4(flatAt.x, uPose.x + y * mix(1.0, -0.58, below), flatAt.y, 1.0);
}
