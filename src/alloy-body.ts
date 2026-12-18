// A single indexed mesh. Dimensions are millimetres in the realistic head's bind pose.
import type { PersonFrame } from "./person-gl";
import { NOISE } from "./person-real-shaders";

type V = [number, number, number];
type Section = [position: number, radius: number, occlusion?: number];
type Program = { p: WebGLProgram; u(name: string): WebGLUniformLocation | null };
const ceramic = 0, chrome = 1, graphite = 2, rubber = 3, brushed = 4;
const zero: V = [0, 0, 0];
const sub = (a: V, b: V): V => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const add = (a: V, b: V, k: number): V => [a[0]+b[0]*k, a[1]+b[1]*k, a[2]+b[2]*k];
const cross = (a: V, b: V): V => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const unit = (a: V): V => add(zero, a, 1/(Math.hypot(...a) || 1));

function machine() {
  const vertices: number[] = [], indices: number[] = [];
  // Sweep a closed section along a profile, smoothing each bevel independently
  // of the spacing of the rings. Attachment 0 is the torso, 1 is the head.
  function loft(material: number, sides: number, rows: number, point: (i: number, angle: number) => V,
                attachment: number | ((i: number) => number) = 0, axis = zero, shade?: (i: number) => number) {
    const start = vertices.length / 12;
    const grid = Array.from({ length: rows }, (_, i) =>
      Array.from({ length: sides }, (_, j) => point(i, j * 2 * Math.PI / sides)));
    for (let i = 0; i < rows; i++) {
      const row = grid[i], weight = typeof attachment === "number" ? attachment : attachment(i);
      for (let j = 0; j < sides; j++) {
        const p = row[j], next = (j+1) % sides;
        const tangent = sub(row[next], row[(j+sides-1) % sides]);
        const before = unit(sub(p, grid[Math.max(0,i-1)][j]));
        const after = unit(sub(grid[Math.min(i+1, rows-1)][j], p));
        const normal = unit(cross(tangent, add(before, after, 1)));
        vertices.push(...p, ...normal, material, weight, shade?.(i) ?? 1, ...axis);
        if (i > 0) {
          const a = start + i*sides + j, b = a - j + next;
          indices.push(a-sides, b-sides, a, a, b-sides, b);
        }
      }
    }
  }

  function turn(material: number, a: V, b: V, profile: Section[], sides = 24, joint: 0 | 1 | "link" = 0) {
    const axis = sub(b, a), n = unit(axis);
    const x = unit(cross(n, Math.abs(n[0]) > .9 ? [0,1,0] : [1,0,0])), y = cross(n, x);
    loft(material, sides, profile.length, (i, t) => {
      const [u, r] = profile[i];
      return add(add(add(a,axis,u), x, r*Math.cos(t)), y, r*Math.sin(t));
    }, joint === "link" ? i => profile[i][0] : joint, axis, i => profile[i][2] ?? 1);
  }

  // The breastplate flares from the neck in one continuous curve. Give the
  // collarbone a gentle dip and roll the lower edge into a recessed gasket.
  const shell: [y: number, rx: number, rz: number, z: number, ao: number][] = [
    [-136,37,34,-27,.2], [-119,37,34,-27,.54], [-117,38,35,-27,.8],
    [-117,41,38,-27,.89], [-119,43,40,-27,.93], [-125,45,42,-27,.96],
    [-132,50,45,-27,.98], [-140,60,49,-27,1], [-151,76,56,-26,1],
    [-164,93,63,-24,1], [-178,105,70,-22,1], [-192,110,76,-20,1],
    [-210,111,79,-19,1], [-229,107,80,-18,1], [-251,99,79,-16,.97],
    [-265,93,75,-16,.92], [-269,91,73,-16,.84], [-271,88,70,-16,.65],
    [-271,85,68,-16,.3], [-268,83,66,-16,.2],
  ];
  loft(ceramic, 80, shell.length, (i,t) => {
    const [y,rx,rz,z] = shell[i], x = Math.sin(t), f = Math.cos(t);
    const k = Math.max(0, (rx-45)/66);
    return [x*rx, y + x*x*Math.max(0,(-y-176)*.145),
      z + f*(rz + k*x*x*22) - (f > 0 ? k*3.2*Math.exp(-x*x*55) : 0)];
  }, 0, zero, i => shell[i][4]);
  loft(graphite, 64, 5, (i,t) => {
    const [rx,rz,y] = [[86,66,-263],[86,67,-273],[82,64,-277],[70,55,-277],[.01,.01,-277]][i];
    const x = Math.sin(t);
    return [x*rx, y + 14*x*x*rx/86, -16 + Math.cos(t)*(rz + x*x*rx*.165)];
  });
  // Neck turntable, flexible central bellows and the coupler seated in the skull.
  turn(graphite,[0,-141,-27],[0,-112,-27],[[0,.01],[0,35],[.77,35],[.88,34],[.88,29],[1,27],[1,.01,.25]],48);
  turn(chrome,[0,-119,-27],[0,-115,-27],[[0,33],[.25,35],[.76,35],[1,33]],48);
  const rings: Section[] = [[0,20]];
  for (let i = 0; i < 8; i++) {
    rings.push([(i+.1)/8,17,.45],[(i+.25)/8,19],[(i+.66)/8,19],[(i+.9)/8,17,.45]);
  }
  turn(graphite,[0,-115,-27],[0,-60,-24],rings,28,"link");
  turn(graphite,[0,-76,-21],[0,-32,-21],
    [[0,.01],[0,21],[.1,29],[.28,38],[.48,42],[.58,42],[.79,41],[1,33],[1,.01]],56,1);

  for (const s of [-1,1]) {
    // Each receiver has a satin bezel, a recessed brushed disc and a port.
    // Rigidly attach the whole assembly to the skull, clear of the jaw.
    const ear: V = [s*49,9,-7], face: V = [s*69,9,-7];
    turn(graphite,ear,face,[[0,17],[.58,19.5],[.72,19.5],[.78,19],[.78,.01]],40,1);
    turn(ceramic,ear,face,[[.65,18.5],[.74,19],[.86,18.3],[.93,17],[.96,15.7],[.95,14],[.89,13.6]],40,1);
    turn(chrome,ear,face,[[.89,14.5],[.96,14],[.97,13.3],[.95,12.8],[.87,12.6]],40,1);
    turn(graphite,ear,face,[[.78,13.5],[.91,13.4],[.91,.01]],40,1);
    turn(brushed,ear,face,[[.89,12],[.94,12],[.965,11],[.98,5],[.97,3.5],[.94,3.1]],40,1);
    turn(graphite,ear,face,[[.91,3.5],[.96,3.5],[.95,.01]],24,1);

    // The bright rods run between rotating temple sockets and fixed clavicle
    // anchors. Each shaft continues inside a darker telescoping sleeve.
    for (const front of [-1,1]) {
      const a: V = [s*(front > 0 ? 13 : 30), -134, front > 0 ? 14 : -54];
      const b: V = [s*(front > 0 ? 35 : 28), -53, front > 0 ? -8 : -49];
      turn(graphite,a,b,[[0,8],[.11,7.8],[.13,7],[.13,4.5],[.53,4.5],[.57,4],[.57,2]],16,"link");
      turn(chrome,a,b,[[.13,5],[.16,5.6],[.22,5.6],[.23,5],[.48,5],[.5,5.5],[.54,5.5],[.56,3.3],[.9,3.3],[.95,4.5],[1,4.5]],16,"link");
      turn(rubber,a,b,[[.8,3.5],[.83,5],[.89,5],[.91,6],[1,6]],16,"link");
      turn(chrome,a,b,[[.81,4],[.83,5.3],[.86,5.3],[.87,4]],16,"link");
    }
    // Curved return hoses behind the actuators.
    for (const lane of [0,1]) {
      loft(rubber, 12, 17, (i,t) => {
        const u = i/16, bend = Math.sin(Math.PI*u), radius = lane ? 2.2 : 4;
        return [s*(46+lane*7-u*18+bend*13+Math.cos(t)*radius),
          -151+u*97, -28-lane*14-bend*21+Math.sin(t)*radius];
      }, i => i/16, [-s*18,97,0]);
    }
    // Internal cross shaft, ribbed retaining rings, spherical shoulder rotors.
    const a: V = [s*39,-180,-32], b: V = [s*183,-182,-32];
    turn(rubber,a,b,[[0,34],[.31,34],[.34,38],[.46,38],[.48,35],[.7,34],[.7,.01]],32);
    for (let j = 0; j < 5; j++) {
      const u = .305 + .041*j;
      turn(graphite,a,b,[[u,33,.4],[u+.012,39],[u+.029,39],[u+.034,35,.4]],32);
    }
    turn(graphite,a,b,[[.44,30],[.48,38],[.55,46],[.63,50],[.71,51],[.8,48],[.88,42],[.96,29],[.99,20],[1,.01]],44);
    turn(chrome,a,b,[[.46,36],[.49,43],[.54,47],[.61,50.8],[.64,51.2],[.645,49]],44);
    turn(chrome,a,b,[[.77,48],[.775,50],[.79,50],[.86,46],[.92,40],[.965,32],[.976,27],[.967,23]],44);
    turn(rubber,a,b,[[.955,27],[.995,25],[1,21],[1,.01]],36);
    turn(graphite,a,b,[[.99,19],[1.01,19],[1.015,17],[1.015,9],[1.005,8]],36);
    turn(chrome,a,b,[[1,7],[1.012,7],[1.012,5],[1.005,4]],24);
    // Axle, engraved annular trim and a hexagonal fitting on each exposed side.
    for (const side of [-1,1]) {
      const c: V = [s*141,-184,-32], d: V = [s*141,-184,-32+side*57];
      turn(graphite,c,d,[[.7,27],[.81,27],[.9,24],[.92,.01]],36);
      turn(chrome,c,d,[[.855,22],[.91,22],[.925,21],[.925,18],[.915,17]],36);
      turn(rubber,c,d,[[.9,17],[.93,16],[.93,.01]],36);
      turn(chrome,c,d,[[.91,11],[.955,11],[.98,10],[.98,6],[.96,5]],24);
      turn(graphite,c,d,[[.91,6],[.98,5.5],[.98,.01]],6);
    }
    // Rounded shoulder ends keep the bust closed, including from underneath.
    const c: V = [s*137,-197,-34], d: V = [s*151,-262,-31];
    turn(rubber,c,d,[[0,36],[.4,42],[.88,41],[.96,38],[1,30],[1,.01]],36);
    turn(graphite,c,d,[[.38,40],[.42,43],[.48,43],[.52,40]],36);
    turn(chrome,c,d,[[.6,39],[.62,42.6],[.66,42.6],[.68,39]],36);
    turn(ceramic,c,d,[[.71,40],[.74,43],[.93,41],[.99,37],[1.015,32],[1.015,27],[.997,26]],36);
  }
  return { data: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

const vertex = /* glsl */ `#version 300 es
layout(location=0) in vec3 aP;
layout(location=1) in vec3 aN;
layout(location=2) in vec3 aProps;
layout(location=3) in vec3 aAxis;
uniform mat4 uVP, uHead, uBody;
out vec3 vP, vN, vLocal;
out float vAO;
flat out float material;
void main() {
  // Blend the endpoints, not the rest positions. A piston stays straight
  // when its upper anchor moves with the head and the lower one stays put.
  float t=aProps.y;
  vec4 lo=uBody*vec4((aP-aAxis*t)*.001,1.);
  vec4 hi=uHead*vec4((aP+aAxis*(1.-t))*.001,1.);
  vP=mix(lo.xyz,hi.xyz,t);
  vN=mix(mat3(uBody)*aN,mat3(uHead)*aN,t);
  vLocal=aP;
  vAO=aProps.z;
  material=aProps.x;
  gl_Position=uVP*vec4(vP,1.);
}`;

const fragment = /* glsl */ `#version 300 es
precision highp float;
${NOISE}
uniform vec3 uCam;
in vec3 vP, vN, vLocal;
in float vAO;
flat in float material;
out vec4 o;
void main() {
  vec3 v=normalize(uCam-vP), n=normalize(vN);
  if(dot(v,n)<0.) n=-n;
  bool plate=material==0., bright=material==1., rubber=material==3.;
  float nv=clamp(dot(n,v),0.,1.), edge=pow(1.-nv,4.);
  vec3 base=plate ? vec3(.48,.55,.62) : bright ? vec3(.115,.129,.145) :
    rubber ? vec3(.006,.008,.011) : vec3(.019,.024,.033);
  float ao=vAO;
  // Self shadow under the chin and between the shell and shoulder joints.
  ao*=1.-.69*exp(-dot(vLocal.xz,vLocal.xz)/4100.)*smoothstep(-179.,-88.,vLocal.y);
  vec2 joint=(vec2(abs(vLocal.x),vLocal.y)-vec2(111.,-196.))*vec2(.034,.022);
  ao*=1.-.58*exp(-dot(joint,joint));
  if (plate) {
    // Recess the centre panel just inside its rolled outer edge. The seam
    // stays on the shell when the shoulders or view turn, even in profile.
    float x=abs(vLocal.x), y=vLocal.y+207.;
    float edgeDist=96.-.0093*y*y-x;
    float width=.42+.45*fwidth(edgeDist);
    float panel=1.-smoothstep(100.,113.,x);
    float seam=1.-smoothstep(.14,width,abs(edgeDist));
    float lip=1.-smoothstep(0.,2.*width,abs(edgeDist-1.25));
    vec2 socket=(vec2(x,vLocal.y)-vec2(vLocal.z>0. ? 15. : 30.,-127.))/vec2(12.,9.);
    ao*=1.-.73*exp(-dot(socket,socket));
    base*=.98+.14*(vn(vLocal*.068)-.5)+panel*(.13*lip-.46*seam-.1*(1.-smoothstep(-5.,2.,edgeDist)));
  }
  if (material==4.) {
    vec2 uv=vLocal.yz-vec2(9.,-7.);
    float radial=abs(dot(normalize(uv),normalize(L0.yz+v.yz+vec2(.001))));
    float grain=sin(12.*length(uv))*(1.-smoothstep(.05,.48,fwidth(length(uv))));
    base=vec3(.28,.31,.33)*(.64+1.65*pow(radial,7.)+.055*grain);
  }
  vec3 irradiance=hemi(n) + .31*(C0*keyTint()*max(dot(n,L0),0.)+
     C1*uStudio.x*max(dot(n,L1),0.)+C2*max(dot(n,L2),0.));
  // Long softboxes and two narrow strip lights read across the curved metal
  // as the view changes. Keep the ceramic much softer than the cut titanium.
  vec3 r=reflect(-v,n);
  float blur=plate ? .38 : bright ? .094 : .13;
  float key=smoothstep(.72-blur,.72+blur,dot(r,L0))*(1.-smoothstep(.24,.24+blur,abs(r.x-L0.x)));
  float strip=1.-smoothstep(.06,.06+blur,abs(abs(r.x)-.84));
  float sky=smoothstep(.28-blur,.28+blur,r.y);
  float line=1.-smoothstep(.025,.025+blur,abs(r.y+.26));
  vec3 reflection=vec3(.79,.87,1.)*(.18*sky+.81*strip+.28*line)
     +1.65*key*keyTint()+.65*smoothstep(.9,.99,dot(r,L2))*C2;
  reflection*=uStudio.z*((plate ? .145 : bright ? .64 : rubber ? .02 : .105)+.28*edge);
  vec3 color=(base*irradiance+reflection)*ao;
  vec3 lit=fxA(pow(aces(color),vec3(1./2.2)));
  o=vec4(inspectLayer(vLocal.x*.001,lit,n,base,ao,reflection),1.);
}`;

export function createAlloyBody(gl: WebGL2RenderingContext, program: (vs: string, fs: string) => Program) {
  const { p, u } = program(vertex,fragment);
  const vao = gl.createVertexArray(), mesh = machine();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,mesh.data,gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);
  const count = mesh.indices.length;
  for (let i=0; i<4; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,3,gl.FLOAT,false,48,i*12);
  }
  gl.bindVertexArray(null);

  return {
    draw(f: PersonFrame, head: Float32Array, body: Float32Array) {
      gl.useProgram(p);
      gl.uniformMatrix4fv(u("uVP"),false,f.vp);
      gl.uniformMatrix4fv(u("uHead"),false,head);
      gl.uniformMatrix4fv(u("uBody"),false,body);
      gl.uniform3fv(u("uCam"),f.cam);
      gl.uniform3fv(u("L0"),f.lights[0]);
      gl.uniform3fv(u("L1"),f.lights[1]);
      gl.uniform3fv(u("L2"),f.lights[2]);
      gl.uniform3f(u("uUp"),0,1,0);
      gl.uniform4fv(u("uTint"),f.tint);
      gl.uniform1f(u("uDim"),f.dim);
      const studio = f.light?.enabled ? f.light : undefined;
      gl.uniform4f(u("uStudio"), studio?.fill ?? 1, studio?.warmth ?? 0, studio?.highlights ?? 1, 1);
      const layer = f.material;
      const sweep = layer && layer.layer !== layer.previous ? Math.min(1, Math.max(0,(f.time-layer.start)/1.4)) : 1;
      gl.uniform3f(u("uLayers"), layer?.previous ?? 0, layer?.layer ?? 0, sweep < 1 ? sweep*.32-.16 : 1);
      gl.bindVertexArray(vao);
      gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0);
      gl.bindVertexArray(null);
    }
  };
}
