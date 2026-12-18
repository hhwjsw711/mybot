#version 300 es
precision highp float;
uniform vec2 uRes; uniform vec2 uCss; uniform float uTime; uniform float uE;
uniform vec2 uHead; uniform float uHR; uniform vec3 uAcc; uniform vec4 uSt; uniform int uMode;
uniform float uO[8]; uniform vec3 uCol; uniform float uCalm; uniform float uDim;
// 1.16.0 seeded backgrounds. uSeedK = 0 keeps every background exactly as in 1.15.0.
// uSA..uSD: seed palette (A, B accent inks, C highlight, D base tint). uSL: layout (x, y shifts, angle, scale).
uniform float uSeedK; uniform vec3 uSA; uniform vec3 uSB; uniform vec3 uSC; uniform vec3 uSD; uniform vec4 uSL;
out vec4 o;
#define PI 3.14159265
#define TAU 6.2831853
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float hash1(float n){ return fract(sin(n*91.345)*47453.5453); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec2(17.1,9.7); a*=.5; } return s; }
vec3 hsv(float h,float s,float v){ vec3 k=clamp(abs(fract(h+vec3(0.,2./3.,1./3.))*6.-3.)-1.,0.,1.); return v*mix(vec3(1.),k,s); }
float segD(vec2 p,vec2 a,vec2 b){ vec2 pa=p-a,ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa-ba*h); }
mat3 rotXY(float ax,float ay){ float cx=cos(ax),sx=sin(ax),cy=cos(ay),sy=sin(ay);
  return mat3(cy,0.,-sy, 0.,1.,0., sy,0.,cy)*mat3(1.,0.,0., 0.,cx,sx, 0.,-sx,cx); }
vec3 pick3(vec3 a,vec3 b,vec3 c){ float p=uO[0]; return p<.5?a:(p<1.5?b:c); }
vec3 seedMix(vec3 orig,vec3 seed){ return mix(orig,seed,uSeedK); }
// keep a seeded colour's hue but match the original's brightness, so the background keeps its light/dark balance
vec3 seedLum(vec3 orig,vec3 seed){ float lo=dot(orig,vec3(.3,.59,.11)), ls=max(dot(seed,vec3(.3,.59,.11)),.001); return mix(orig,clamp(seed*(lo/ls),0.,1.6),uSeedK); }
vec2 sShift(){ return uSL.xy*uSeedK; }
float sAng(){ return uSL.z*uSeedK; }
float sScl(){ return mix(1.,uSL.w,uSeedK); }
mat2 sRot(float a){ return mat2(cos(a),-sin(a),sin(a),cos(a)); }
vec3 tintDark(vec3 c){ float l=dot(c,vec3(.3,.59,.11)); return mix(c,uSD*l*2.2,uSeedK*.7); }

