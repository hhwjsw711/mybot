// The People eyeball. Alloy keeps the optic in person-real-shaders.ts.
import { NOISE } from "./person-real-shaders";
import { RIM_GLSL } from "./person-rim";

export const PERSON_EYE_FS = /* glsl */ `#version 300 es
precision highp float; in vec3 vL; in vec3 vW; uniform vec3 uCam; uniform vec3 uC; uniform vec3 uIris; uniform float uSide; uniform mat3 uGaze; uniform float uIrisS; uniform float uCry;
uniform vec3 uLook; // pupil radius, white of the eye, shine
out vec4 o;
${NOISE}
${RIM_GLSL}
void main(){
  vec3 n0=normalize(vL), toCam=normalize(uCam-vW);
  vec3 V=uGaze*toCam, n=uGaze*n0;
  float IRIS=.443*uIrisS;
  float rr=length(n.xy);
  float corneaM=(1.-smoothstep(IRIS-.03,IRIS+.05,rr))*step(0.,n.z);
  // Look through the cornea to the flat iris behind it.
  vec3 rd=refract(-V,normalize(n+vec3(0.,0.,.55)*corneaM),1./1.376);
  float depth=(.86-n.z)/min(rd.z,-.05);
  vec2 ip=(n.xy+rd.xy*max(depth,0.)*.6)/IRIS;
  float ir=length(ip), px=length(fwidth(ip)), aa=.014+.4*px;
  float pupil=uLook.x*(1.+.018*sin(3.*atan(ip.y,ip.x+1e-5)+uSide));

  // Distances to the lid edges in millimeters, along the line of sight.
  vec3 q=vW+toCam*(.0022/max(toCam.z,.35));
  float ax=q.x*uSide;
  float t=(ax-uRimX.x)/uRimX.y;
  float above=(rim(ax,uSide,0)-q.y)*1000., below=(q.y-rim(ax,uSide,1))*1000.;

  // Iris. Noise on a circle has no seam, unlike noise on an angle.
  vec2 dir=ip/max(ir,1e-4);
  float bend=.10*(vn(vec3(dir*4.,ir*4.+uSide*7.))-.5);
  vec2 fd=dir+bend*vec2(-dir.y,dir.x);
  float k=(ir-pupil)/(1.-pupil);
  float coarse=vn(vec3(fd*9.,k*1.7+uSide*3.));
  float mid=vn(vec3(fd*31.,k*1.9+4.));
  float thin=vn(vec3(fd*72.,k*2.6+9.));
  float strand=1.-abs(2.*mid-1.);
  float fib=.30*coarse+.38*strand*strand+.32*thin;
  float far=smoothstep(.025,.14,px);
  fib=mix(fib,.36,far);
  // The collarette is a ragged ring about a third of the way out.
  float collar=k-.31-.17*(coarse-.5)-.07*(thin-.5);
  float inside=1.-smoothstep(-.07,.12,collar);
  float value=dot(uIris,vec3(.24,.65,.11)), pale=smoothstep(.05,.2,value);
  // Real irises carry little pigment color. Mute the swatch, blue most of all.
  float blue=smoothstep(.0,.25,uIris.b-uIris.r);
  vec3 stroma=mix(uIris,vec3(value),mix(.42,.66,blue))*mix(.98,.80,pale);
  // A straw-colored ring surrounds the pupil. Over blue it reads as pale gray with flecks of gold.
  vec3 gold=vec3(.25,.155,.062);
  vec3 ringTone=mix(mix(stroma*.9,gold,.58),mix(stroma*1.2,vec3(.21,.20,.165),.72)+gold*.45*smoothstep(.5,.75,coarse),blue);
  vec3 centre=mix(stroma*1.12+vec3(.017,.0085,.004),ringTone,pale);
  vec3 iris=mix(stroma,centre,inside*mix(.55,.72,coarse));
  iris*=mix(.40,1.45,smoothstep(.08,.82,fib));
  // Pale fibres stand out over a darker base in blue and gray eyes.
  iris+=(.05+.30*pale)*mix(stroma,vec3(value),.4)*pow(strand,5.)*(1.-far);
  iris*=1.+.3*(1.-smoothstep(.015,.07,abs(collar)))*(1.-far);
  // Small openings in the front layer, between the collarette and the rim.
  float crypt=smoothstep(.66,.8,vn(vec3(fd*7.,k*4.3+uSide*11.)))*smoothstep(.2,.36,k)*(1.-smoothstep(.58,.78,k));
  iris*=1.-.55*crypt*(1.-far);
  // The cornea focuses the key light on the far side of the iris.
  vec3 key=uGaze*L0;
  iris*=.80+.56*smoothstep(-.75,.95,-dot(ip,normalize(key.xy+vec2(1e-4))));
  float ringEdge=ir+.05*(coarse-.5)+.02*(thin-.5);
  iris*=mix(vec3(1.),mix(vec3(.16,.13,.12),vec3(.20,.24,.30),pale),smoothstep(.76,.985,ringEdge));
  iris=mix(iris,iris*vec3(.36,.25,.2),1.-smoothstep(pupil+.005,pupil+.055+.03*thin,ir));
  iris=mix(iris,vec3(.0035,.003,.003),1.-smoothstep(pupil-aa,pupil+aa,ir));

  // Sclera: warm at the corners, cooler beside the iris, a few fine vessels.
  float corner=smoothstep(.38,1.02,abs(t));
  vec3 sclera=mix(vec3(.255,.228,.205),vec3(.52,.51,.50),uLook.y);
  sclera*=mix(1.,.93,fbm(n*9.));
  float calm=1.-.62*uLook.y;
  sclera*=mix(vec3(1.),vec3(.95,.74,.69),corner*(.32+.62*calm));
  sclera*=mix(vec3(1.),vec3(.80,.83,.88),(1.-smoothstep(1.,1.24,ir))*step(0.,n.z));
  vec2 mm=n.xy*15.;
  vec2 wander=vec2(vn(vec3(mm*.55,2.+uSide)),vn(vec3(mm*.55,8.+uSide)))*2.6;
  float veinA=abs(vn(vec3((mm+wander)*vec2(.34,1.15),5.*uSide))-.5);
  float veinB=abs(vn(vec3((mm-wander)*vec2(.8,1.9),3.+uSide))-.5);
  float vw=.75*length(fwidth(mm));
  float vessels=(1.-smoothstep(.006,.03+.05*vw,veinA))*.8+(1.-smoothstep(.004,.022+.06*vw,veinB))*.42;
  vessels*=smoothstep(.34,.86,abs(t))*smoothstep(1.12,1.5,ir)*(1.-smoothstep(.12,.6,vw))*smoothstep(.3,.62,vn(vec3(mm*.3,uSide)));
  sclera*=1.-vec3(.10,.50,.47)*min(1.,vessels)*calm;

  float irisM=(1.-smoothstep(.93-aa,1.055+aa,ir+.02*(coarse-.5)))*step(0.,n.z);
  vec3 alb=mix(sclera,iris,irisM);
  // Tear duct: a small wet pink mound at the inner corner, and the fold beside it.
  float lump=vn(vec3(mm*1.35,4.*uSide));
  float duct=smoothstep(-.64,-.80,t+.07*(lump-.5));
  float plica=smoothstep(-.46,-.68,t)*(1.-duct);
  alb=mix(alb,alb*vec3(.96,.72,.68),plica*.7);
  alb=mix(alb,mix(vec3(.27,.10,.082),vec3(.37,.175,.145),lump),duct*.92);

  // Contact shadow follows the lids. Skin bounces warm light into it.
  float shade=.52*exp(-max(above,0.)*.62)+.36*exp(-max(above,0.)*.24)+.30*exp(-max(below,0.)*1.3);
  shade+=.40*smoothstep(.55,1.04,abs(t));
  shade=clamp(shade,0.,.86);
  vec3 occ=mix(vec3(1.),vec3(.20,.125,.105),shade);

  // The cornea is more curved than the globe, which keeps its reflection small.
  vec3 Nc=normalize(vec3(n.xy*mix(1.,1.38,corneaM),max(n.z,.02)));
  vec3 bump=vec3(vn(vec3(mm*.9,1.))-.5,vn(vec3(mm*.9,6.))-.5,0.);
  Nc=normalize(Nc+bump*(.035*(1.-corneaM)+.55*duct));
  vec3 col=vec3(0.), reflection=vec3(0.); vec3 Ls[3]=vec3[3](L0,L1,L2); vec3 Cs[3]=vec3[3](C0*keyTint(),C1*uStudio.x,C2);
  float gloss=mix(.25,1.55,uLook.z)*uStudio.z;
  for(int i=0;i<3;i++){
    vec3 L=uGaze*Ls[i];
    // Light scatters inside the white, so its shading stays soft.
    float ndl=max(dot(n,L)*.55+.45,0.);
    vec3 H=normalize(L+V); float nh=max(dot(Nc,H),0.);
    float F=.025+.975*pow(1.-max(dot(H,V),0.),5.);
    float sp=(.05*smoothstep(.9975,.9998,nh)+F*.5*pow(nh,90.)+.05*duct*pow(nh,24.))*gloss;
    reflection+=Cs[i]*sp;
    col+=Cs[i]*alb*ndl*.27;
  }
  col+=alb*hemi(n0)*.34;
  col*=occ;
  float nv=max(dot(Nc,V),0.);
  vec3 Nh=transpose(uGaze)*Nc;
  reflection+=hemi(reflect(-toCam,Nh))*(.02+.98*pow(1.-nv,5.))*.4*gloss;

  // A window beside the camera, reflected in the curved cornea. The lashes
  // break its top edge. It shrinks to a plain glint at portrait size.
  vec3 light=normalize(toCam*.80+L0*.20);
  vec2 g=Nh.xy-light.xy;
  // Lean and bow the panes with the curve of the cornea.
  g.x+=.22*g.y-1.7*g.y*g.y; g.y+=1.9*g.x*g.x;
  vec2 fw=fwidth(g);
  vec2 size=max(vec2(.060,.118),.62*fw);
  vec2 e=(size-abs(g))/max(fw*1.1,vec2(.022,.030));
  float panel=smoothstep(0.,1.,min(e.x,e.y)+.5)*step(0.,n.z);
  float fine=1.-smoothstep(.010,.030,fw.x);
  float bars=max(1.-smoothstep(.003,.009,abs(g.x-.006)),1.-smoothstep(.003,.009,abs(g.y-.022)));
  float haze=.62+.38*smoothstep(-.10,.10,g.y+.4*g.x);
  float lashShade=smoothstep(.40,.60,vn(vec3(g.x*170.+g.y*52.,g.y*9.,uSide*3.)))*smoothstep(-.01,.10,g.y);
  panel*=mix(1.,haze*(1.-.5*bars)*(1.-.85*lashShade),fine);
  // The white is less curved and rougher, so it only holds a faint copy.
  panel*=mix(.10,1.,corneaM);
  // Second, dimmer light low on the other side.
  vec2 g2=Nh.xy-normalize(toCam*.86+vec3(-L0.x,-.32,.5)*.2).xy;
  float fillPanel=exp(-dot(g2*vec2(8.,17.),g2*vec2(8.,17.)));
  float sky=exp(-dot(g*vec2(1.5,2.1),g*vec2(1.5,2.1))*9.);
  float clear=smoothstep(.15,1.5,above)*smoothstep(.05,.5,below)*(1.-duct);
  reflection+=(vec3(1.02,1.05,1.09)*panel*mix(1.15,.66,fine)+vec3(.034,.038,.045)*sky+vec3(.05,.052,.055)*fillPanel*corneaM)*clear*keyTint()*gloss;

  // Tears collect in a thin bright line where the globe meets the lower lid.
  float lineW=max(.075,.5*fwidth(below));
  float line=exp(-pow((below-.24)/lineW,2.))*smoothstep(1.02,.86,abs(t));
  float broken=.08+.92*smoothstep(.44,.74,vn(vec3(q.x*560.,2.,uSide)));
  float facing=.45+.55*smoothstep(-.5,.7,dot(n0,L0));
  float wet=line*broken*facing*min(1.,.16/lineW+.25);
  reflection+=vec3(.36,.365,.37)*wet*gloss;
  reflection*=1.-.72*shade*(1.-line);
  if(uCry>0.){
    float pool=smoothstep(0.,.75,uCry)*smoothstep(.52,.91,n0.z);
    float edge=(below-1.45)/15.;
    float film=1.-smoothstep(0.,.16,abs(edge));
    reflection+=vec3(.48,.68,.84)*pool*(.045*film+.28*exp(-1500.*edge*edge)*(.3+broken))+pool*vec3(.005,.007,.009);
  }
  col=aces(col+reflection);
  vec3 lit=inspectLayer(vW.x,fxA(pow(col,vec3(1./2.2))),n0,alb,1.-shade,reflection);
  o=vec4(partTint(lit,partEyes),1.);
}`;

