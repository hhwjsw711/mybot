#version 300 es
precision highp float;
// PARTS
in vec3 vObj, vNor, vWorld;
uniform vec3 uCam, uEyeC;
uniform vec4 uLook, uBlink, uGaze, uP1, uP2, uP3, uFace, uFx2, uMouth, uTint, uOrb, uRing;
uniform float uMask;
layout(location=0) out vec4 outColor;
layout(location=1) out vec4 outEye;

float sq(float x) { return x*x; }
float gauss(vec2 d) { return exp(-dot(d,d)); }
float box(vec2 p, vec2 b, float r) {
  vec2 d = abs(p) - b + r;
  return length(max(d,0.)) + min(max(d.x,d.y),0.) - r;
}
float cover(float d, float aa) { return 1. - smoothstep(-aa,aa,d); }

// The crown and two long softboxes are reflected in world space. The
// reflection slides across the shield independently of the inlaid optics.
vec3 glass(vec3 n, vec3 v, float rim) {
  vec3 r = reflect(-v,n);
  float polish = uLook.y;
  float blur = mix(.34,.022,polish);
  float sky = smoothstep(-.32,1.,r.y);
  vec3 col = vec3(.013,.017,.024) + vec3(.045,.056,.08)*sky;
  vec2 top = vec2(r.x+.08, r.z-.14);
  float panel = box(top,vec2(.52,.53),.09);
  float crown = cover(panel,blur)*smoothstep(.24,.56,r.y);
  col += mix(.21,1.,polish) * crown * mix(vec3(.46,.56,.68),vec3(1.,1.,1.),gauss(top*1.73));
  col += vec3(.084,.103,.13)*gauss((top+vec2(.14,.15))*1.68)*max(0.,r.y);
  // Soft side gradient, thin edge reflection and a short lower return.
  vec2 q = vec2(abs(r.x)-.84, r.y-.03);
  float edge = cover(box(q,vec2(.034,.54),.03),blur*.48) * smoothstep(.06,.46,-r.z);
  float bar = gauss(vec2((abs(r.x)-.957)*12.,(r.y-.18)*2.4));
  col += vec3(.36,.45,.55)*(edge*.86+bar*.44)*(.25+.75*polish);
  col += vec3(.55,.63,.73)*smoothstep(.0,.35,-r.z)*gauss(vec2((abs(r.x)-.47)*9.,(r.y+.71)*17.))*polish;
  col += vec3(.33,.39,.48)*rim*rim*rim;
  return col;
}

// Recessed aluminium rim, black gasket and glass with a shifting catchlight.
vec3 optic(vec2 p, vec3 view, float aa, float gain) {
  float d = length(p);
  vec2 axis = p/max(d,.002);
  float light = dot(axis,vec2(-.51,.86));
  float bevel = .12 + .085*light + .56*pow(abs(light),10.);
  vec3 metal = vec3(.81,.89,1.)*bevel;
  vec3 c = mix(vec3(.012),metal,cover(abs(d-.88)-.047,aa));
  c = mix(c,vec3(.026,.031,.04),cover(d-.82,aa));
  c += metal*.63*cover(abs(d-.685)-.019,aa);
  vec2 uv = p - .10*clamp(view.xy,vec2(-1.),vec2(1.));
  float iris = length(uv);
  vec3 lens = vec3(.025,.046,.069) + vec3(.084,.125,.16)*gauss((uv-vec2(.1,-.31))*3.);
  lens *= .26+.74*smoothstep(.28,.34,iris);
  lens += vec3(.075,.123,.135)*exp(-sq((iris-.43)*28.));
  lens += vec3(.45,.58,.77)*gauss((uv+vec2(.17,-.24))*vec2(2.5,4.2));
  lens += vec3(.96,1.,1.)*gauss((uv+vec2(.14,-.26))*9.);
  lens += vec3(.22,.36,.49)*gauss((uv-vec2(.26,-.27))*14.);
  return mix(c,lens*gain,cover(d-.61,aa));
}

// Resting tiles are offset on the diagonal. As an expression builds they
// separate into two lit eyes. Each has its own eyelid and tracking channel.
float tile(vec2 p, float side, float aa) {
  float blink = side<0. ? uBlink.x : uBlink.y;
  vec2 scale = side<0. ? uP1.xy : uP1.zw;
  float smile = uBlink.z;
  float anger = uP2.w;
  float sad = uFace.x;
  float express = clamp(max(max(smile*1.7,anger+sad+uGaze.w),
      max(abs(uP3.z-1.)*6., max(abs(uP1.x-1.),abs(uP1.z-1.))*4.)),0.,1.);
  vec2 center = vec2(mix(.037,.119,express), .036*(1.-express))*side;
  vec2 q = p-center-.043*uGaze.xy;
  q.y -= (anger*.54-sad*.42)*side*q.x;
  float width = (.034+.012*express)*mix(1.,scale.x,.42);
  float height = .034 * mix(1.,scale.y,.65*express)*uP3.z;
  height *= 1.-.59*clamp(uGaze.w,0.,1.);
  height = mix(height,.004,blink);
  q.y += smile*(sq(q.x/width)-.4)*.027;
  height *= 1.-smile*.63;
  float d = box(q,vec2(width,height),min(.005+express*.009,height));
  return cover(d,aa)+(.13+.08*uBlink.w)*exp(-max(0.,d)*85.);
}

