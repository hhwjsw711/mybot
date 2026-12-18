// Flat assembly colours in display space. Leave enough shading to read the shape.
export const PARTS_GLSL = /* glsl */ `
uniform float uParts;
const vec3 partHead  = vec3(.96, .85, .67);
const vec3 partBody  = vec3(.10, .68, .62);
const vec3 partEyes  = vec3(.16, .54, .97);
const vec3 partMouth = vec3(1., .36, .27);
const vec3 partHair  = vec3(.98, .67, .16);
const vec3 partTrim  = vec3(.22, .28, .35);
vec3 partTint(vec3 lit, vec3 tint) {
  float lightness = clamp(dot(lit, vec3(.2126,.7152,.0722)), 0., 1.);
  return mix(lit, tint * (.72 + .28 * lightness), uParts);
}
`;
