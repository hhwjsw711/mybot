// The surface coordinates follow the rest mesh. Soft internal ribs show through the
// frosted shell while highlights follow the deformed face and the moving camera.
export const ALLOY_FACE = /* glsl */ `
vec3 alloyFace(){
  vec3 p=vRest*1000.;
  p.x=abs(p.x);
  vec3 n=normalize(vN), v=normalize(uCam-vP);
  // Keep a machined bridge and diffuse the fine nostril creases, even at
  // full jaw travel. Blend back to the moving mouth and orbital rims.
  float bridge=(1.-smoothstep(10.,24.,p.x))*smoothstep(-31.,-16.,p.y)
               *(1.-smoothstep(6.,22.,p.y))*smoothstep(58.,86.,p.z);
  vec3 plane=normalize(vec3(vRest.x*48.,clamp((p.y+6.)*.073,-.72,.5),1.));
  n=normalize(mix(n,plane,bridge*.75));
  float edge=pow(1.-clamp(dot(n,v),0.,1.),3.);
  if(vZ2.w>0.){
    // Recessed graphite liner. Catch a little light on the bottom lip.
    float lower=smoothstep(.0,.036,uMouth.x-vP.y);
    return vec3(.018,.027,.039)+vec3(.06,.075,.09)*lower*(1.-smoothstep(.0,.38,vZ2.w));
  }
  float milky=vn(p*.075);
  float frost=vn(p*1.37);
  float ao=mix(clamp(vZ1.z,0.,1.),.97,.82*bridge);
  float cheek=p.y-.69*sqrt(p.x*p.x+87.)+78.;
  float chin=smoothstep(31.,60.,p.z)*(1.-smoothstep(-39.,-19.,p.y));
  float truss=1.-smoothstep(1.,4.,abs(cheek-4.));
  float vents=1.-smoothstep(.3,2.1,abs(p.x+.17*p.y+5.));
  float side=smoothstep(40.,65.,p.x);
  float frame=p.z-.16*p.y;
  float seam=1.-smoothstep(.25,1.+fwidth(frame)*.6,abs(frame-19.));
  float inset=(1.-smoothstep(1.,12.,abs(frame-7.)))*side;
  float density=clamp((.28*truss+.16*vents*(1.-smoothstep(-65.,-49.,p.y)))*chin+(.42*seam+.4*inset)*side,0.,.6);
  // A recessed acoustic pickup under each temple and a bevel at the faceplate edge.
  float port=length(p.yz-vec2(13.,-4.));
  float cap=side*(1.-smoothstep(13.,18.,port));
  float vent=side*(1.-smoothstep(.5,1.5,abs(port-11.)));
  density+=.42*cap+.21*vent;
  vec3 base=mix(vec3(.31,.385,.455),vec3(.41,.5,.57),milky);
  base*=max(.12,1.+.027*(frost-.5)-density);
  // Internal supports are clearer near the temples, behind the faceplate.
  float temple=side*smoothstep(12.,43.,p.y)*(1.-smoothstep(67.,92.,p.y));
  float traces=smoothstep(.68,.96,cos(frame*.53+.013*p.y))*.6+vn(.19*p)*.4;
  base*=1.-temple*(.26*traces+.12)*(1.-smoothstep(16.,45.,abs(frame+5.)));
  float surround=length((p.xy-1000.*vec2(abs(uEye.x),uEye.y))/vec2(22.,15.));
  float socket=(1.-smoothstep(.40,1.32,surround))*smoothstep(32.,58.,p.z);
  base*=1.-.23*socket-.17*vZ2.y;
  float joint=1.-smoothstep(.55,1.8,abs(p.y-1000.*uMouth.x));
  base*=1.-.94*joint*smoothstep(.12,.6,vZ0.x);
  float mark=1.-smoothstep(.4,1.4,abs(frame-20.5));
  base+=.095*mark*side;
  float wrap=.18*uStudio.w;
  float key=max(0.,(dot(n,L0)+wrap)/(1.+wrap));
  vec3 diffuse=.32*hemi(n)+.78*keyTint()*key+.18*uStudio.x*max(0.,dot(n,L1));
  diffuse+=.55*C2*max(0.,dot(n,L2));
  vec3 r=reflect(-v,n);
  float sheen=max(dot(r,L0),0.);
  vec3 coat=keyTint()*(.22*pow(sheen,6.)+.58*pow(sheen,42.));
  coat+=C2*(.47*pow(max(dot(r,L2),0.),10.)+.12*edge);
  coat+=.27*vec3(.69,.85,1.)*smoothstep(.76,1.,dot(r,L1))*uStudio.x;
  vec3 col=(base*diffuse+coat*uStudio.z*(1.-.5*socket))*mix(.12,1.,ao*ao);
  return pow(aces(max(vec3(.0001),col)),vec3(1./2.2));
}`;
