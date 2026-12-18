#version 300 es
precision highp float;
// PARTS
in vec3 vPos, vNor, vRest;
uniform vec3 uCam;
uniform vec4 uLook, uTint;
uniform float uDim,uMask;
layout(location=0) out vec4 outColor;
layout(location=1) out vec4 outEye;
float stripe(float d,float w,float aa){return 1.-smoothstep(w-aa,w+aa,abs(d));}
void main(){
  vec3 n=normalize(vNor),v=normalize(uCam-vPos);
  vec3 r=reflect(-v,n);
  float rim=1.-clamp(dot(n,v),0.,1.);
  float key=max(0.,dot(n,normalize(vec3(-.65,.8,.5))));
  float top=pow(max(0.,r.y),5.);
  float y=-vRest.y, x=abs(vRest.x);
  float aa=max(.0004,.58*fwidth(y));
  // Soft black flex joint under a dark brushed collar.
  float ribs=.5+.5*cos(y*360.);
  float neck=.046+.086*key+.054*rim+.018*ribs*(1.-smoothstep(.002,.008,aa));
  vec3 joint=vec3(.78,.89,1.)*neck*smoothstep(.46,.76,y);
  joint+=stripe(y-.727,.013,aa)*vec3(.15,.17,.2)*(.28+key);
  joint*=1.-.68*stripe(y-.707,.005,aa);
  // Separate the breastplate and shoulder caps with a recessed seam.
  float split=x-.56-.53*(y-1.06)+.44*(y-1.06)*(y-1.06);
  float w=max(aa,.64*fwidth(split));
  float base=.28+.53*key+.14*top+.12*rim;
  vec3 plate=vec3(.79,.815,.845)*base;
  plate+=vec3(.24,.27,.32)*pow(max(0.,r.y),20.)*uLook.y;
  plate*=1.-.73*stripe(split,.008,w);
  plate+=.11*stripe(split+.013,.004,w);
  float line=y-.905+.23*x*x;
  vec3 color=mix(joint,plate,smoothstep(-aa,aa,line));
  color+=.15*stripe(line-.006,.004,aa);
  color*=1.-.63*stripe(line+.015,.008,aa);
  color=mix(color,uTint.rgb,uTint.a*(.08+.3*rim));
  float a=1.-smoothstep(1.3,1.92,y);
  vec3 part=mix(partTrim,partBody,smoothstep(-aa,aa,line));
  outColor=vec4(partTint(color*uDim,part)*a,a);
  if(uMask>.5)outColor=vec4(0.,a,y<.80?a:0.,a);
  outEye=vec4(0.,0.,0.,1.);
}