// 0 MAX HEADROOM. O0 palette, O1 cages, O2 scanlines, O3 glitch
vec3 hrRays(vec2 d,float t){
  float r=length(d); float ang=atan(d.y,d.x)+t*.035+sAng();
  const float N=40.;
  float a=ang/TAU*N; float id=floor(a); float f=fract(a)-.5;
  float h=hash(vec2(id,4.7));
  float perp=abs(f)*TAU/N*r;
  float w=.0012+.0007*h;
  float line=1.-smoothstep(0.,w,perp);
  float glow=.0026/(perp+.0026)*.16;
  float hs[6]=float[6](0.,.07,.14,.33,.5,.83);
  float hue=hs[int(mod(id,6.))];
  if(uO[0]>.5&&uO[0]<1.5) hue=mod(id,2.)<.5?.5:.88;
  if(uO[0]>1.5) hue=.04+.08*h;
  float reach=.30+.95*hash(vec2(id,9.1));
  float fade=1.-smoothstep(reach*.55,reach*1.35,r);
  float flick=mix(hash(vec2(id,floor(t*14.))),.5,uCalm);
  float br=.7+1.1*uE*flick;
  float mi=mod(id,3.);
  vec3 rc=seedMix(hsv(hue,.95,1.),mi<.5?uSA:(mi<1.5?uSB:uSC));
  return rc*(line+glow)*fade*br*step(.18,h);
}
vec3 hrCage(vec2 p,vec2 hc,float sc,float t,float dir){
  mat3 R=rotXY(t*.42*dir+.6,t*.6*dir);
  vec3 col=vec3(0.);
  for(int i=0;i<8;i++){
    vec3 v=vec3(float(i&1),float((i>>1)&1),float((i>>2)&1))*2.-1.;
    for(int b=0;b<3;b++){
      int j=i^(1<<b);
      if(j>i){
        vec3 w=vec3(float(j&1),float((j>>1)&1),float((j>>2)&1))*2.-1.;
        vec3 a=R*v,c=R*w; a.z+=3.3; c.z+=3.3;
        float d=segD(p-hc,a.xy/a.z*sc,c.xy/c.z*sc);
        float nz=clamp(2.4/(.5*(a.z+c.z)),.45,1.4);
        bool even=mod(float(i+b),2.)<.5;
        vec3 lc=uO[0]>1.5?hsv(even?.07:.12,.9,1.):hsv(even?.5:.88,.9,1.); lc=seedMix(lc,even?uSB:uSA);
        col+=lc*((1.-smoothstep(0.,.0026,d))+.0016/(d+.0022)*.22)*nz;
      }
    }
  }
  return col;
}
vec3 hrScene(vec2 p,vec2 hc){
  vec3 c=hrRays(p-hc,uTime);
  if(uO[1]>.5) c+=hrCage(p,hc+vec2(0.,.03),.66,uTime,1.)*.9;
  if(uO[1]>1.5) c+=hrCage(p,hc+vec2(0.,.03),.98,uTime,-.7)*.5;
  return c;
}
vec3 bgHeadroom(vec2 p,vec2 hc,vec2 uv){
  float tq=floor(uTime*16.);
  float gl=uO[3]*(1.-uCalm);
  float on=step(.965-.42*uE,hash(vec2(tq,3.1)))*gl;
  float band=floor((p.y+.5)*16.);
  float tear=(hash(vec2(band,tq))-.5)*.16*on*step(.45,hash(vec2(band,tq+7.)))*(.4+uE);
  vec2 q=p; q.x+=tear;
  vec3 c=hrScene(q,hc);
  if(on>.5){ c.r=hrScene(q+vec2(.008,0.),hc).r; c.b=hrScene(q-vec2(.008,0.),hc).b; }
  c+=vec3(.004,.006,.016);
  if(uO[2]>.5){
    float sl=.80+.20*sin(uv.y*uCss.y*TAU/3.);
    float bar=exp(-pow((fract(uv.y+uTime*.09)-.5)*9.,2.))*(1.-uCalm);
    c*=sl*(1.+.16*bar);
    c+=(hash(gl_FragCoord.xy+uTime*(1.-uCalm))-.5)*.05;
  }
  c*=1.-.4*dot(uv-.5,uv-.5)*2.;
  return c;
}
// 1 AURORA. O0 palette, O1 height, O2 stars
vec3 bgAurora(vec2 p,vec2 hc,vec2 uv){
  float E=uE,t=uTime;
  vec3 c0=pick3(vec3(.15,1.,.5),vec3(1.,.3,.8),vec3(1.,.85,.2));
  vec3 c1=pick3(vec3(.1,.75,1.),vec3(.6,.3,1.),vec3(1.,.5,.15));
  vec3 c2=pick3(vec3(.65,.3,1.),vec3(.2,.5,1.),vec3(.95,.15,.25));
  c0=seedMix(c0,uSA); c1=seedMix(c1,uSB); c2=seedMix(c2,uSC);
  vec3 col=mix(vec3(.008,.012,.04),vec3(.03,.065,.15),smoothstep(-.5,.5,p.y)); col=tintDark(col);
  vec2 sg=floor(p*220.); float sh=hash(sg);
  col+=step(.9975,sh)*(.5+.5*sin(t*2.+sh*60.))*.8*smoothstep(-.1,.4,p.y)*uO[2];
  for(int i=0;i<3;i++){
    float fi=float(i);
    float x=p.x*(1.1+.25*fi)+fi*3.7+sShift().x*2.;
    float wav=fbm(vec2(x*.9+t*.05*(1.+fi*.4),fi*7.3+t*.03));
    float y0=-.14+.42*wav+.05*fi;
    float hgt=(.2+.5*E+.07*fi)*uO[1];
    float k=(p.y-y0)/hgt;
    float streak=.5+.5*vn(vec2(x*20.,t*.35+fi*4.));
    float inten=smoothstep(-.02,.08,k)*pow(1.-clamp(k,0.,1.),1.5)*streak*(.6+.85*E);
    vec3 c=mix(mix(c0,c1,smoothstep(0.,.5,k)),c2,smoothstep(.45,1.,k));
    c=mix(c,uAcc*1.2,.16);
    col+=c*inten*(.5-.1*fi);
  }
  float ridge=-.37+.09*fbm(vec2(p.x*2.2+sShift().x,1.3+sShift().y))+.035*fbm(vec2(p.x*7.,3.));
  col=mix(col,vec3(.004,.008,.016),1.-smoothstep(-.004,.004,p.y-ridge));
  return col;
}
// 2 HALFTONE. O0 palette, O1 dot size
float htLayer(vec2 p,vec2 hc,float ang,float scale,float ph){
  mat2 R=mat2(cos(ang),-sin(ang),sin(ang),cos(ang));
  vec2 g=R*p*scale; vec2 id=floor(g); vec2 f=fract(g)-.5;
  vec2 cp=transpose(R)*((id+.5)/scale);
  float r=length(cp-hc);
  float wv=.5+.5*sin(r*11.-uTime*(1.2+2.4*uE)+ph);
  float fld=exp(-r*r*5.2)*(.25+.75*wv)*(1.05+.7*uE)+.1*exp(-r*r*2.2)*fbm(cp*3.+uTime*.07)-.03;
  fld=clamp(fld,0.,1.);
  float rad=sqrt(fld)*.72;
  float aa=scale/uRes.y*1.6;
  return (1.-smoothstep(rad-aa,rad+aa,length(f)))*smoothstep(.0,.08,rad);
}
vec3 bgHalftone(vec2 p,vec2 hc,vec2 uv){
  float sc=34./uO[1];
  vec3 a=pick3(vec3(1.,.16,.52),vec3(1.,.95,.85),vec3(1.,.45,.08));
  vec3 b=pick3(vec3(.05,.78,1.),uAcc*1.2,vec3(.92,.1,.55));
  vec3 y=pick3(vec3(1.,.86,.1),vec3(.7,.68,.62),vec3(.45,.2,.9));
  vec3 c=pick3(vec3(.055,.05,.085),vec3(.04,.04,.05),vec3(.07,.03,.08));
  a=seedMix(a,uSA); b=seedMix(b,uSB); y=seedMix(y,uSC); c=tintDark(c);
  float ra=sAng(); sc/=sScl();
  c=mix(c,a,htLayer(p,hc,.26+ra,sc,0.)*.95);
  c=mix(c,b,htLayer(p,hc,1.31+ra,sc,1.7)*.8);
  c=mix(c,y,htLayer(p,hc,.79+ra,sc,3.1)*.6);
  c*=1.-.35*dot(uv-.5,uv-.5)*2.;
  return c;
}
// 3 STUDIO COVE. O0 tone, O1 backlight source (0 feeling, 1 custom), O2 glow, O3 window light
vec3 bgCyc(vec2 p,vec2 hc,vec2 uv){
  float E=uE; float hz=-.16;
  vec3 wall=pick3(vec3(.94,.92,.88),vec3(.88,.91,.95),vec3(.92,.92,.92));
  vec3 flo=pick3(vec3(.8,.78,.74),vec3(.74,.77,.82),vec3(.78,.78,.78));
  if(uO[0]>2.5){
    wall=vec3(.51,.395,.30);
    flo=vec3(.39,.284,.213);
  }
  wall=seedLum(wall,mix(vec3(1.),uSA,.16)); flo=seedLum(flo,mix(vec3(1.),uSA,.22));
  float cove=smoothstep(hz+.24,hz-.14,p.y);
  vec3 col=mix(wall,flo,cove);
  col*=1.-.09*exp(-pow((p.y-hz+.02)*6.,2.));
  float r=length((p-hc)*vec2(1.,1.25));
  col+=vec3(1.,.97,.9)*exp(-r*r*2.8)*.14;
  vec3 bl=uO[1]>.5?uCol:uAcc; bl=seedMix(bl,uSB);
  float halo=exp(-length(p-hc-vec2(0.,.05))*3.2);
  col=mix(col,bl*.9+.25,clamp(halo*(.2+.22*E)*uO[2],0.,.85));
  float fl=exp(-pow((p.x-hc.x)*2.4,2.))*exp(-pow((p.y-hz+.28)*5.,2.));
  col*=1.-.12*fl;
  vec2 wp=sRot(-sAng())*p;
  float gb=smoothstep(.35,.65,.5+.5*sin((wp.x*1.0+wp.y*.62-uTime*.015)*9.));
  float gmask=smoothstep(.55,-.15,p.y)*smoothstep(-.9,-.1,wp.x)*.9+.1;
  col*=1.-.10*gb*gmask*(1.-cove*.4)*uO[3];
  col*=1.-.5*dot(uv-.5,uv-.5);
  col+=(hash(gl_FragCoord.xy)-.5)*.02;
  return col;
}
// 4 CONTOUR FIELD. O0 palette, O1 line density
vec3 bgContour(vec2 p,vec2 hc,vec2 uv){
  float E=uE,t=uTime;
  float r=length(p-hc);
  float f=fbm(sRot(sAng())*p*2.1*sScl()+sShift()*3.+vec2(t*.02,-t*.015));
  f+=.07*sin(r*26.-t*3.)*exp(-r*2.2)*(.3+E*1.8);
  f+=.14*exp(-r*r*5.)*(1.+.4*E);
  float v=f*16.*uO[1];
  float w=max(fwidth(v),.0001);
  float fr=fract(v); float d=min(fr,1.-fr)/w;
  float line=1.-smoothstep(.4,1.4,d);
  float major=1.-step(.5,mod(floor(v),5.));
  vec3 deep=pick3(vec3(.025,.07,.06),vec3(.02,.03,.09),vec3(.07,.02,.015));
  vec3 mid=pick3(vec3(.07,.21,.17),vec3(.06,.1,.26),vec3(.24,.08,.04));
  vec3 inkc=pick3(vec3(.84,.9,.76),vec3(.8,.88,1.),vec3(1.,.82,.6));
  deep=seedLum(deep,uSD); mid=seedLum(mid,uSA); inkc=seedMix(inkc,uSC);
  vec3 col=mix(deep,mid,smoothstep(.2,.85,f));
  vec3 ink=mix(inkc,uAcc,.22);
  col=mix(col,ink,line*(.26+.5*major));
  col+=uAcc*.16*exp(-r*r*7.)*(.6+E);
  col*=1.-.45*dot(uv-.5,uv-.5)*2.;
  return col;
}
// 5 SYNTHWAVE. O0 palette, O1 grid, O2 sun
vec3 bgSynth(vec2 p,vec2 hc,vec2 uv){
  float E=uE,t=uTime; float hz=-.14; vec3 col;
  vec3 low=pick3(vec3(1.,.36,.3),vec3(1.,.5,.75),vec3(1.,.7,.2));
  vec3 mid=pick3(vec3(.55,.05,.46),vec3(.2,.2,.7),vec3(.7,.15,.1));
  vec3 top=pick3(vec3(.05,0.,.16),vec3(.02,.02,.2),vec3(.1,.02,.08));
  vec3 s0=pick3(vec3(1.,.12,.55),vec3(.2,.9,1.),vec3(.9,.1,.1));
  vec3 s1=pick3(vec3(1.,.92,.28),vec3(1.,.4,.9),vec3(1.,.95,.5));
  vec3 g0=pick3(vec3(1.,.2,.8),vec3(.2,.9,1.),vec3(1.,.6,.1));
  vec3 g1=pick3(vec3(.2,.9,1.),vec3(1.,.3,.8),vec3(1.,.2,.2));
  low=seedMix(low,uSC); mid=seedLum(mid,uSA); top=seedLum(top,uSD); s0=seedMix(s0,uSA); s1=seedMix(s1,uSC); g0=seedMix(g0,uSB); g1=seedMix(g1,uSA);
  if(p.y>hz){
    float k=(p.y-hz)/.64;
    col=mix(low,mid,smoothstep(0.,.35,k));
    col=mix(col,top,smoothstep(.25,1.1,k));
    vec2 sg=floor(p*160.); float sh=hash(sg);
    col+=step(.996,sh)*smoothstep(.2,.55,k)*(.5+.5*sin(t*3.+sh*40.));
    if(uO[2]>.5){
      vec2 sc=vec2(hc.x+sShift().x*.5,hz+.2); float R=.27*sScl()*(1.+.05*E+.015*sin(t*2.));
      float sd=length(p-sc);
      float sun=1.-smoothstep(R-.003,R+.003,sd);
      float ky=(sc.y-p.y)/R;
      float cut=step(0.,ky)*(1.-step(ky*.95,fract(ky*8.-t*.25)));
      float g=clamp((p.y-(sc.y-R))/(2.*R),0.,1.);
      vec3 sunC=mix(s0,s1,g);
      col+=s0*.4*exp(-sd*3.5)*(1.+.5*E);
      col=mix(col,sunC,sun*(1.-cut));
    }
  } else {
    float dz=hz-p.y; float z=1./(dz+.0001);
    vec3 fl=mix(vec3(.035,0.,.1),mix(vec3(.24,0.,.3),low*.35,.4),exp(-dz*5.));
    col=fl;
    if(uO[1]>.5){
      float u=p.x*z*.9; float v=z*.5+t*(.5+2.6*E);
      float du=min(fract(u),1.-fract(u)),dv=min(fract(v),1.-fract(v));
      float lu=1.-smoothstep(0.,max(fwidth(u),1e-4)*1.6,du);
      float lv=1.-smoothstep(0.,max(fwidth(v),1e-4)*1.6,dv);
      float fade=smoothstep(0.,.1,dz);
      col+=(g0*lu+g1*lv)*fade*.9;
    }
    col+=low*.5*exp(-dz*14.);
  }
  return col;
}
// 6 RISO PAPER. O0 palette, O1 scale, O2 grain
float sdBox(vec2 p,vec2 b){ vec2 d=abs(p)-b; return length(max(d,0.))+min(max(d.x,d.y),0.); }
vec3 bgRiso(vec2 p,vec2 hc,vec2 uv){
  float E=uE,t=uTime;
  float fib=fbm(gl_FragCoord.xy*.16)*.5+hash(gl_FragCoord.xy*.7)*.5;
  vec3 col=vec3(.94,.91,.84)*(.95+.08*fib); col=seedLum(col,mix(vec3(1.),uSD,.14));
  float gr=hash(floor(gl_FragCoord.xy*.8)+7.);
  float s=(1.+.14*E)*uO[1];
  vec2 sh=sShift()*.35; mat2 SR=sRot(sAng()*.5);
  float a1=-length(p-hc-vec2(.014,-.012))+.36*s;
  float a2=-(abs(length(p-hc-SR*vec2(-.46,-.12+sh.y)+vec2(0.,.03*sin(t*.5)))-.17*s)-.026);
  mat2 R=mat2(cos(t*.2),-sin(t*.2),sin(t*.2),cos(t*.2));
  float a3=-sdBox(R*(p-hc-SR*vec2(.5,.1)-sh),vec2(.1*s,.17*s));
  float a4=-length(p-hc-SR*vec2(.32,-.33)+sh-vec2(0.,.02*cos(t*.6)))+.115*s;
  float a5=-length(p-hc-SR*vec2(-.3,-.34)-sh)+.07*s;
  vec3 ia=pick3(vec3(1.,.3,.62),vec3(.35,.85,.7),vec3(1.,.25,.2));
  vec3 ib=pick3(vec3(.0,.47,.78),vec3(.5,.3,.85),vec3(.12,.12,.2));
  vec3 ic=pick3(vec3(1.,.9,.0),vec3(1.,.55,.1),vec3(1.,.7,.5));
  ia=seedMix(ia,uSA); ib=seedMix(ib,uSB); ic=seedMix(ic,uSC);
  float e=.006;
  float c1=smoothstep(-e,e,a1),c2=smoothstep(-e,e,a2),c3=smoothstep(-e,e,a3),c4=smoothstep(-e,e,a4),c5=smoothstep(-e,e,a5);
  float sp=.88+.12*fib; float k=.28*uO[2];
  c1=clamp((c1-k*gr)*1.25,0.,1.)*sp; c2=clamp((c2-k*gr)*1.25,0.,1.)*sp; c3=clamp((c3-k*gr)*1.25,0.,1.)*sp;
  c4=clamp((c4-k*gr)*1.25,0.,1.)*sp; c5=clamp((c5-k*gr)*1.25,0.,1.)*sp;
  col*=mix(vec3(1.),ic,c4);
  col*=mix(vec3(1.),ia,c1);
  col*=mix(vec3(1.),ib,max(c2,c3));
  col*=mix(vec3(1.),ia,c5);
  col*=1.-.04*gr*uO[2]*2.;
  return col;
}
// 7 HYPERSPACE. O0 palette, O1 star density, O2 trail length
vec3 bgWarp(vec2 p,vec2 hc,vec2 uv){
  float t=uTime;
  float warp=(.12+.88*uE)*(1.-.8*uSt.x);
  vec2 d=p-hc; float r=length(d); float ang=atan(d.y,d.x);
  vec3 neb=pick3(vec3(.25,.1,.5),vec3(.45,.12,.4),vec3(.5,.18,.05));
  vec3 star=pick3(vec3(.7,.8,1.),vec3(1.,.75,1.),vec3(1.,.75,.45));
  neb=seedMix(neb,uSA); star=seedMix(star,uSC);
  vec3 col=mix(vec3(.008,.004,.025),neb*.2,exp(-r*1.5)); col=tintDark(col);
  float nb=fbm(sRot(sAng())*p*2.2+sShift()*2.+vec2(t*.02,0.)); col+=neb*pow(nb,2.5)*.35;
  for(int i=0;i<4;i++){
    float fi=float(i);
    float A=(70.+fi*40.)*uO[1];
    float a=(ang+sAng())/TAU*A; float id=floor(a); float fa=fract(a)-.5;
    float h=hash(vec2(id,fi*3.3+1.));
    float spd=(.05+.7*warp)*(.5+h*.6);
    float z=fract(h*13.7+t*spd);
    float rs=z*z*1.35;
    float len=(.015+.3*warp)*z*uO[2];
    float perp=abs(fa)*TAU/A*r;
    float across=1.-smoothstep(0.,.0013+.0012*z,perp);
    float along=smoothstep(rs-len,rs,r)*(1.-smoothstep(rs,rs+.004,r));
    float br=z*z*(.4+.8*h);
    vec3 sc=mix(star,uAcc*1.4,.35*h);
    col+=sc*across*along*br*1.9;
  }
  return col;
}
// 8 MERCURY. O0 metal, O1 blob count, O2 size
float mfield(vec2 p,vec2 hc,float t,float E){
  float F=0.; int n=int(uO[1]+.5);
  for(int i=0;i<8;i++){
    if(i>=n) break;
    float fi=float(i);
    float a=t*(.28+.07*fi)*(1.+E*1.4)+fi*1.9+sAng()*2.;
    vec2 c=hc+vec2(cos(a*(1.+.18*fi)),sin(a*.8+fi))*vec2(.6,.3)*(.7+.07*fi)*vec2(sScl(),1.);
    float R=(.062+.032*hash1(fi+2.)+.02*E)*uO[2];
    F+=R*R/dot(p-c,p-c);
  }
  return F;
}
vec3 bgMercury(vec2 p,vec2 hc,vec2 uv){
  float E=uE,t=uTime;
  vec3 bg=mix(vec3(.06,.06,.08),vec3(.15,.155,.2),smoothstep(-.5,.5,p.y));
  bg*=1.-.45*dot(uv-.5,uv-.5)*2.; bg=tintDark(bg);
  float F=mfield(p,hc,t,E);
  float e=.004;
  float gx=mfield(p+vec2(e,0.),hc,t,E)-mfield(p-vec2(e,0.),hc,t,E);
  float gy=mfield(p+vec2(0.,e),hc,t,E)-mfield(p-vec2(0.,e),hc,t,E);
  float m=smoothstep(.96,1.04,F);
  vec3 n=normalize(vec3(-gx,-gy,.09));
  vec3 rr=reflect(vec3(0.,0.,-1.),n);
  float u=rr.y*.5+.5;
  vec3 tint=pick3(vec3(.92,.96,1.),vec3(1.,.8,.42),vec3(1.,.72,.74)); tint=seedMix(tint,mix(vec3(1.),uSA,.45));
  vec3 env=mix(vec3(.03,.035,.05),vec3(.95,.97,1.),smoothstep(.4,.88,u));
  env+=vec3(1.)*smoothstep(.05,0.,abs(u-.5))*.55;
  env+=uAcc*.5*smoothstep(.3,0.,u);
  env+=vec3(1.)*smoothstep(.07,0.,abs(rr.x-.45+.2*sin(rr.y*3.)))*.35;
  float fres=pow(1.-n.z,2.);
  vec3 chrome=env*tint+fres*.25;
  vec3 col=bg+uAcc*.07*smoothstep(.45,1.,F)*(1.-m);
  return mix(col,chrome,m);
}
// 9 TERMINAL RAIN. O0 glyph colour, O1 glyph size, custom colour in uCol
vec3 bgRain(vec2 p,vec2 hc,vec2 uv){
  float E=uE,t=uTime;
  float cs=.034*uO[1];
  vec2 g=p/cs+vec2(sShift().x*20.,0.); vec2 id=floor(g); vec2 f=fract(g);
  float ch=hash(vec2(id.x,1.3));
  float sp=(.28+.5*hash(vec2(id.x,5.1)))*(.3+1.5*E)*(1.-.75*uSt.x)+.1;
  float k=fract(-id.y*.045-t*sp-ch*10.);
  float br=pow(k,3.2);
  float chg=floor(t*(3.+9.*hash(id)));
  float gs=hash(id+chg*.37);
  vec2 gf=(f-vec2(.2,.12))/vec2(.6,.76);
  float inG=step(0.,gf.x)*step(gf.x,1.)*step(0.,gf.y)*step(gf.y,1.);
  vec2 gi=floor(gf*vec2(3.,5.));
  float bit=step(.45,hash(gi+gs*31.7));
  vec2 sub=fract(gf*vec2(3.,5.));
  float cm=smoothstep(0.,.16,sub.x)*smoothstep(0.,.16,sub.y)*smoothstep(1.,.84,sub.x)*smoothstep(1.,.84,sub.y);
  float ink=bit*inG*cm;
  float cc=uO[0];
  vec3 base=cc<.5?vec3(.2,1.,.45):(cc<1.5?vec3(1.,.7,.15):(cc<2.5?vec3(.2,.9,1.):(cc<3.5?vec3(1.,.3,.85):uCol)));
  if(cc<.5) base=mix(base,uAcc,.22);
  base=seedMix(base,uSA);
  vec3 c=vec3(0.,.012,.01);
  c+=base*ink*br*(.8+.6*E);
  c+=mix(base,vec3(1.),.8)*ink*smoothstep(.965,1.,k)*1.1;
  c+=base*.03*br;
  c*=1.+E*exp(-length(p-hc)*2.2)*1.3;
  c*=1.-.4*dot(uv-.5,uv-.5)*2.;
  return c;
}
// 10 CHROMA KEY. O0 key colour, O1 corner markers, O2 light falloff
vec3 bgChroma(vec2 p,vec2 hc,vec2 uv){
  float k=uO[0];
  vec3 base=k<.5?vec3(0.,.694,.255):(k<1.5?vec3(0.,.28,.73):vec3(.82,0.,.82));
  vec3 col=base*(1.-.28*uO[2]*dot(uv-.5,uv-.5)*3.);
  if(uO[1]>.5){
    vec2 px=uv*uCss; float s=min(uCss.x,uCss.y);
    float m=0.;
    for(int i=0;i<4;i++){
      vec2 corner=vec2(i<2?.07:.93, (i&1)==0?.12:.88)*uCss;
      vec2 d=abs(px-corner);
      float arm=s*.014;
      m=max(m,max(step(d.x,1.)*step(d.y,arm),step(d.y,1.)*step(d.x,arm)));
    }
    col=mix(col,base*.55,m*.9);
  }
  return col;
}

