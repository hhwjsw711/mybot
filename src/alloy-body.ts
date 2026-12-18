// A single indexed mesh. Dimensions are millimetres in the realistic head's bind pose.
import type { PersonFrame } from "./person-gl";
import { NOISE } from "./person-real-shaders";

type V = [number, number, number];
type Section = [position: number, radius: number, occlusion?: number];
type Program = { p: WebGLProgram; u(name: string): WebGLUniformLocation | null };
const ceramic = 0, chrome = 1, graphite = 2, brushed = 3;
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

  // A single soft, continuous shoulder line. Start at the inner collar and
  // roll the lower edge under the bust so the shell also closes from below.
  const shell: [y: number, rx: number, rz: number, z: number, ao: number][] = [
    [-136,37,34,-27,.2], [-119,37,34,-27,.54], [-117,38,35,-27,.8],
    [-117,41,38,-27,.89], [-119,43,40,-27,.93], [-124,46,42,-27,.96],
    [-130,54,47,-27,.98], [-136,67,51,-26,1], [-143,86,55,-25,1],
    [-151,109,60,-24,1], [-159,128,65,-23,1], [-168,145,70,-22,1],
    [-179,160,75,-21,1], [-192,172,79,-20,1], [-207,181,82,-19,1],
    [-222,186,84,-18,1], [-238,187,85,-18,.99], [-250,185,84,-18,.97],
    [-260,180,82,-18,.95], [-268,172,78,-18,.9], [-273,161,73,-18,.79],
    [-275,148,66,-18,.63], [-275,131,59,-18,.46], [-274,124,55,-18,.34],
    [-272,119,53,-18,.27], [-272,100,46,-18,.23], [-272,.01,.01,-18,.2],
  ];
  loft(ceramic, 96, shell.length, (i,t) => {
    const [y,rx,rz,z] = shell[i], x = Math.sin(t), f = Math.cos(t);
    const spread = Math.max(0, (rx-46)/141);
    return [x*rx, y, z + f*rz*(1+.24*spread*x*x)];
  }, 0, zero, i => shell[i][4]);
  // Neck turntable, flexible core and the coupler seated in the skull.
  turn(graphite,[0,-141,-27],[0,-112,-27],[[0,.01],[0,35],[.77,35],[.88,34],[.88,29],[1,27],[1,.01,.25]],48);
  turn(chrome,[0,-119,-27],[0,-115,-27],[[0,33],[.25,35],[.76,35],[1,33]],48);
  turn(graphite,[0,-115,-27],[0,-60,-24],
    [[0,18],[.08,20],[.11,20],[.15,18],[.46,17],[.8,20],[1,21]],36,"link");
  turn(graphite,[0,-76,-21],[0,-32,-21],
    [[0,.01],[0,21],[.1,29],[.28,38],[.48,42],[.58,42],[.79,41],[1,33],[1,.01]],56,1);

  for (const s of [-1,1]) {
    // A shallow brushed receiver recessed into each temple.
    const ear: V = [s*49,9,-7], face: V = [s*66,9,-7];
    turn(graphite,ear,face,[[0,16],[.69,17],[.8,17],[.84,16],[.84,.01]],40,1);
    turn(ceramic,ear,face,[[.73,16.5],[.83,16.5],[.9,16],[.95,15],[.95,14],[.86,13.6]],40,1);
    turn(brushed,ear,face,[[.83,13.6],[.9,13.2],[.95,12],[.98,8],[1,.01]],40,1);

    // The bright rods run between rotating temple sockets and fixed clavicle
    // anchors. Each shaft continues inside a darker telescoping sleeve.
    for (const front of [-1,1]) {
      const a: V = [s*(front > 0 ? 13 : 30), -134, front > 0 ? 14 : -54];
      const b: V = [s*(front > 0 ? 35 : 28), -53, front > 0 ? -8 : -49];
      turn(chrome,a,b,[[0,4],[.16,3.2],[.9,2.7],[1,4]],20,"link");
      turn(graphite,a,b,[[.31,3],[.33,4.3],[.66,4.4],[.69,3]],20,"link");
    }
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
  bool plate=material==0., bright=material==1.;
  float nv=clamp(dot(n,v),0.,1.), edge=pow(1.-nv,4.);
  vec3 base=plate ? vec3(.51,.57,.64) : bright ? vec3(.115,.129,.145) :
    vec3(.011,.016,.022);
  float ao=vAO;
  // The recess and struts shade the collar, leaving the shoulders clean.
  ao*=1.-.72*exp(-dot(vLocal.xz,vLocal.xz)/3600.)*smoothstep(-184.,-95.,vLocal.y);
  if (plate) {
    float x=abs(vLocal.x), y=vLocal.y+243.;
    float split=x-134.+.0042*y*y;
    float width=.63+.54*fwidth(split);
    float seam=1.-smoothstep(.25,width,abs(split));
    float bevel=1.-smoothstep(0.,2.*width,abs(split+1.55));
    vec2 anchor=vLocal.z>0. ? vec2(15.,-126.) : vec2(30.,-120.);
    vec2 socket=(vec2(x,vLocal.y)-anchor)/vec2(5.,4.);
    ao*=1.-.38*exp(-dot(socket,socket));
    base*=1.+.12*(vn(vLocal*.068)-.5)+.15*bevel-.72*seam;
  }
  if (material==3.) {
    vec2 uv=vLocal.yz-vec2(9.,-7.);
    float radial=abs(dot(uv/max(.1,length(uv)),normalize(L0.yz+v.yz+vec2(.001))));
    base=vec3(.35,.39,.44)*(.87+.58*pow(radial,5.));
  }
  vec3 irradiance=(plate ? .73 : 1.)*hemi(n) + .31*(C0*keyTint()*max(dot(n,L0),0.)+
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
  if (plate) reflection+=1.5*keyTint()*pow(max(0.,dot(r,L0)),12.);
  reflection*=uStudio.z*((plate ? .19 : bright ? .64 : .09)+.28*edge);
  vec3 color=(base*irradiance+reflection)*ao;
  vec3 lit=fxA(pow(aces(color),vec3(1./2.2)));
  lit=inspectLayer(vLocal.x*.001,lit,n,base,ao,reflection);
  o=vec4(partTint(lit,plate ? partBody : partTrim),1.);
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
      gl.uniform1f(u("uParts"),layer?.parts ?? 0);
      const sweep = layer && layer.layer !== layer.previous ? Math.min(1, Math.max(0,(f.time-layer.start)/1.4)) : 1;
      gl.uniform3f(u("uLayers"), layer?.previous ?? 0, layer?.layer ?? 0, sweep < 1 ? sweep*.32-.16 : 1);
      gl.bindVertexArray(vao);
      gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0);
      gl.bindVertexArray(null);
    }
  };
}
