#version 300 es
precision highp float;
uniform mat4 uInv;
out vec4 vNear, vFar;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0;
  vNear = uInv * vec4(p, -1.0, 1.0); vFar = uInv * vec4(p, 1.0, 1.0);
  gl_Position = vec4(p, 0.0, 1.0);
}