// 10 CLOUDS (Cloud Lab look). O0 light rig, O1 cover, O2 billow. Original shader, inspired by lovisdotio/cloud-lab.
// Three drifting decks (far, mid, near). Each deck is thresholded fbm, lit by a 3-tap cone toward the sun (self shadow), with a
// silver lining on thin edges and distance haze. The deck thins out around the head so the avatar always reads.
float cfb(vec2 p, int oct){ float a=.5, s=0.; for(int i=0;i<4;i++){ if(i>=oct) break; s+=a*vn(p); p=p*2.04+vec2(11.7,5.3); a*=.5; } return s*1.07; }
vec3 bgClouds(vec2 p, vec2 hc, vec2 uv){
  float t = uTime;
  int oct = uRes.y < 520. ? 3 : 4;
  vec3 zen, hor, sunC, shC; vec2 sd = normalize(vec2(-.62,.78)); float rig = uO[0];
  if (rig < .5)      { zen=vec3(.16,.40,.80); hor=vec3(.70,.84,.97); sunC=vec3(1.,.975,.92); shC=vec3(.46,.57,.76); }
  else if (rig < 1.5){ zen=vec3(.40,.48,.60); hor=vec3(.79,.82,.87); sunC=vec3(.97,.975,1.); shC=vec3(.52,.57,.67); }
  else if (rig < 2.5){ zen=vec3(.24,.34,.66); hor=vec3(1.,.72,.42);  sunC=vec3(1.,.80,.50);  shC=vec3(.52,.40,.56); }
  else               { zen=vec3(.34,.40,.72); hor=vec3(1.,.72,.74);  sunC=vec3(1.,.87,.82);  shC=vec3(.52,.45,.64); }
  zen=seedLum(zen,uSA); hor=seedLum(hor,uSB); shC=seedLum(shC,uSA);
  float h = clamp(uv.y,0.,1.);
  vec3 col = mix(hor, zen, smoothstep(.05,1.,h));
  vec2 sp = vec2(-.55,.34) + sShift()*.4;
  float sg = exp(-length(p-sp)*3.2);
  col += sunC*sg*.30 + sunC*exp(-length(p-sp)*14.)*.35;
  float cover = clamp(uO[1] + .10*uE, .0, 1.);
  float bil = uO[2];
  float head = smoothstep(.0, 1., length(p-hc)/max(uHR*2.6,.12));
  for (int i=0;i<3;i++) {
    float z = float(i);
    float sc = mix(1.15, 2.7, z/2.) / sScl();
    vec2 q = p*sc + vec2(t*(.018+.022*z), 0.) + vec2(z*7.3, z*3.1) + sShift()*2.;
    q += .35*vec2(cfb(q*.7+vec2(0.,t*.02),2), cfb(q*.7+vec2(5.2,1.3)-vec2(t*.02,0.),2)) * (.6+.4*bil);   // domain warp: billows roll
    float d = cfb(q, oct) + bil*.12*(vn(q*5.+t*.1)-.5);
    float thr = mix(.78, .40, cover) + .03*z;
    float dens = smoothstep(thr, thr+.20, d);
    dens *= mix(.12, 1., head) * smoothstep(-.52,-.12, p.y + .10*z*.0 + .0) ;                 // thin out around the head, fade into the horizon haze below
    vec2 ld = sd*.045*sc/mix(1.15,2.7,z/2.)*mix(1.15,2.7,z/2.);
    float s = 0.;
    for (int k=1;k<=3;k++) s += cfb(q + sd*.07*float(k), max(oct-1,2));
    s /= 3.;
    float shadow = clamp((s - d)*5. + .35, 0., 1.);
    float edge = smoothstep(thr, thr+.07, d) * (1. - smoothstep(thr+.07, thr+.32, d));
    vec3 cc = mix(sunC*1.04, shC, shadow*.88);
    cc += sunC*edge*(1.-shadow)*.55;
    cc = mix(cc, hor, .5*(1.-z/2.)*.9 + .08);                                                     // distance haze
    col = mix(col, cc, dens*(.80+.2*z/2.));
  }
  col *= 1.-.12*dot(uv-.5,uv-.5)*2.;
  return col;
}


