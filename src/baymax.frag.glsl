#version 300 es
precision highp float;
#include <parts>
uniform vec3 uEye;
uniform vec4 uLife, uAction, uEyes, uLids, uLamp;
in vec3 vLocal, vPosition, vWorld, vNormal, vHead;
flat in float part;
out vec4 color;

float sq(float x) { return x*x; }
float ink(float d) {
  float aa=max(.00012,.57*fwidth(d));
  return 1.-smoothstep(-aa,aa,d);
}

// The line and both dots are printed on the curved face. Keep the bridge
// attached through a wink, and turn a smile into two small happy arcs.
vec2 expression(vec2 p) {
  float bridgeBlink=mix(uLids.x,uLids.y,smoothstep(-.29,.29,p.x));
  float blink=p.x<0. ? uLids.x : uLids.y;
  float wide=p.x<0. ? uEyes.x : uEyes.y;
  float joy=uAction.w, droop=uEyes.w;
  float r=.083*(1.+.21*wide+.48*(uEyes.z-1.));
  p.y+=.023;
  p.x=abs(p.x);
  vec2 d=p-vec2(.292,0.);
  float smile=smoothstep(.22,1.,joy);
  float shut=max(blink,smile*.87);
  float squeeze=max(shut,uLids.z*.72);
  float height=mix(1.+.17*wide,.124,squeeze);
  d.y+=d.x*(droop*.32-uLids.w*.66);
  d.y+=.036*smile*(sq(clamp(d.x/r,-1.,1.))-.22);
  vec2 q=d/vec2(1.-.08*squeeze,height);
  float dotEye=ink((length(q)-r)*height);
  float bridgeDrop=.013*(1.-max(bridgeBlink,smile*.87));
  float bridge=ink(max(abs(p.y+bridgeDrop)-.0068,p.x-.294));
  return vec2(dotEye,bridge);
}

float contact() {
  vec3 p=vPosition;
  float edge=abs(p.x), ao=1.;
  if(part==0.) {
    // Soft contact at the collar follows the moving head and the light.
    vec3 q=(p-vHead)/vec3(.68,.46,.5);
    float gap=max(0.,length(q)-1.);
    ao-=.36*exp(-gap*8.)+.16*exp(-gap*2.25);
    ao-=.18*exp(-sq(q.x-.37)-sq(q.z+.02))*smoothstep(-1.65,-.39,p.y);
    float arm=smoothstep(.48,1.45,-vLocal.y)*(1.-smoothstep(3.62,4.66,-vLocal.y));
    ao-=.22*arm*exp(-sq(p.z/.65))*(1.-.68*(uAction.z+(p.x<0.?uAction.x:0.)));
    vec2 port=(vLocal.xy-vec2(.556,-1.123))/vec2(.89,.943);
    if(vLocal.z>.3) ao-=.22*exp(-max(0.,length(port)-.178)*45.);
  } else if(part==1.) {
    ao-=.24*smoothstep(.22,.48,vHead.y-p.y)*exp(-sq(p.z*.95));
  } else if(part>=3. && part<=4.) {
    float gap=length(vec2(p.x,p.z-.09))-mix(1.06,1.69,smoothstep(.74,3.45,-p.y));
    ao-=.24*exp(-max(0.,gap)*4.6);
    if(part>3.) {
      ao-=.17*exp(-max(0.,-vLocal.y-4.31)*8.);
      ao-=.09*abs(vNormal.x);
    } else {
      ao-=.12*smoothstep(4.1,4.385,-vLocal.y);
    }
  } else if(part==5.) {
    ao-=.31*exp(-max(0.,-p.y-5.26+edge*.31)*4.6);
    ao-=.18*exp(-edge*9.)+.09*smoothstep(6.3,6.68,-p.y);
  }
  return ao;
}

void main() {
  if(uLife.w>.5) { color=part==1. ? vec4(1,0,0,1) : vec4(0,1,0,1); return; }
  if(part==6.) {
    vec2 pos=vLocal.xz;
    float a=.19*exp(-sq(pos.x/1.33)-sq(pos.y/.51))+.26*exp(-sq((abs(pos.x)-.61)/.49)-sq(pos.y/.37));
    color=vec4(0,0,0,a*(1.-smoothstep(.6,1.,length(pos/vec2(2.36,1.2)))));
    return;
  }
  vec3 n=normalize(vNormal), v=normalize(uEye-vWorld);
  vec3 key=normalize(vec3(-.51,.84,.59));
  vec3 fill=normalize(vec3(.86,.25,-.38));
  float soft=clamp((dot(n,key)+.67)/1.67,0.,1.);
  float rim=pow(1.-clamp(dot(n,v),0.,1.),3.);
  // A warm softbox, cool skylight and a thin rim on the air-filled vinyl.
  vec3 c=vec3(.562,.63,.726)+vec3(.39,.331,.246)*soft;
  c+=vec3(.132,.139,.149)*pow(max(0.,dot(n,fill)),2.);
  c+=vec3(.091,.087,.082)*pow(max(0.,dot(n,normalize(key+v))),23.);
  c+=vec3(.165,.156,.136)*rim;
  c+=vec3(.083,.042,.024)*pow(max(0.,-n.y),3.);
  c*=contact();
  // Use the mesh's part IDs and the actual printed marks, including during a wink.
  vec3 tint=part==0. ? partBody : part==1. ? partHead : part==2. ? partTrim : partHair;
  if(part==1. && vLocal.z>0.) {
    vec2 marks=expression(vLocal.xy);
    c=mix(c,vec3(.015,.014,.021)+.016*soft,max(marks.x,marks.y));
    tint=mix(mix(tint,partTrim,marks.y),partEyes,marks.x);
  } else if(part==2.) {
    vec2 p=(vLocal.xy-vec2(.55,-1.112))/vec2(.89,.943);
    float notch=.033-.061*smoothstep(.055,.119,abs(p.x));
    float line=p.y-notch;
    float edge=length(p);
    c*=.985-.11*ink(abs(line)-.0055)+.058*ink(abs(line+.011)-.004);
    float lamp=max(ink(abs(line)-.011),ink(abs(edge-.169)-.009));
    c=mix(c, mix(vec3(.14,.8,.98),vec3(1.,.28,.15),uLamp.y),uLamp.x*(.26+.67*lamp));
    tint=mix(tint,partMouth,lamp);
  } else if(part==5.) {
    // The thin welded seam wraps all the way around each foot.
    float seam=vLocal.y+6.29-.043*vLocal.z;
    c*=1.-.064*ink(abs(seam)-.006)+.044*ink(abs(seam-.015)-.008);
  }
  color=vec4(partTint(c,tint),1.);
}
