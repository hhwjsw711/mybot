// 1.25.5 Realistic Person shaders, ported from the /workspace/broski-person-real pass-2 preview (raw WebGL2, our own code).
export const NOISE = /* glsl */ `
float h3(vec3 p){p=fract(p*0.3183099+vec3(0.1,0.2,0.3));p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=0.5,s=0.0;for(int i=0;i<3;i++){s+=a*vn(p);p*=2.03;a*=0.5;}return s/0.875;}
vec3 aces(vec3 x){const float a=2.51,b=0.03,c=2.43,d=0.59,e=0.14;return clamp((x*(a*x+b))/(x*(c*x+d)+e),0.0,1.0);}
float D_GGX(float nh,float r){float a=r*r;float a2=a*a;float d=nh*nh*(a2-1.0)+1.0;return a2/(3.14159*d*d);}
float V_SM(float nl,float nv,float r){float a=r*r;float k=a*0.5;return 0.25/((nl*(1.0-k)+k)*(nv*(1.0-k)+k));}
uniform vec3 L0; const vec3 C0=vec3(2.9,2.65,2.35);
uniform vec3 L1; const vec3 C1=vec3(0.30,0.36,0.46);
uniform vec3 L2; const vec3 C2=vec3(1.5,1.45,1.4);
uniform vec4 uTint; uniform float uDim; uniform vec3 uUp;
vec3 fxA(vec3 c){ c=mix(c,c*uTint.rgb*1.6+uTint.rgb*0.12,uTint.w*0.65); return c*uDim; }
vec3 hemi(vec3 n){ n.y=dot(n,uUp); return mix(vec3(0.15,0.125,0.11),vec3(0.36,0.39,0.44),n.y*0.5+0.5);}
`;

export const SKIN_VS = /* glsl */ `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aZ0; layout(location=3) in vec4 aZ1; layout(location=4) in vec4 aZ2;
layout(location=5) in vec3 aJ; layout(location=6) in vec3 aBL; layout(location=7) in vec3 aBR; layout(location=8) in vec3 aS; layout(location=9) in vec3 aU;
layout(location=10) in vec3 aQ; layout(location=11) in vec3 aWL; layout(location=12) in vec3 aWR; layout(location=13) in vec3 aD; layout(location=14) in vec3 aF; layout(location=15) in vec3 aK;
uniform vec4 uAng; uniform vec4 uFeat;   // 1.25.12 anger: x brow pulled down and in, y lips pressed; feat: eye x, eye y, mouth y
uniform vec4 uExpr2; uniform vec2 uExpr3; uniform vec4 uSide1; uniform vec4 uSide2; uniform float uLX;   // 1.25.13 one-sided smile, frown, brow down and squint (factors per side, 1 = symmetric)   // 1.25.10: squint, wide+outer brow L/R, brow down; frown, pucker
uniform mat4 uVP; uniform mat4 uM; uniform mat4 uMb; uniform vec4 uExpr; uniform float uBrowUp; uniform float uSize;
out vec3 vP; out vec3 vN; out vec4 vZ0; out vec4 vZ1; out vec4 vZ2;
void main(){float sd=smoothstep(-0.008,0.008,aP.x*uLX); vec4 s1=mix(uSide1.yyww,uSide1.xxzz,sd); vec4 s2=mix(uSide2.yyww,uSide2.xxzz,sd);
vec3 p=aP+aJ*uExpr.x+aBL*uExpr.y+aBR*uExpr.z+aS*uExpr.w*s1.x+aU*uBrowUp+aQ*uExpr2.x*s2.z+aWL*uExpr2.y+aWR*uExpr2.z+aD*uExpr2.w*s2.x+aF*uExpr3.x*s1.z+aK*uExpr3.y; 
 { float T=uAng.x, Pr=uAng.y, ax=abs(p.x); float fr=smoothstep(0.0,0.03,p.z);
   float bandY=smoothstep(uFeat.y+0.010,uFeat.y+0.022,p.y)*(1.0-smoothstep(uFeat.y+0.045,uFeat.y+0.075,p.y));
   float inn=1.0-smoothstep(0.0,uFeat.x+0.035,ax);
   float bz=T*fr*bandY*(1.0-smoothstep(uFeat.x+0.03,uFeat.x+0.065,ax));
   p.y-=bz*(0.004+0.008*inn); p.x*=1.0-bz*0.1*inn; p.z+=bz*0.004*inn;
   float lw=smoothstep(0.1,0.6,aZ0.x); p.y+=(uFeat.z-p.y)*Pr*0.5*lw; p.z-=Pr*0.002*lw;
   float cb=Pr*fr*smoothstep(uFeat.z-0.065,uFeat.z-0.03,p.y)*(1.0-smoothstep(uFeat.z-0.03,uFeat.z-0.012,p.y))*(1.0-smoothstep(0.0,0.045,ax)); p.y+=cb*0.005; }
 vP=p;vN=aN;vZ0=aZ0;vZ1=aZ1;vZ2=aZ2;
 vec3 q=p; q.x*=mix(1.0,uSize,smoothstep(-0.12,-0.17,p.y)); float wb=smoothstep(-0.105,-0.15,p.y);
 gl_Position=uVP*mix(uM*vec4(q,1.0),uMb*vec4(q,1.0),wb);}`;

