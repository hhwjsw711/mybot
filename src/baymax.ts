import type { AssistState } from "./engine";
import type { FaceWeights } from "./person-gl";
import { PARTS_GLSL } from "./parts";
import vertex from "./baymax.vert.glsl?raw";
import fragment from "./baymax.frag.glsl?raw";

type V = [number, number, number];
type Ring = [y: number, rx: number, rz: number, x?: number, z?: number];
interface Program {
  use(): void;
  f(name: string, value: number): void;
  m4(name: string, value: Float32Array): void;
  v3(name: string, value: ArrayLike<number>): void;
  v4(name: string, x: number, y: number, z: number, w: number): void;
}
interface Frame {
  vp: Float32Array; body: Float32Array; eye: number[]; time: number;
  pose: { yaw: number; pitch: number; roll: number; lift: number; lean: number; breath: number;
    blinkL: number; blinkR: number; smile: number; squint: number; eyeScale: number };
  face: FaceWeights;
  wave: number; swing: number; hug: number; bump: number; open: number; speech: number;
  state: AssistState | null; mask: boolean; parts?: number;
}

const sub = (a: V, b: V): V => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
function normal(a: V, b: V): V {
  const x = a[1]*b[2] - a[2]*b[1], y = a[2]*b[0] - a[0]*b[2], z = a[0]*b[1] - a[1]*b[0];
  const len = Math.hypot(x,y,z) || 1;
  return [x/len, y/len, z/len];
}

// Round the silhouette between measured sections without flattening the ends.
function sections(profile: Ring[], steps = 5): Ring[] {
  const rows: Ring[] = [];
  for (let i = 0; i < profile.length - 1; i++) {
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      function at(k: number) {
        const a = profile[Math.max(0,i-1)][k] ?? 0, b = profile[i][k] ?? 0;
        const c = profile[i+1][k] ?? 0, d = profile[Math.min(i+2,profile.length-1)][k] ?? 0;
        return b + .5*t*(c-a + t*(2*a-5*b+4*c-d + t*(3*(b-c)+d-a)));
      }
      rows.push([at(0), at(1), at(2), at(3), at(4)]);
    }
  }
  rows.push(profile[profile.length-1]);
  return rows;
}