// A recessed five-segment grille becomes a voice level meter during speech.
float meter(vec2 p,float aa) {
  float index = clamp(floor(p.x/.029+.5),-2.,2.);
  p.x -= index*.029;
  float level = uMouth.y;
  p.y -= (uMouth.z-.32)*.005*index*index;
  float h = .0045 + level*(.051-.012*abs(index))*(.81+.19*sin(uGaze.z*23.+2.4*index));
  float d = box(p,vec2(.0065,h),.0035);
  return (cover(d,aa)+.08*exp(-max(0.,d)*95.))*uMouth.x*(.13+.75*level+.21*step(abs(index),.2));
}

void main(){
  vec3 n=normalize(vNor), v=normalize(uCam-vWorld);
  vec3 view=vec3(dot(v,normalize(cross(vec3(0,1,0),n)+vec3(.0001,0,0))),v.y,dot(n,v));
  float rim=1.-clamp(view.z,0.,1.);
  float aa=max(.00035,.62*length(fwidth(vObj.xy)));
  vec2 p=vObj.xy;
  vec3 color=glass(n,v,rim);
  // A satin rear housing with a narrow machined joint down each temple.
  float seam = vObj.z - (.004-.094*p.y+.112*smoothstep(.22,.55,-p.y));
  float edgeAA = max(aa,.65*fwidth(seam));
  float lit=.5+.5*dot(n,normalize(vec3(-.6,.8,.12)));
  vec3 shell=vec3(.12,.14,.167)*(.38+lit*1.35)+.27*rim*rim;
  color=mix(shell,color,smoothstep(-edgeAA,edgeAA,seam));
  color=mix(color,vec3(.008),cover(abs(seam)-.009,edgeAA));
  color+=vec3(.52,.58,.68)*(.25+.75*lit)*cover(abs(seam-.013)-.0028,edgeAA);
  vec3 part=mix(partTrim,partHead,smoothstep(-edgeAA,edgeAA,seam));
  float emission=0.;
  if(vObj.z>.14) {
    // Both lenses sit directly in the shell, even when seen edge-on.
    bool upper=p.y>0.;
    float radius=upper?.075:.061;
    vec2 uv=(p-vec2(0.,upper?.188:-.436))/radius;
    float d=length(uv);
    if(d<1.14) {
      part=mix(part,partEyes,cover(d-1.,aa/radius));
      vec3 lens=optic(uv,view,aa/radius,upper?1.:.68);
      color=mix(color,lens,cover(d-1.,aa/radius));
    }
    vec2 face=p+vec2(0.,.074);
    if(abs(face.y)<.215 && abs(p.x)<.268){
      float eyes=tile(face,-1.,aa)+tile(face,1.,aa);
      float voice=meter(face+vec2(0.,.147),aa);
      emission=eyes*uFx2.x+voice;
      part=mix(mix(part,partEyes,clamp(eyes*uFx2.x,0.,1.)),partMouth,clamp(voice,0.,1.));
      color+=uEyeC*emission;
      // Status activity stays within the glass.
      float phase=atan(face.y,face.x+.000001);
      float ring=cover(abs(length(face)-.143)-.003,aa);
      color+=uEyeC*(ring*uRing.w*exp(-mod(uFx2.w-phase,6.283185)*.83)
        + uOrb.w*.72*gauss((face-vec2(uOrb.x,-.114))*87.));
    }
    vec2 slash=vec2(abs(p.x)-.257,p.y+.345);
    slash.x-=.51*slash.y;
    float line=box(slash,vec2(.006,.062),.005);
    color=mix(color,vec3(.014),cover(line-.005,aa));
    color+=vec3(.84,.91,1.)*cover(line,aa)*(.52+.35*lit);
  }
  color=mix(color,uTint.rgb,clamp(uTint.a*(.08+.44*rim),0.,1.));
  outColor=vec4(partTint(color*uFx2.z,part),1.);
  if(uMask>.5)outColor=vec4(1.,0.,0.,1.);
  outEye=vec4(min(emission,1.),0.,0.,1.);
}
