#version 300 es
layout(location=0) in vec3 aP;
layout(location=1) in vec3 aN;
layout(location=2) in float aPart;
uniform mat4 uVP, uBody;
uniform vec4 uPose, uLife, uAction, uEyes, uLamp;
uniform vec3 uBump;
out vec3 vLocal, vPosition, vWorld, vNormal, vHead;
flat out float part;

mat2 turn(float a) {
  float s=sin(a), c=cos(a);
  return mat2(c,s,-s,c);
}

// Integrate the sleeve centre along a circular elbow. The cross sections turn
// with the tangent, so even the inside of a deep fold keeps its volume.
void arm(inout vec3 p, inout vec3 n, float wave, float swing, float hug, float spread) {
  float side=sign(p.x), s=-p.y;
  float bump=side<0. ? uBump.x : 0.;
  float reach=wave+hug+bump;
  float fan=bump*uBump.y;
  float fist=bump-fan;
  float shoulder=wave*.34+hug*1.30+bump*1.275;
  float elbow=wave*2.4+hug*.67+bump*.746+fan*(.28+.045*uBump.z);
  float start=1.70, span=1.47;
  float arc=clamp(s-start,0.,span);
  float a=elbow*arc/span;
  vec2 mid=vec2(-arc,0.);
  if(elbow>.001) mid=vec2(-sin(a),1.-cos(a))*span/elbow;
  // The fingertips curl back toward the belly as the arm settles.
  if(part==4.) {
    float curl=(1.-wave-bump)*.87+fist*1.89;
    float tip=max(0.,s-4.32);
    if(curl>.001 && tip>0.) {
      float r=.34/curl;
      float bend=min(tip,.34)/r;
      p.yz=vec2(-4.32,-r-.02)+turn(bend)*vec2(-max(0.,tip-.34),p.z+r+.02+.14*min(tip,.34)*(1.-wave));
      n.yz=turn(bend)*n.yz;
    }
    float spreadTip=(abs(aP.x)-2.34)*fan*smoothstep(4.315,4.79,s);
    p.x+=side*spreadTip*(.76+.15*uBump.z);
  } else if(part==3.5) {
    float tuck=smoothstep(4.1,4.55,s);
    p.x+=side*tuck*(.29*fist+.046*(1.-reach));
    p.z+=tuck*(.12*(1.-reach)-.006*fist);
    p.y+=tuck*(.1*fist+.064*(1.-reach));
  }
  // The palm faces in at rest and turns out to wave.
  float twist=-side*(1.-reach+1.41*hug+1.42*bump-1.25*fan)*smoothstep(2.97,4.34,s);
  p.xz=turn(twist)*(p.xz-vec2(side*2.34,0.))+vec2(side*2.34,0.);
  n.xz=turn(twist)*n.xz;
  float wrist=wave*smoothstep(3.82,4.36,s)*.34;
  // Keep the curled finger's local offset after computing the elbow arc.
  p.yz=vec2(-.55,0.) + mid + turn(-a)*vec2(p.y+start+arc,p.z);
  p.yz=turn(-shoulder)*p.yz + vec2(-1.15,0.);
  n.yz=turn(-shoulder-a)*n.yz;
  vec2 hinge=turn(-shoulder)*(vec2(-.55,0.)+mid+turn(-elbow)*vec2(-1.,0.))+vec2(-1.15,0.);
  p.yz=turn(-wrist)*(p.yz-hinge)+hinge;
  n.yz=turn(-wrist)*n.yz;
  // Turn the palm inwards, then swing the hand from the elbow.
  float swivel=side*(.365*wave + hug*.12 + bump*.395 - fan*.139);
  p.xz=turn(swivel)*(p.xz-vec2(side*1.27,0.))+vec2(side*1.27,0.);
  n.xz=turn(swivel)*n.xz;
  float wrap=side*pow(hug,2.)*.69*smoothstep(2.38,4.12,s);
  vec2 hingeXZ=vec2(side*1.78,1.78);
  p.xz=turn(wrap)*(p.xz-hingeXZ)+hingeXZ;
  n.xz=turn(wrap)*n.xz;
  float angle=(swing+.03*wave)*smoothstep(1.6,3.95,s) + side*spread;
  vec2 pivot=vec2(side*1.64,-1.88);
  p.xy=turn(angle)*(p.xy-pivot)+pivot;
  n.xy=turn(angle)*n.xy;
}

void main() {
  part=aPart;
  vec3 p=aP, n=aN;
  float wave=uAction.x, hug=uAction.z, smile=uAction.w;
  float bow=uEyes.w, voice=uLife.z;
  float lift=.019*uLife.y + uLife.x*.86 + .04*smile - .09*bow;
  float yaw=uPose.x, pitch=uPose.y-.042*voice, roll=uPose.z;
  float bodyTurn=.16*yaw-.058*wave;
  float lean=clamp(uPose.w,-.16,.14);
  vec3 head=vec3(-.158*sin(roll),.122+lift,.20+lean);
  if(part==1.) {
    p.xy=turn(roll)*p.xy;
    n.xy=turn(roll)*n.xy;
    p.yz=turn(-pitch)*p.yz;
    n.yz=turn(-pitch)*n.yz;
    p.xz=turn(-yaw+bodyTurn)*p.xz;
    n.xz=turn(-yaw+bodyTurn)*n.xz;
    p+=head;
  } else if(part<5.) {
    if(part>=3.) {
      bool right=p.x<0.;
      float spread=.015*uLife.y+.037*smile+.066*uLamp.z+.043*uLamp.w;
      arm(p,n,right ? wave : 0.,right ? uAction.y : 0.,hug,spread);
    }
    float upper=smoothstep(-5.1,-1.15,p.y);
    p.y+=lift*upper;
    p.z+=lean*.49*upper;
  }
  vHead=head;
  vLocal=aP;
  vPosition=p;
  if(part<5.) {
    float angle=-bodyTurn*smoothstep(-5.2,-1.4,aP.y);
    p.xz=turn(angle)*p.xz;
    n.xz=turn(angle)*n.xz;
  }
  vWorld=(uBody*vec4(p,1.)).xyz;
  vNormal=mat3(uBody)*n;
  gl_Position=uVP*vec4(vWorld,1.);
}