function figure() {
  const data: number[] = [], indices: number[] = [];
  // Each vertex carries its rest position so the facial ink stays on the shell.
  function loft(part: number, rows: Ring[], sides: number, point = surface) {
    const start = data.length / 7;
    const grid = rows.map(row => Array.from({length:sides}, (_, j) => point(row, j * 2 * Math.PI / sides)));
    for (let i = 0; i < rows.length; i++) {
      const row = grid[i];
      for (let j = 0; j < sides; j++) {
        const next = (j+1) % sides, prev = (j+sides-1) % sides;
        const along = sub(grid[Math.min(rows.length-1,i+1)][j], grid[Math.max(i-1,0)][j]);
        const n = normal(along, sub(row[next],row[prev]));
        data.push(...row[j], ...n, part);
        if (!i) continue;
        const a = start + (i-1)*sides+j, b = a-j+next;
        indices.push(a, a+sides, b, b, a+sides, b+sides);
      }
    }
  }
  function surface([y,rx,rz,x=0,z=0]: Ring, t: number): V {
    return [x+rx*Math.sin(t), y, z+rz*Math.cos(t)];
  }
  const body = sections([
    [-.265,.001,.001], [-.284,.36,.31], [-.39,.69,.58], [-.62,.946,.793],
    [-.98,1.124,.948], [-1.47,1.246,1.06], [-2.05,1.374,1.209,0,.04],
    [-2.75,1.588,1.413,0,.103], [-3.4,1.717,1.54,0,.156], [-3.95,1.69,1.53,0,.152],
    [-4.45,1.476,1.373,0,.116], [-4.88,1.062,1.022,0,.07], [-5.15,.49,.54,0,.025],
    [-5.222,.21,.306,0,.008], [-5.241,.001,.001],
  ], 7);
  loft(0, body, 112);
  loft(1, sections([
    [.463,.001,.001], [.451,.198,.158], [.401,.39,.306], [.314,.534,.402],
    [.174,.643,.468], [.01,.677,.49], [-.154,.65,.466], [-.30,.557,.394],
    [-.397,.392,.285], [-.443,.185,.149], [-.452,.001,.001],
  ], 7), 112);

  // Set the rounded port against the actual chest, including the slope near the shoulder.
  function chest(x: number, y: number) {
    const i = body.findIndex(r => r[0] <= y);
    const z = (r: Ring) => (r[4] ?? 0) + r[2] * Math.sqrt(1 - (x/r[1])**2);
    const a = body[i-1], b = body[i];
    return z(a) + (z(b)-z(a)) * (y-a[0]) / (b[0]-a[0]);
  }
  const edge: Ring[] = [[-.015,.193,.193],[.008,.191,.191],[.022,.185,.185],[.029,.173,.173],
    [.031,.16,.16],[.033,.135,.135],[.036,.08,.08],[.038,.001,.001]];
  loft(2, edge, 72, ([h,r], t) => {
    const x = .55 + .89*r*Math.sin(t), y = -1.112 + .943*r*Math.cos(t);
    return [x,y,chest(x,y)+h];
  });

  // One continuous sleeve from shoulder to palm. The elbow bends along an arc.
  for (const side of [-1,1]) {
    const limb = (rows: Ring[], sides: number, part: 3 | 3.5 | 4 | 5) =>
      loft(part, sections(rows), sides, ([y,w,d,x=0,z], t) => surface([y,w,d,x*side,z], t));
    limb([
      [-.597,.001,.001,.762],[-.719,.253,.241,.908],[-1,.387,.366,1.166],
      [-1.43,.475,.483,1.456],[-1.99,.506,.545,1.711],[-2.54,.519,.565,1.931],
      [-3.07,.54,.584,2.116],[-3.53,.536,.551,2.232],[-3.92,.482,.481,2.281],
      [-4.186,.42,.352,2.317],[-4.334,.352,.255,2.337],[-4.405,.246,.145,2.34],
      [-4.43,.001,.001,2.34],
    ], 56, 3);
    for (let j = -1; j <= 1; j++) {
      const x = 2.341 + j*.211, end = -4.787 + (j === 1 ? .083 : j === -1 ? .026 : 0);
      limb([
        [-4.219,.014,.018,x],[-4.28,.11,.142,x],[-4.379,.124,.155,x+j*.006,-.03],
        [end+.255,.122,.143,x+j*.007,-.049],[end+.2,.119,.129,x+j*.008,-.057],
        [end+.157,.122,.136,x+j*.01,-.069],[end+.102,.118,.124,x+j*.012,-.085],
        [end+.04,.091,.098,x+j*.012,-.105],[end+.009,.05,.053,x+j*.012,-.119],
        [end,.001,.001,x+j*.012,-.121],
      ], 32, 4);
    }
    limb([
      [-4.027,.02,.025,2.108,-.139],[-4.109,.127,.139,2.051,-.179],
      [-4.208,.16,.158,1.996,-.224],[-4.309,.169,.151,1.937,-.288],
      [-4.383,.157,.143,1.899,-.338],[-4.457,.128,.116,1.874,-.365],
      [-4.507,.076,.075,1.86,-.38],[-4.526,.001,.001,1.858,-.381],
    ], 36, 3.5);
    limb([
      [-4.226,.001,.001,.656],[-4.389,.527,.541,.665],[-4.875,.702,.725,.691],
      [-5.414,.722,.767,.687],[-6.008,.663,.724,.657,.008],[-6.432,.57,.688,.613,.063],
      [-6.587,.47,.593,.603,.098],[-6.672,.294,.405,.606,.106],[-6.686,.001,.001,.606,.107],
    ], 56, 5);
  }
  // A translucent contact shadow keeps the feet grounded in the full view.
  loft(6, [[-6.688,.001,.001],[-6.688,2.36,1.2]],64);
  return { vertices: new Float32Array(data), indices: new Uint16Array(indices) };
}

export function createBaymax(gl: WebGL2RenderingContext, compile: (vs: string, fs: string) => Program) {
  const shader = compile(vertex, fragment.replace("#include <parts>", PARTS_GLSL));
  const vao = gl.createVertexArray(), mesh = figure();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,mesh.vertices,gl.STATIC_DRAW);
  for (let i = 0; i < 3; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,i === 2 ? 1 : 3,gl.FLOAT,false,28,i*12);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  const count = mesh.indices.length;
  return (frame: Frame) => {
    const { vp,body,eye,pose:p,face:f,wave,swing,hug,speech,state,time } = frame;
    const smile = Math.max(p.smile, ((f.mouthSmileLeft ?? 0)+(f.mouthSmileRight ?? 0))*.5);
    const wide = Math.max(f.eyeWideLeft,f.eyeWideRight);
    const light = state === "listening" ? .46 + .19*Math.sin(time*3.4) :
      state === "thinking" || state === "loading" || state === "searching" ? .29 + .23*Math.sin(time*4) :
      state === "done" || state === "error" ? .8 : 0;
    shader.use();
    shader.f("uParts", frame.parts ?? 0);
    shader.m4("uVP",vp);
    shader.m4("uBody",body);
    shader.v3("uEye",eye);
    shader.v4("uPose",p.yaw,p.pitch,p.roll,p.lean);
    shader.v4("uLife",p.lift,p.breath,speech,frame.mask ? 1 : 0);
    shader.v4("uAction",wave,swing,hug,smile);
    shader.v3("uBump",[frame.bump,frame.open,Math.sin(time*13)]);
    shader.v4("uLids",p.blinkL,p.blinkR,Math.max(p.squint,f.eyeSquintLeft,f.eyeSquintRight),f.eyeSlant);
    shader.v4("uEyes",f.eyeWideLeft,f.eyeWideRight,p.eyeScale,f.mouthFrownLeft);
    shader.v4("uLamp",Math.max(light,speech),state === "error" ? 1 : 0,wide,f.jawOpen);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(vao);
    gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0);
  };
}