export const LASH_VS = /* glsl */ `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aT; layout(location=2) in vec2 aUV; layout(location=3) in vec2 aM;
layout(location=4) in vec3 aB; layout(location=5) in vec3 aQ; layout(location=6) in vec3 aW; layout(location=7) in vec3 aStem; // radius, offset from the root in y and z
uniform mat4 uVP; uniform mat4 uM; uniform vec3 uCam; uniform float uHeight; uniform vec2 uBlink2; uniform vec2 uSq; uniform vec2 uSurp2;
out vec3 vP; out vec3 vT; out vec3 vRight; out vec2 vUV; flat out vec2 vM; flat out float vFade;
void main(){
  bool plus=aP.x>0.;
  float bl=plus?uBlink2.x:uBlink2.y, sq=plus?uSq.x:uSq.y, wide=plus?uSurp2.x:uSurp2.y;
  vec3 p=aP+aB*bl+aQ*sq+aW*wide, T=aT;
  // Roll the upper lashes forward and down as the lid comes over the eye.
  float roll=(.98*min(1.,bl+.62*sq)-.18*wide)*step(.95,aM.y);
  float c=cos(roll), s=sin(roll);
  p.yz+=vec2(c*aStem.y-s*aStem.z,s*aStem.y+c*aStem.z)-aStem.yz;
  T.yz=vec2(c*aT.y-s*aT.z,s*aT.y+c*aT.z);
  vec3 right=cross(T,uCam-p);
  right/=max(length(right),1e-5);
  // Widen a lash that is thinner than a pixel and fade it to match.
  vec4 mid=uVP*(uM*vec4(p,1.));
  float pixel=mid.w/(uHeight*length(vec3(uVP[0].y,uVP[1].y,uVP[2].y))*length(uM[0].xyz));
  float radius=max(aStem.x,.85*pixel);
  vFade=max(.2,pow(aStem.x/radius,.62));
  p+=right*aUV.x*radius;
  vP=p; vT=T; vRight=right; vUV=aUV; vM=aM;
  gl_Position=uVP*(uM*vec4(p,1.));
}`;