export const SKIN_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vP; in vec3 vN; in vec4 vZ0; in vec4 vZ1; in vec4 vZ2;
uniform vec3 uCam; uniform vec3 uSkin; uniform vec3 uBrow; uniform vec3 uShirt; uniform float uAge; uniform vec3 uEye; uniform float uEyeR;
uniform vec3 uHair; uniform float uHairOn; uniform sampler2D uDetail; uniform int uDebug; uniform vec4 uLip; uniform vec4 uSkinX; uniform vec4 uBrowS; uniform vec4 uBrowE;   // uBrowE: brow down, inner raise (sad), whole-brow raise L, R (surprise) (1.25.12: the painted brows follow the face)
out vec4 o;
${NOISE}
vec4 tri(vec3 p, vec3 w, float s){ return texture(uDetail,p.zy*s)*w.x+texture(uDetail,p.xz*s)*w.y+texture(uDetail,p.xy*s)*w.z; }
float browMask(vec3 p){
  float T=uBrowE.x; float ax=abs(p.x)-uEye.x+0.03-T*0.002; float u=clamp(ax/0.058,0.0,1.0);
  float pk=u<0.62?u/0.62:(1.0-u)/0.38;
  float cy=uEye.y+0.021+uBrowS.z+mix(0.006*uBrowS.x*sin(u*2.6),0.0075*pk,uBrowS.w)-0.004*u
    -T*(0.003+0.008*(1.0-u))+uBrowE.y*(0.002+0.011*(1.0-u))+(p.x>0.0?uBrowE.z:uBrowE.w)*(0.004+0.005*u);
  float th=mix(0.0048,0.0022,u*u)*uBrowS.y*(1.0+0.35*T);
  float m=1.0-smoothstep(th*0.5,th,abs(p.y-cy));
  m*=smoothstep(-0.002,0.006,ax)*(1.0-smoothstep(0.052,0.062,ax));
  float ang=mix(0.5,-0.25,u); vec2 q=vec2(ax,p.y-cy); vec2 r=vec2(cos(ang)*q.x+sin(ang)*q.y,-sin(ang)*q.x+cos(ang)*q.y);
  float strands=vn(vec3(r.x*110.0,r.y*7000.0,3.0))*0.65+vn(vec3(r.x*240.0+3.0,r.y*11000.0,7.0))*0.35;
  return m*(0.62+0.38*smoothstep(0.35,0.62,strands))*step(0.0,p.z);
}
void main(){
  if(vP.y<-0.13){ float ex=vP.x/0.2, ey=(vP.y+0.13)/0.16; if(ex*ex+ey*ey>1.0) discard; }
  vec3 Ng=normalize(vN); vec3 V=normalize(uCam-vP);
  float back=0.0; if(dot(Ng,V)<0.0){ Ng=-Ng; back=1.0; }
  float lips=smoothstep(0.32,0.62,vZ0.x), lipsW=smoothstep(0.08,0.35,vZ0.x), lid=vZ0.y, nose=vZ0.z, ears=vZ0.w;
  float cheek=vZ1.x, cav=vZ1.y*2.0-1.0, ao=vZ1.z, margin=vZ1.w, beard=vZ2.x, inner=vZ2.y;
  float collar=-0.118-0.018*smoothstep(0.0,0.06,vP.z)+0.01*smoothstep(0.03,0.09,abs(vP.x));
  float shirt=smoothstep(collar+0.002,collar-0.002,vP.y);
  // skin tone: compress chroma (raw swatches are too saturated in linear light, esp. deep tones)
  float lumS=dot(uSkin,vec3(0.2126,0.7152,0.0722)); float darkS=1.0-smoothstep(0.05,0.4,lumS);
  vec3 base=lumS*pow(max(uSkin/lumS,vec3(1e-3)),vec3(mix(0.8,0.62,darkS)));
  // detail texture, triplanar, 2cm tile + 7cm tile for freckle scale
  vec3 w=pow(abs(Ng),vec3(4.0)); w/=w.x+w.y+w.z;
  vec4 d1=tri(vP,w,50.0); vec4 d2=tri(vP+0.37,w,14.0);
  vec2 t1=d1.xy*2.0-1.0;
  float dist=length(uCam-vP);
  float stz=uSkinX.z; float poreK=clamp(1.0-stz,0.1,1.7)*(0.55+0.5*nose+0.25*cheek-0.4*lips)*(1.0-shirt)*(1.0+uAge*0.6);
  vec3 pert=w.x*vec3(0.0,t1.y,t1.x)+w.y*vec3(t1.x,0.0,t1.y)+w.z*vec3(t1.x,t1.y,0.0);
  vec3 N=normalize(Ng+pert*poreK);
  vec3 Nd=normalize(Ng+pert*poreK*0.3); // diffuse sees blurred normal
  vec3 alb=base;
  alb*=1.0+(d1.z-0.5)*0.35+(d2.z-0.5)*0.45;           // micro mottling + freckle-level spots
  alb*=mix(0.96,1.04,fbm(vP*30.0));
  vec3 redden=vec3(1.0,0.78,0.76);
  float flush=clamp(nose*0.5+ears*0.5+smoothstep(0.15,0.8,cheek)*0.55+lipsW*0.45+lid*0.3+inner*0.8,0.0,1.0);
  alb*=mix(vec3(1.0),redden,flush*0.5*(1.0-darkS*0.55));
  float frontF=smoothstep(0.0,0.05,vP.z);
  alb*=mix(vec3(1.0),vec3(1.0,0.7,0.72),clamp(smoothstep(0.1,0.7,cheek)*(uSkinX.x-0.35)*1.4,-0.25,0.7)*(1.0-darkS*0.5)*frontF);   // blush slider
  float frk=uSkinX.y*smoothstep(0.58,0.68,d2.z+0.18*vn(vP*1400.0))*clamp(0.35+cheek*1.2+nose*1.0,0.0,1.0)*frontF*smoothstep(-0.07,-0.02,vP.y);
  alb=mix(alb,base*vec3(0.62,0.44,0.32),frk*0.75*(1.0-darkS*0.6));     // freckles slider
  alb=mix(vec3(dot(alb,vec3(0.2126,0.7152,0.0722))),alb,1.0+0.2*stz);
  alb*=mix(vec3(1.0),vec3(0.92,0.93,0.97),beard*0.25*(1.0-darkS*0.5));    // subtle neutral jaw/upper-lip tone
  alb*=mix(vec3(1.0),vec3(0.86,0.84,0.9),smoothstep(0.35,0.8,lid)*step(vP.y,uEye.y)*0.5);
  vec3 lipC=base*vec3(0.84,0.52,0.54)*mix(0.9,1.06,fbm(vP*vec3(300.0,2500.0,300.0)));
  lipC=mix(lipC,uLip.rgb*mix(0.9,1.05,fbm(vP*vec3(300.0,2500.0,300.0))),uLip.a*0.75);
  alb=mix(alb,lipC,lips*0.85);
  vec3 eR=vec3(-uEye.x,uEye.y,uEye.z); vec3 ec=vP.x>0.0?uEye:eR;
  float isUp=step(ec.y,vP.y);
  alb=mix(alb,base*vec3(0.85,0.55,0.55),margin*0.45);             // moist lid rim
  alb=mix(alb,base*vec3(0.95,0.55,0.58),inner*0.7);               // caruncle
  alb=mix(alb,uBrow*0.22,smoothstep(0.6,1.0,margin)*isUp*0.75);   // upper lash line base
  float bm=browMask(vP); alb=mix(alb,uBrow,bm*0.9);
  // roughness by zone
  float fore=smoothstep(uEye.y+0.02,uEye.y+0.04,vP.y);
  float rough=0.62-0.12*nose+0.06*cheek-0.26*lips+0.03*fore+0.05*beard;
  rough=mix(rough,0.32,smoothstep(0.5,1.0,margin)*(1.0-isUp)); // lower wet line
  rough=mix(rough,0.3,inner);
  rough+=(d1.w-0.5)*0.18; rough=mix(rough,0.65,bm); rough=clamp(rough+0.06*uAge,0.15,0.85);
  float specAmt=(1.0-0.55*max(stz,0.0))*(0.62-0.18*fore+0.3*lips+0.15*margin*(1.0-isUp))*(1.0-bm*0.7);
  // painted scalp under hair cards
  float ax2=abs(vP.x);
  float hf=uEye.y+0.062+0.012*smoothstep(0.02,0.065,ax2)-0.004*smoothstep(0.0,0.03,ax2);
  float hl=mix(hf,-0.055,smoothstep(0.045,-0.06,vP.z));
  hl=mix(hl,uEye.y-0.012,smoothstep(0.055,0.075,ax2)*smoothstep(0.075,0.04,vP.z)*smoothstep(-0.01,0.03,vP.z));
  float jit=(vn(vP*vec3(900.0,160.0,900.0))-0.5)*0.012+(vn(vP*90.0)-0.5)*0.008;
  float hair=uHairOn*smoothstep(hl-0.004,hl+0.012,vP.y+jit)*(1.0-smoothstep(0.15,0.4,ears));
  alb=mix(alb,mix(alb,uHair*0.6,0.92),hair); rough=mix(rough,0.7,hair); specAmt*=1.0-hair*0.85;
  if(shirt>0.5){ alb=uShirt*(0.92+0.08*vn(vP*vec3(900.0,350.0,900.0))); rough=0.85; specAmt=0.25; N=Ng; Nd=Ng; ao=mix(1.0,ao,0.6);}
  vec3 wrap=mix(mix(vec3(0.58,0.30,0.20),vec3(0.42,0.28,0.22),darkS),vec3(0.06),shirt);
  float nv=max(dot(N,V),1e-3);
  vec3 col=vec3(0.0);
  vec3 Ls[3]=vec3[3](L0,L1,L2); vec3 Cs[3]=vec3[3](C0,C1,C2);
  float sh=mix(1.0,ao,0.45);
  for(int i=0;i<3;i++){
    vec3 L=Ls[i]; float ndlg=dot(Ng,L); float ndl=dot(Nd,L);
    vec3 nd=vec3(ndlg,mix(ndl,ndlg,0.6),ndl);
    vec3 d=clamp((nd+wrap)/(1.0+wrap),0.0,1.0); d=d*d*(3.0-2.0*d)*0.6+d*0.4;
    vec3 diff=alb*d;
    vec3 H=normalize(L+V); float nl=max(dot(N,L),0.0); float nh=max(dot(N,H),0.0);
    float F=0.028+(1.0-0.028)*pow(1.0-max(dot(H,V),0.0),5.0);
    float sp=(0.8*D_GGX(nh,rough)+0.2*D_GGX(nh,rough*0.5))*V_SM(nl,nv,rough)*F*nl;
    col+=Cs[i]*(diff*0.34+sp*specAmt*0.6*ao*ao*mix(1.0,0.7,darkS))*sh;
  }
  col+=alb*hemi(Nd)*ao*0.36;
  float thin=ears*0.8+nose*0.15; col+=base*vec3(1.0,0.35,0.22)*thin*max(dot(-V,L2),0.0)*0.5*(1.0-shirt);
  float Fr=0.028+0.972*pow(1.0-nv,5.0);
  vec3 R=reflect(-V,N); col+=hemi(R)*Fr*0.3*ao*ao*specAmt*(1.0-rough*0.6);
  col+=vec3(0.55,0.6,0.7)*pow(1.0-nv,3.0)*0.08*ao*(1.0-hair);
  col*=mix(1.0,clamp(1.0-max(cav,0.0)*1.2,0.4,1.0),0.6);
  col*=mix(1.0,0.12,back);
  col*=mix(0.45,1.0,smoothstep(-0.29,-0.15,vP.y));
  col=aces(col*1.05);
  o=vec4(fxA(pow(col,vec3(1.0/2.2))),1.0);
  if(uDebug==1) o=vec4(vec3(ao),1.0);
  if(uDebug==2) o=vec4(margin,inner,beard,1.0);
}`;

export const HAIR_VS = /* glsl */ `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aT; layout(location=2) in vec2 aUV; layout(location=3) in vec2 aM;
layout(location=4) in vec3 aB; layout(location=5) in vec3 aQ; layout(location=6) in vec3 aW; uniform mat4 uVP; uniform mat4 uM; uniform vec2 uBlink2; uniform float uSq; uniform vec2 uSurp2; uniform float uLash;
uniform vec3 uSway; uniform float uSwayAmt;   // 1.25.15: head-local lag from the CPU spring, and how much this style moves
out vec3 vP; out vec3 vT; out vec2 vUV; flat out vec2 vM; out float vFade;
void main(){float bl=aP.x>0.0?uBlink2.x:uBlink2.y; vec3 p=aP+aB*bl+aQ*uSq+aW*(aP.x>0.0?uSurp2.x:uSurp2.y);
  float upL=step(0.95,aM.y)*uLash; p+=vec3(0.0,-0.0062,0.0018)*aUV.y*bl*upL;   // 1.25.10: upper lashes fold down onto the closed lid
  vFade=1.0-smoothstep(0.55,0.95,bl)*upL*0.85;   // and fade as the lid shuts, so a closed eye reads as one clean lash line
  // sway: roots fixed, tips follow (t^2), none for lashes, the under-layer or pinned tie/bun cards (layer -1 and >= 2)
  float freeHair=(1.0-uLash)*step(-0.5,aM.y)*(1.0-step(1.5,aM.y));
  p+=uSway*(uSwayAmt*freeHair*aUV.y*aUV.y*1.0);   /* one amplitude per style so clumped cards stay together */
  vP=p;vT=aT;vUV=aUV;vM=aM;gl_Position=uVP*uM*vec4(p,1.0);}`;

export const HAIR_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vP; in vec3 vT; in vec2 vUV; flat in vec2 vM; in float vFade;
uniform vec3 uCam; uniform vec3 uHair; uniform sampler2D uStr; uniform float uLash; uniform float uSolid; uniform vec4 uHi; uniform float uLong; out vec4 o;
${NOISE}
// 1.25.15 two-lobe strand highlight: sin^128 (R, tight, white) and sin^32 (TRT, broad, pigment tinted) by squaring, no pow()
vec2 lobes(float r,float trt){vec2 b=max(vec2(0.0),1.0-vec2(r*r,trt*trt)); b*=b; b*=b; b*=b; b*=b; b.x*=b.x; b.x*=b.x; return b;}
void main(){
  float t=vUV.y, x=vUV.x;
  float under=1.0-step(-0.5,vM.y), pinned=step(1.5,vM.y), layer=clamp(vM.y-2.0*pinned,0.0,1.0);
  float lc=uLong*(1.0-uLash)*(1.0-under);
  // 1.25.10 long cards: mirror-repeat the dense middle of the strand atlas along the card so long hair stays full to the tips
  float tv=mix(t,0.2+0.3*abs(fract(t*1.8)*2.0-1.0),lc);
  vec4 s=texture(uStr,vec2(x*0.5+vM.x*0.5,tv));
  float edge=smoothstep(0.0,0.3,x)*(1.0-smoothstep(0.7,1.0,x));   // ordered edges (reversed smoothstep is undefined in GLSL ES)
  float a=s.r*smoothstep(0.0,mix(0.06,0.025,under),t)*edge*(1.0-smoothstep(mix(0.75,0.93,lc),1.0,t));
  a=min(1.0,a*mix(1.0,1.5,lc)*mix(1.0,1.18,under));
  float la=min(1.0,s.r*1.4*(1.0-smoothstep(0.5,1.0,t))*smoothstep(0.0,0.2,x)*(1.0-smoothstep(0.8,1.0,x)));
  a=mix(a,la,uLash)*vFade;
  if(a<0.12) discard;
  if(uSolid>0.5){ o=vec4(0.0,0.0,0.0,smoothstep(0.12,0.45,a)); return; }   // 1.25.10: soft alpha (blended "over") so strand edges never add light over the page
  vec3 V=normalize(uCam-vP); vec3 T=normalize(vT);
  vec3 head=vP-vec3(0.0,0.035,-0.008); vec3 N=head-T*dot(head,T);
  N=dot(N,N)<1e-8?cross(T,abs(T.y)<0.9?vec3(0.0,1.0,0.0):vec3(1.0,0.0,0.0)):N; N=normalize(N);
  float fiber=clamp(s.g,0.0,1.0), cn=fract(vM.x*17.37+0.13);
  float breakup=mix(0.62,1.24,fiber)*mix(0.88,1.12,cn);
  float shade=mix(0.82,1.0,fiber)*mix(0.94,1.04,vM.x);
  float root=mix(0.62,1.0,smoothstep(0.0,mix(0.45,0.12,lc),t))*mix(0.78,1.0,layer);
  vec3 base=mix(uHair,uHi.rgb,uHi.w*step(0.6,fract(vM.x*7.31))*0.8*(1.0-uLash)*(1.0-under));
  vec3 alb=base*shade*root*mix(1.0,0.97,under);   // the under-layer is darker: depth between the locks
  float j=(fiber-0.5)*0.045+(cn-0.5)*0.018;
  vec3 TR=normalize(T+N*(0.085+j)), TT=normalize(T+N*(-0.155+j*1.4));   // opposite shifts split the two peaks along the strand
  vec3 tint=mix(vec3(0.02),base*1.3,0.92);   /* TRT tint keeps the hair's own depth, not the lifted sqrt */
  float sm=smoothstep(0.22,0.78,a)*mix(0.55,1.0,layer)*mix(1.0,0.12,under)*mix(1.0,0.05,uLash)*mix(1.0,0.72,lc)*root;
  vec3 col=vec3(0.0); vec3 Ls[3]=vec3[3](L0,L1,L2); vec3 Cs[3]=vec3[3](C0,C1,C2);
  for(int i=0;i<3;i++){ vec3 L=Ls[i]; vec3 H=normalize(L+V); float vis=clamp(dot(N,L)*0.5+0.5,0.0,1.0);
    vec2 lb=lobes(dot(TR,H),dot(TT,H));
    vec3 sp=vec3(0.03*lb.x*mix(0.82,1.12,fiber))+tint*(0.30*lb.y*breakup);
    col+=Cs[i]*(alb*vis*0.26+sp*vis*sm);
  }
  col+=alb*hemi(N)*0.32;
  col=aces(col);
  o=vec4(fxA(pow(max(col,vec3(0.0)),vec3(1.0/2.2))),a);
}`;