// 12 PINK DITHER (1.22.8). O0 pink (0 flamingo, 1 peach, 2 bubblegum), O1 dot size. A flat pink field, a fine dot grid and big 1-bit ordered-dither orbs
// that drift: dense black on the shadow side, thinning to sparse dots where they are lit. Gritty print, not glossy.
float bay2(vec2 a){ a=floor(a); return fract(a.x*.5+a.y*a.y*.75); }
float bay4(vec2 a){ return bay2(.5*a)*.25+bay2(a); }
float ditherOrb(vec2 p,vec2 c,float r,float bt){
  vec2 d=(p-c)/r; float rr=dot(d,d); if(rr>1.) return 0.;
  vec3 n=vec3(d,sqrt(1.-rr));
  float lum=dot(n,normalize(vec3(-.45,.55,.7)));
  float dens=clamp(.95-1.05*lum,0.,1.);
  return step(bt,dens*.98);
}
vec3 bgDither(vec2 p,vec2 hc,vec2 uv){
  float t=uTime,E=uE;
  vec3 base=pick3(vec3(.949,.529,.62),vec3(1.,.64,.56),vec3(.97,.56,.78));
  base=seedLum(base,mix(vec3(1.),uSA,.2));
  vec3 ink=mix(vec3(.118),uSD*.22,uSeedK*.5);
  float s=uO[1];
  vec2 px=uv*uCss;
  float cell=3.*s;
  vec2 cq=floor(px/cell);
  float bt=bay4(cq);
  vec3 col=base*(.975+.05*hash(cq*1.7));
  float g=9.*s; vec2 gp=fract(px/g)-.5; float gd=length(gp)*g;
  col=mix(col,ink,(1.-smoothstep(.8*s,1.4*s,gd))*.42);
  vec2 sh=sShift()*.4; mat2 SR=sRot(sAng()*.5); float k=1.+.1*E;
  float m=0.;
  m=max(m,ditherOrb(p,hc+SR*vec2(-.52+.03*sin(t*.17),-.14+.03*cos(t*.13))+sh,.36*k,bt));
  m=max(m,ditherOrb(p,hc+SR*vec2(.50+.02*cos(t*.15),.20+.03*sin(t*.12))-sh,.2*k,bt));
  m=max(m,ditherOrb(p,hc+SR*vec2(.34+.03*sin(t*.2),-.36+.02*cos(t*.16)),.115*k,bt));
  m=max(m,ditherOrb(p,hc+SR*vec2(-.34+.02*cos(t*.19),.4+.02*sin(t*.14)),.07*k,bt));
  m=max(m,step(bt,smoothstep(-.18,-.5,p.y)*.55));
  col=mix(col,ink,m*.96);
  col*=1.-.1*dot(uv-.5,uv-.5)*2.;
  return col;
}