export const LASH_FS = /* glsl */ `#version 300 es
precision highp float; in vec3 vP; in vec3 vT; in vec3 vRight; in vec2 vUV; flat in vec2 vM; flat in float vFade;
uniform vec3 uCam; uniform vec3 uLash; uniform float uSolid; out vec4 o;
${NOISE}
void main(){
  float across=clamp(abs(vUV.x),0.,1.), aa=clamp(fwidth(vUV.x),.04,.9);
  float a=(1.-smoothstep(1.-aa,1.,across))*(1.-smoothstep(.86,1.,vUV.y))*vFade;
  // Lower lashes are finer and let more skin through.
  a*=mix(.78,1.,step(.95,vM.y));
  if(a<.1) discard;
  if(uSolid>.5){ o=vec4(0.,0.,0.,smoothstep(.12,.45,a)); return; }
  vec3 V=normalize(uCam-vP), T=normalize(vT), R=normalize(vRight);
  vec3 N=normalize(R*vUV.x+normalize(cross(R,T))*sign(dot(cross(R,T),V))*sqrt(max(0.,1.-across*across)));
  vec3 alb=uLash*mix(.75,1.3,vM.x)*mix(.8,1.25,vUV.y);
  vec3 col=alb*hemi(N)*.35, reflection=vec3(0.); vec3 Ls[3]=vec3[3](L0,L1,L2); vec3 Cs[3]=vec3[3](C0*keyTint(),C1*uStudio.x,C2);
  for(int i=0;i<3;i++){
    float th=dot(T,normalize(Ls[i]+V));
    vec3 sp=vec3(.030)*pow(max(0.,1.-th*th),40.)*max(0.,dot(N,Ls[i])*.6+.4)*uStudio.z;
    reflection+=Cs[i]*sp;
    col+=Cs[i]*(alb*(dot(N,Ls[i])*.5+.5)*.3+sp);
  }
  col=aces(col);
  vec3 lit=inspectLayer(vP.x,fxA(pow(max(col,vec3(0.)),vec3(1./2.2))),N,alb,1.,reflection);
  o=vec4(partTint(lit,partHair),a);
}`;
