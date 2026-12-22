// Lid heights as quartics in x, upper then lower, for the +x and -x eyes. The engine refits them on every frame,
// so shadow, tears and makeup stay on the moving edge.
export const RIM_GLSL = /* glsl */ `
uniform float uRim[20]; uniform vec2 uRimX;
float rim(float ax,float side,int lower){
  float t=clamp((ax-uRimX.x)/uRimX.y,-1.08,1.08);
  int i=(side>0.?0:10)+5*lower;
  return uRim[i]+t*(uRim[i+1]+t*(uRim[i+2]+t*(uRim[i+3]+t*uRim[i+4])));
}
`;