vec3 react(vec3 c,vec2 p,vec2 hc){
  float th=uSt.x,er=uSt.y,dn=uSt.z,ls=uSt.w;
  float l=dot(c,vec3(.3,.59,.11));
  c=mix(c,vec3(l)*.7,.4*th); c*=1.-.28*th;
  c=mix(c,c*vec3(1.6,.3,.3)+vec3(.12,0.,0.)*er,.6*er*(.7+.3*sin(uTime*7.)));
  float r=length(p-hc);
  c+=vec3(.1,.95,.5)*.34*dn*exp(-r*2.4)*(.65+.35*sin(uTime*3.));
  float rip=exp(-pow((fract(r*2.6-uTime*.5)-.5)*7.,2.));
  c+=mix(uAcc,vec3(1.),.4)*.16*ls*rip*exp(-r*1.3);
  return c;
}
void main(){
  vec2 p=(gl_FragCoord.xy-.5*uRes)/uRes.y;
  vec2 hc=vec2((uHead.x-.5)*uRes.x/uRes.y,.5-uHead.y);
  vec2 uv=gl_FragCoord.xy/uRes;
  vec3 c;
  if(uMode==0) c=bgHeadroom(p,hc,uv);
  else if(uMode==1) c=bgAurora(p,hc,uv);
  else if(uMode==2) c=bgHalftone(p,hc,uv);
  else if(uMode==3) c=bgCyc(p,hc,uv);
  else if(uMode==4) c=bgContour(p,hc,uv);
  else if(uMode==5) c=bgSynth(p,hc,uv);
  else if(uMode==6) c=bgRiso(p,hc,uv);
  else if(uMode==7) c=bgWarp(p,hc,uv);
  else if(uMode==8) c=bgMercury(p,hc,uv);
  else if(uMode==9) c=bgRain(p,hc,uv);
  else if(uMode==10) c=bgClouds(p,hc,uv);
  else if(uMode==11) c=bgChroma(p,hc,uv);
  else c=bgDither(p,hc,uv);
  if(uMode!=11) c=react(c,p,hc);
  c*=uDim;
  c+=(hash(gl_FragCoord.xy+fract(uTime))-.5)/255.;
  o=vec4(clamp(c,0.,1.),1.);
}
