// Head-local coordinates keep the diffuser and the recessed frame attached
// to the shell as the camera orbits and the expression moves.
export const ALLOY_FACE = /* glsl */ `
vec3 alloyFace(out vec3 tint){
  vec3 p=vRest*1000.;
  vec3 n=normalize(vN), v=normalize(uCam-vP);
  float pixel=clamp(fwidth(p.y),.26,1.7);
  if(vZ2.w>0.){
    tint=partMouth;
    float lower=smoothstep(.0,.036,uMouth.x-vP.y);
    return vec3(.018,.027,.039)+vec3(.06,.075,.09)*lower*(1.-smoothstep(.0,.38,vZ2.w));
  }
  float x=abs(p.x);
  float front=smoothstep(38.,79.,p.z);
  vec2 eye=(vec2(x,p.y)-1000.*vec2(abs(uEye.x),uEye.y))/vec2(21.,15.);
  float surround=length(eye);
  float socket=(1.-smoothstep(.42,1.36,surround))*front;
  // Broad cheeks soften the human muscle folds without rounding off the
  // nose tip, lid rims or the opening of the mechanical mouth.
  float bridge=(1.-smoothstep(5.,22.,x))*smoothstep(-26.,-14.,p.y)*(1.-smoothstep(10.,28.,p.y));
  float face=front*smoothstep(-78.,-50.,p.y)*(1.-smoothstep(0.,46.,p.y));
  vec3 shield=normalize(vec3(p.x*(.017+.012*smoothstep(12.,65.,-p.y)),.004*p.y+.06,1.));
  float muzzle=(1.-smoothstep(11.,30.,x))*smoothstep(-32.,-12.,p.y)*(1.-smoothstep(-9.,4.,p.y));
  n=normalize(mix(n,shield,face*(1.-socket)*(.56-.45*bridge+.22*muzzle)));
  float edge=pow(1.-clamp(dot(n,v),0.,1.),3.);
  float ao=mix(clamp(vZ1.z,0.,1.),1.,.91*face);
  // Under the pearl coat the darker side housings follow the curve of
  // the cranium. Project through a few millimetres of diffusing material.
  vec3 q=p-4.*v;
  q.x=abs(q.x);
  float grain=vn(p*1.31)-.5;
  float milk=vn(q*.078)-.5;
  float side=smoothstep(36.,66.,q.x);
  float frame=q.z-.14*q.y;
  float temple=side*(1.-smoothstep(13.,51.,abs(frame+4.)))*smoothstep(-49.,21.,q.y)
    *(1.-smoothstep(62.,116.,q.y));
  // Ribs sweep from the receiver around a recessed round housing.
  vec2 hub=vec2(frame+8.,q.y-49.);
  float radius=length(hub);
  float core=1.-smoothstep(12.,31.,radius);
  float arc=1.-smoothstep(1.,5.,abs(radius-20.+milk*3.));
  float brace=1.-smoothstep(.8,5.,abs(hub.x*.87+abs(hub.y)*.57));
  float under=temple*(.39+.36*core+.21*milk-.19*arc-.19*brace);
  // Keep the recessed supports on the outer jaw, clear of the mouth and chin.
  float jaw=smoothstep(22.,38.,q.x)*smoothstep(30.,69.,q.z)*(1.-smoothstep(-58.,-22.,q.y));
  under+=.28*jaw*(1.-smoothstep(.9,5.2,abs(q.y-.74*q.x+79.)));
  float seam=side*(1.-smoothstep(.5,3.,abs(frame-18.)));
  vec3 base=vec3(.366,.396,.442)*(1.+.24*milk+.102*grain-.13*seam-under);
  base*=1.-.17*socket-.06*vZ2.y;
  // Measure in bind space. The upper and lower rims sit 1.5 and .45 mm
  // above the lip anchor and meet as the jaw closes.
  float gap=p.y-1000.*uMouth.x-1.+.38*smoothstep(5.,24.,x);
  float lips=(1.-smoothstep(18.,22.,x))*front;
  float joint=lips*(1.-smoothstep(.77,1.1+pixel*.67,abs(gap)));
  tint=mix(partHead,partMouth,joint);
  base*=1.-.32*lips*exp(-gap*gap*.066);
  float wrap=.21*uStudio.w;
  float key=max(0.,(dot(n,L0)+wrap)/(1.+wrap));
  vec3 diffuse=.42*hemi(n)+.67*keyTint()*key+.18*uStudio.x*max(0.,dot(n,L1));
  diffuse+=.42*C2*max(0.,dot(n,L2));
  // The large overhead diffuser rolls over the crown, with a longer,
  // cooler strip reflected in the silhouette of the cheek.
  float up=dot(n,uUp);
  vec3 r=reflect(-v,n);
  float sheen=max(dot(r,L0),0.);
  vec3 coat=keyTint()*(.15*pow(sheen,6.)+.34*pow(sheen,35.));
  coat+=C2*(.53*pow(max(dot(r,L2),0.),12.)+.18*edge);
  coat+=.23*vec3(.62,.88,1.)*smoothstep(.77,1.,dot(r,L1))*uStudio.x;
  coat+=.19*vec3(.61,.9,1.)*max(0.,dot(n,L1))*edge*uStudio.x;
  coat+=vec3(1.04,1.,.94)*smoothstep(.25,1.,up)*smoothstep(15.,114.,p.y)*1.16;
  vec3 col=(base*diffuse+coat*uStudio.z*(1.-.69*socket))*mix(.21,1.,ao*ao);
  col=mix(col,vec3(.011,.016,.019),joint*.97);
  return pow(aces(max(vec3(.0001),col)),vec3(1./2.2));
}`;