export const EYE_VS = /* glsl */ `#version 300 es
layout(location=0) in vec3 aP; uniform mat4 uVP; uniform mat4 uM; uniform vec3 uC; uniform float uR; out vec3 vL; out vec3 vW;
void main(){vL=aP; vW=uC+aP*uR; gl_Position=uVP*uM*vec4(vW,1.0);}`;

export const EYE_FS = /* glsl */ `#version 300 es
precision highp float; in vec3 vL; in vec3 vW; uniform vec3 uCam; uniform vec3 uIris; uniform float uSide; uniform mat3 uGaze; uniform float uIrisS; out vec4 o;
${NOISE}
void main(){
  vec3 n0=normalize(vL); vec3 V=uGaze*normalize(uCam-vW); vec3 n=uGaze*n0;
  float IRIS=0.50*uIrisS;
  float rr=length(n.xy);
  float corneaM=smoothstep(IRIS+0.03,IRIS-0.02,rr)*step(0.0,n.z);
  vec3 Nc=normalize(n+vec3(0,0,0.55)*corneaM);
  vec3 rd=refract(-V,Nc,1.0/1.376);
  float t=(0.86-n.z)/min(rd.z,-0.05);
  vec2 ip=(n.xy+rd.xy*max(t,0.0)*0.6)/IRIS;
  float ir=length(ip); float ang=atan(ip.y,ip.x);
  float pupil=0.33;
  float fib=vn(vec3(ang*34.0,ir*7.0,uSide*5.0))*0.6+vn(vec3(ang*90.0,ir*14.0,2.0))*0.4;
  vec3 iris=uIris*mix(0.5,1.3,fib);
  iris=mix(iris,uIris*1.5+vec3(0.05,0.04,0.0),smoothstep(0.5,0.42,ir)*smoothstep(pupil,pupil+0.08,ir)*0.45);
  iris*=mix(1.0,0.3,smoothstep(0.8,1.0,ir));
  iris=mix(iris,vec3(0.008),smoothstep(pupil+0.02,pupil-0.01,ir));
  vec3 sclera=vec3(0.44,0.41,0.39)*mix(1.0,0.92,fbm(n*12.0));
  sclera=mix(sclera,vec3(0.56,0.36,0.34),smoothstep(0.45,0.95,abs(n.x))*0.55);
  float irisM=smoothstep(1.04,0.96,ir)*step(0.0,n.z);
  vec3 alb=mix(sclera,iris,irisM);
  vec3 col=vec3(0.0); vec3 Ls[3]=vec3[3](L0,L1,L2); vec3 Cs[3]=vec3[3](C0,C1,C2);
  for(int i=0;i<3;i++){vec3 L=Ls[i]; float ndl=max(dot(n,L)*0.6+0.4,0.0);
    vec3 H=normalize(L+V); float nh=max(dot(Nc,H),0.0);
    float F=0.025+0.975*pow(1.0-max(dot(H,V),0.0),5.0);
    float sp=D_GGX(nh,0.035)*F*0.07;
    col+=Cs[i]*(alb*ndl*0.3+vec3(sp));}
  col+=alb*hemi(n)*0.3;
  float nv=max(dot(Nc,V),0.0); col+=hemi(reflect(-V,Nc))*(0.025+0.975*pow(1.0-nv,5.0))*0.45;
  // lid shadow onto the eyeball (upper lid casts most), corners
  float occ=smoothstep(-0.1,0.35,n.y)*0.85+smoothstep(0.5,0.9,abs(n.x))*0.45+smoothstep(-0.15,-0.5,n.y)*0.4;
  col*=1.0-clamp(occ,0.0,0.9);
  col=aces(col);
  o=vec4(fxA(pow(col,vec3(1.0/2.2))),1.0);
}`;
