#version 300 es
precision highp float;
uniform mat4 uVP, uRigid;
uniform vec3 uSquash, uRight, uUp;
uniform vec4 uShape;
out vec2 vCard; out vec3 vLocal;
void main() {
  // A card through the centre of the head, always facing the camera.
  vCard = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vec3 offset = (uRight * vCard.x + uUp * vCard.y) * 1.16 * max(uSquash.x, uSquash.y);
  vLocal = (transpose(mat3(uRigid)) * offset) / uSquash;
  gl_Position = uVP * vec4(uRigid[3].xyz + offset, 1.0);
}
