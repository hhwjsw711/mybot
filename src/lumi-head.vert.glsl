#version 300 es
precision highp float;
layout(location=0) in vec3 aDir;
uniform mat4 uVP, uRigid;
uniform vec3 uSquash;
uniform vec4 uShape; // power, radius, edge glow, time
out vec3 vPos; out vec3 vWorld;
void main() {
  // |x|^n + |y|^n + |z|^n = 1 is a sphere at n = 2 and a rounded cube higher up.
  vec3 a = pow(max(abs(aDir), 1e-5), vec3(uShape.x));
  vPos = aDir * pow(a.x + a.y + a.z, -1.0 / uShape.x);
  vec4 world = uRigid * vec4(vPos * uShape.y * uSquash, 1.0);
  vWorld = world.xyz;
  gl_Position = uVP * world;
}
