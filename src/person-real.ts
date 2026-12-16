// 1.25.5 Realistic Person (Wayne pt64u "ship this version"): an optional Person look that renders the CC0 MakeHuman/MPFB2 head
// from the /workspace/broski-person-real pass-2 preview. Loaded lazily (dynamic import + assets in /person-real/) only when the
// Realistic look is picked. Raw WebGL2. Shape sliders map to the coarse morphs (debounced, then Catmull-Clark once on the CPU);
// face state (jaw, blink, smile, brow) runs as GPU morph attributes every frame; hair and lash cards are rebuilt from the morphed mesh.
import { SKIN_VS, SKIN_FS, HAIR_VS, HAIR_FS, EYE_VS, EYE_FS } from "./person-real-shaders";
import type { PersonParams } from "./person-params";
import { SKIN, EYES, HAIR, SHIRT, LIPS, HIGHLIGHT } from "./person-params";
import type { PersonFrame } from "./person-gl";

type M4 = Float32Array;
const FIT = 5.2, FIT_Y = -0.176;   // meters (MPFB, eyes at y 0.028) to Person head space (eyes at y -0.03)
const hexLin = (h: string): number[] => [1, 3, 5].map((i) => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
function mul(a: ArrayLike<number>, b: ArrayLike<number>): M4 { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; }
const Tm = (x: number, y: number, z: number): M4 => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
const Sm = (s: number): M4 => new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]);
function inv4(m: ArrayLike<number>): M4 {
  const a = Array.from(m), o = new Float32Array(16);
  const b00 = a[0]*a[5]-a[1]*a[4], b01 = a[0]*a[6]-a[2]*a[4], b02 = a[0]*a[7]-a[3]*a[4], b03 = a[1]*a[6]-a[2]*a[5], b04 = a[1]*a[7]-a[3]*a[5], b05 = a[2]*a[7]-a[3]*a[6];
  const b06 = a[8]*a[13]-a[9]*a[12], b07 = a[8]*a[14]-a[10]*a[12], b08 = a[8]*a[15]-a[11]*a[12], b09 = a[9]*a[14]-a[10]*a[13], b10 = a[9]*a[15]-a[11]*a[13], b11 = a[10]*a[15]-a[11]*a[14];
  const d = 1 / (b00*b11 - b01*b10 + b02*b09 + b03*b08 - b04*b07 + b05*b06 || 1e-9);
  o[0]=(a[5]*b11-a[6]*b10+a[7]*b09)*d; o[1]=(a[2]*b10-a[1]*b11-a[3]*b09)*d; o[2]=(a[13]*b05-a[14]*b04+a[15]*b03)*d; o[3]=(a[10]*b04-a[9]*b05-a[11]*b03)*d;
  o[4]=(a[6]*b08-a[4]*b11-a[7]*b07)*d; o[5]=(a[0]*b11-a[2]*b08+a[3]*b07)*d; o[6]=(a[14]*b02-a[12]*b05-a[15]*b01)*d; o[7]=(a[8]*b05-a[10]*b02+a[11]*b01)*d;
  o[8]=(a[4]*b10-a[5]*b08+a[7]*b06)*d; o[9]=(a[1]*b08-a[0]*b10-a[3]*b06)*d; o[10]=(a[12]*b04-a[13]*b02+a[15]*b00)*d; o[11]=(a[9]*b02-a[8]*b04-a[11]*b00)*d;
  o[12]=(a[5]*b07-a[4]*b09-a[6]*b06)*d; o[13]=(a[0]*b09-a[1]*b07+a[2]*b06)*d; o[14]=(a[13]*b01-a[12]*b03-a[14]*b00)*d; o[15]=(a[8]*b03-a[9]*b01+a[10]*b00)*d;
  return o;
}
const xf = (m: M4, v: number[], w: number): number[] => [0, 1, 2].map((r) => m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r] * w);
const sgn = (v: number): number => (v - 50) / 50;

export interface RealState { ready: boolean; error: string | null; builds: number; lastBuildMs: number; loadMs: number; hairTris: number }

export class RealisticRenderer {
  state: RealState = { ready: false, error: null, builds: 0, lastBuildMs: 0, loadMs: 0, hairTris: 0 };
  stats = { builds: 0, lastBuildMs: 0, tris: 0, coarse: false };
  private gl: WebGL2RenderingContext;
  private p: PersonParams | null = null; private pendingT = 0; private applied = "";
  private impl: Awaited<ReturnType<typeof makeImpl>> | null = null;
  constructor(gl: WebGL2RenderingContext, base = "/person-real/") {
    this.gl = gl; const t0 = performance.now();
    makeImpl(gl, base).then((im) => { this.impl = im; this.state.ready = true; this.state.loadMs = performance.now() - t0; if (this.p) this.build(); })
      .catch((e) => { this.state.error = String(e); console.warn("Realistic Person failed to load", e); });
    (window as unknown as { __personReal?: RealState }).__personReal = this.state;
  }
  get ready(): boolean { return this.state.ready; }
  /** Called on every slider move; the CPU rebuild (morphs + subdivision + cards) is debounced to 140 ms. */
  setParams(p: PersonParams): void {
    this.p = { ...p }; if (!this.impl) return;
    clearTimeout(this.pendingT);
    if (!this.applied) this.build(); else this.pendingT = window.setTimeout(() => this.build(), 140);
  }
  private build(): void {
    if (!this.impl || !this.p) return; const sig = JSON.stringify(this.p); if (sig === this.applied) return;
    const t0 = performance.now(); this.impl.rebuild(this.p); this.applied = sig;
    this.state.builds++; this.state.lastBuildMs = performance.now() - t0; this.state.hairTris = this.impl.hairTris();
    this.stats = { builds: this.state.builds, lastBuildMs: this.state.lastBuildMs, tris: this.impl.tris(), coarse: false };
  }
  headMatrix(model: M4): M4 { const hs = this.p ? 1 + 0.1 * sgn(this.p.head) : 1; return mul(model, mul(Tm(0, -0.45, 0), mul(Sm(hs), Tm(0, 0.45, 0)))); }
  anchors(): { eyes: number[]; mouth: number[]; face: number[]; hs: number } {
    const hs = this.p ? 1 + 0.1 * sgn(this.p.head) : 1;
    return { eyes: [0, 0.028 * FIT + FIT_Y, 0.075 * FIT], mouth: [0, -0.036 * FIT + FIT_Y, 0.088 * FIT], face: [0, -0.1, 0.4], hs };
  }
  /** 1.25.9: matrix that carries the stylized glasses and hat meshes onto this head. The stylized eye (x, y, z of the eyeball centre, radius)
   *  maps onto the realistic eye; scale comes from the eye spacing. Returns null until loaded. */
  accMatrix(model: M4, st: { ex: number; ey: number; ez: number; R: number }): M4 | null {
    if (!this.impl) return null; const e = this.impl.eyeL();
    const rx = e[0] * FIT, ry = e[1] * FIT + FIT_Y, rz = e[2] * FIT, rr = e[3] * FIT;
    const k = rx / st.ex;
    return mul(this.headMatrix(model), mul(Tm(0, ry, rz + rr * 0.9), mul(Sm(k), Tm(0, -st.ey, -(st.ez + st.R * 0.9)))));
  }
  draw(F: PersonFrame): void {
    if (!this.impl || !this.p) return;
    const fit = mul(Tm(0, FIT_Y, 0), Sm(FIT));
    this.impl.draw(F, mul(this.headMatrix(F.model), fit), mul(F.bodyM, fit), this.p);
  }
}

async function makeImpl(gl: WebGL2RenderingContext, baseUrl: string) {
  function sh(t: number, s: string): WebGLShader { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error("realistic shader: " + gl.getShaderInfoLog(o)); return o; }
  function prog(vs: string, fs: string) { const p = gl.createProgram()!; gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link"); const u: Record<string, WebGLUniformLocation | null> = {}; return { p, u: (n: string) => (n in u ? u[n] : (u[n] = gl.getUniformLocation(p, n))) }; }
  const pSkin = prog(SKIN_VS, SKIN_FS), pHair = prog(HAIR_VS, HAIR_FS), pEye = prog(EYE_VS, EYE_FS);
  const loadImg = (url: string): Promise<HTMLImageElement> => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error("image " + url)); im.src = url; });
  const [buf, imD, imH] = await Promise.all([fetch(baseUrl + "head.bin").then((r) => { if (!r.ok) throw new Error("head.bin " + r.status); return r.arrayBuffer(); }), loadImg(baseUrl + "skin_detail.webp"), loadImg(baseUrl + "hair_strands.webp")]);
  const mkTex = (im: HTMLImageElement, clampT: boolean): WebGLTexture => { const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, clampT ? gl.CLAMP_TO_EDGE : gl.REPEAT); gl.bindTexture(gl.TEXTURE_2D, null); return t; };
  const texD = mkTex(imD, false), texH = mkTex(imH, true);
  const mlen = new DataView(buf).getUint32(0, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, mlen)));
  const base0 = 4 + mlen;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const view = (d: any, T: any) => new T(buf, base0 + d.offset, d.bytes / T.BYTES_PER_ELEMENT);
  const n = meta.count as number;
  const qp = view(meta.pos, Uint16Array) as Uint16Array;
  const base = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) base[i * 3 + k] = meta.lo[k] + qp[i * 3 + k] / 65535 * meta.scale[k];
  const zones8 = view(meta.zones, Uint8Array) as Uint8Array;
  const Q = view(meta.quads, Uint16Array) as Uint16Array; const m = Q.length / 4;
  const BLINK_K = 1.3;   // 1.25.10: the MPFB closure unit stops short of shut after subdivision; 1.3 meets the lower lid
  type Morph = { name: string; sign: string; max: number; n: number; idx: Uint16Array; d: Int16Array };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const morphs: Morph[] = meta.morphs.map((mm: any) => ({ ...mm, idx: view(mm.idx, Uint16Array), d: view(mm.d, Int16Array) }));
  const EXPR = ["jawOpen", "blinkL", "blinkR", "smile", "browUp", "squint", "surpL", "surpR", "browDown", "frown", "pucker"];   // 1.25.9 wink; 1.25.10 feelings (attributes 5..15)
  // Catmull-Clark topology
  const edgeMap = new Map<number, number>(); const E0: number[] = [], E1: number[] = [], EF0: number[] = [], EF1: number[] = [];
  const qe = new Int32Array(m * 4);
  for (let f = 0; f < m; f++) for (let a = 0; a < 4; a++) { const u = Q[f * 4 + a], v = Q[f * 4 + (a + 1) % 4]; const key = Math.min(u, v) * 65536 + Math.max(u, v); let e = edgeMap.get(key); if (e === undefined) { e = E0.length; edgeMap.set(key, e); E0.push(u); E1.push(v); EF0.push(f); EF1.push(-1); } else EF1[e] = f; qe[f * 4 + a] = e; }
  const nE = E0.length; const NF = n + nE + m;
  const vFaces: number[][] = Array.from({ length: n }, () => []), vEdges: number[][] = Array.from({ length: n }, () => []);
  for (let f = 0; f < m; f++) for (let a = 0; a < 4; a++) vFaces[Q[f * 4 + a]].push(f);
  for (let e = 0; e < nE; e++) { vEdges[E0[e]].push(e); vEdges[E1[e]].push(e); }
  const vBnd = vEdges.map((es) => es.filter((e) => EF1[e] < 0));
  function subdivide(src: Float32Array, c: number, out: Float32Array): void {
    const fp = n + nE;
    for (let f = 0; f < m; f++) for (let k = 0; k < c; k++) out[(fp + f) * c + k] = (src[Q[f * 4] * c + k] + src[Q[f * 4 + 1] * c + k] + src[Q[f * 4 + 2] * c + k] + src[Q[f * 4 + 3] * c + k]) * 0.25;
    for (let e = 0; e < nE; e++) for (let k = 0; k < c; k++) { const mid = src[E0[e] * c + k] + src[E1[e] * c + k]; out[(n + e) * c + k] = EF1[e] < 0 ? mid * 0.5 : (mid + out[(fp + EF0[e]) * c + k] + out[(fp + EF1[e]) * c + k]) * 0.25; }
    for (let v = 0; v < n; v++) { const fs = vFaces[v], es = vEdges[v], bes = vBnd[v];
      if (!fs.length) { for (let k = 0; k < c; k++) out[v * c + k] = src[v * c + k]; continue; }
      for (let k = 0; k < c; k++) {
        if (bes.length >= 2) { let s2 = 6 * src[v * c + k]; for (const e of bes.slice(0, 2)) s2 += src[(E0[e] === v ? E1[e] : E0[e]) * c + k]; out[v * c + k] = s2 / 8; continue; }
        const kk = es.length; let Fs = 0, Rs = 0; for (const f of fs) Fs += out[(fp + f) * c + k]; for (const e of es) Rs += (src[E0[e] * c + k] + src[E1[e] * c + k]) * 0.5;
        out[v * c + k] = (Fs / fs.length + 2 * Rs / kk + (kk - 3) * src[v * c + k]) / kk;
      } }
  }
  const fineIdx = new Uint16Array(m * 4 * 6); { let o = 0; const fp = n + nE;
    for (let f = 0; f < m; f++) for (let a = 0; a < 4; a++) { const v = Q[f * 4 + a], eN = n + qe[f * 4 + a], eP = n + qe[f * 4 + (a + 3) % 4], fc = fp + f; fineIdx.set([v, eN, fc, v, fc, eP], o); o += 6; } }
  const zf = new Float32Array(n * 12); for (let i = 0; i < n * 12; i++) zf[i] = zones8[i] / 255;
  const zFine = new Float32Array(NF * 12); subdivide(zf, 12, zFine);
  const pos = new Float32Array(n * 3), fpos = new Float32Array(NF * 3), fnrm = new Float32Array(NF * 3);
  // expression deltas, subdivided once (subdivision is linear)
  const exprFine: Float32Array[] = EXPR.map((name) => { const d = new Float32Array(n * 3); for (const mm of morphs) if (mm.name === name && mm.sign === "+") { const a = mm.max / 32767; for (let j = 0; j < mm.n; j++) { const v = mm.idx[j] * 3; d[v] += mm.d[j * 3] * a; d[v + 1] += mm.d[j * 3 + 1] * a; d[v + 2] += mm.d[j * 3 + 2] * a; } } const o = new Float32Array(NF * 3); subdivide(d, 3, o); return o; });
  // 1.25.13: which way +x points for the head's own left (from where the left-blink morph moves), so one-sided weights land on the right side
  let leftX = 0;
  const sideOfLeft = (): number => { const d = exprFine[1]; if (d.length !== fpos.length) return 1; let sx = 0; for (let i = 0; i < d.length; i += 3) { const m = Math.abs(d[i]) + Math.abs(d[i + 1]) + Math.abs(d[i + 2]); sx += fpos[i] * m; } return sx < 0 ? -1 : sx > 0 ? 1 : 0; };
  const blinkFine = exprFine[1].map((v, i) => v + exprFine[2][i]);
  const sqFine = exprFine[5], surpFine = exprFine[6].map((v, i) => v + exprFine[7][i]);   // lash cards follow squint and wide eyes too
  const vao = gl.createVertexArray()!; gl.bindVertexArray(vao);
  const vbP = gl.createBuffer(), vbN = gl.createBuffer(), vbZ = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbZ); gl.bufferData(gl.ARRAY_BUFFER, zFine, gl.STATIC_DRAW);
  for (let a = 0; a < 3; a++) { gl.enableVertexAttribArray(2 + a); gl.vertexAttribPointer(2 + a, 4, gl.FLOAT, false, 48, a * 16); }
  exprFine.forEach((d, i) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(5 + i); gl.vertexAttribPointer(5 + i, 3, gl.FLOAT, false, 0, 0); });
  gl.bindBuffer(gl.ARRAY_BUFFER, vbP); gl.bufferData(gl.ARRAY_BUFFER, fpos.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbN); gl.bufferData(gl.ARRAY_BUFFER, fnrm.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, fineIdx, gl.STATIC_DRAW);
  const hvao = gl.createVertexArray()!; gl.bindVertexArray(hvao);
  const hvb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, hvb);
  const HS = 76;   // pos3 tan3 uv2 meta2 blink3 squint3 wide3
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, HS, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, HS, 12);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, HS, 24);
  gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, HS, 32);
  gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 3, gl.FLOAT, false, HS, 40);
  gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 3, gl.FLOAT, false, HS, 52);
  gl.enableVertexAttribArray(6); gl.vertexAttribPointer(6, 3, gl.FLOAT, false, HS, 64);
  const hib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, hib);
  let hairCount = 0, lashStart = 0, lashCount = 0;
  const eyeV: number[] = [], eyeIdx: number[] = []; const SU = 40, SV = 28;
  for (let j = 0; j <= SV; j++) for (let i = 0; i <= SU; i++) { const th = j / SV * Math.PI, ph = i / SU * Math.PI * 2; eyeV.push(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)); }
  for (let j = 0; j < SV; j++) for (let i = 0; i < SU; i++) { const a = j * (SU + 1) + i, b = a + SU + 1; eyeIdx.push(a, b, a + 1, b, b + 1, a + 1); }
  const eyeVao = gl.createVertexArray()!; gl.bindVertexArray(eyeVao);
  const evb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, evb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(eyeV), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  const eib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(eyeIdx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  const eyes = { L: [0, 0, 0, 0], R: [0, 0, 0, 0] }; let mouthY = -0.1;
  function sphereOf(ids: number[]): number[] { const c = [0, 0, 0]; for (const i of ids) for (let k = 0; k < 3; k++) c[k] += pos[i * 3 + k] / ids.length; let r = 0; for (const i of ids) r += Math.hypot(pos[i * 3] - c[0], pos[i * 3 + 1] - c[1], pos[i * 3 + 2] - c[2]) / ids.length; return [c[0], c[1], c[2], r]; }
  let hairStyle = "short";
  const bl3 = (i: number): number[] => [blinkFine[i * 3], blinkFine[i * 3 + 1], blinkFine[i * 3 + 2]];
  const sq3 = (i: number): number[] => [sqFine[i * 3], sqFine[i * 3 + 1], sqFine[i * 3 + 2]];
  const sw3 = (i: number): number[] => [surpFine[i * 3], surpFine[i * 3 + 1], surpFine[i * 3 + 2]];
// ---- helpers ----
type V3 = number[];
const add = (a: V3, b: V3) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]], scl = (a: V3, s: number) => [a[0]*s, a[1]*s, a[2]*s];
const sub = (a: V3, b: V3) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]], dot = (a: V3, b: V3) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a: V3, b: V3) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], norm = (a: V3) => { const l = Math.hypot(a[0],a[1],a[2]) || 1; return a.map(v => v / l); };
const tang = (d: V3, nn: V3) => norm(sub(d, scl(nn, dot(d, nn))));
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function rng(seed: number) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const fp3 = (i: number) => [fpos[i*3], fpos[i*3+1], fpos[i*3+2]], fn3 = (i: number) => [fnrm[i*3], fnrm[i*3+1], fnrm[i*3+2]];
function hairline(p: V3, ey: number) { const ax = Math.abs(p[0]); const hf = ey + 0.062 + 0.012 * sstep(0.02, 0.065, ax) - 0.004 * sstep(0, 0.03, ax); let hl = hf + (-0.055 - hf) * sstep(0.045, -0.06, p[2]); hl = hl + (ey - 0.012 - hl) * sstep(0.055, 0.075, ax) * sstep(0.075, 0.04, p[2]) * sstep(-0.01, 0.03, p[2]); return p[1] - hl; }
// 1.25.10 long hair (Wayne pt73u "add a few long women hair options in Realistic"): Bob, Long, Waves, Ponytail, Bun as strand cards that
// drape over the head ellipsoid, clear the face and neck, and fall behind the shoulders (body proxies measured from the mesh).
type CardFn = (pts: V3[], side: V3[], widths: number[], rnd: number, layer: number) => void;
function longHair(card: CardFn, R: () => number, ey: number, clumps: Clumps, under: Under): void {
  const st = hairStyle;
  let shY = -1; for (let i = 0; i < NF; i++) { const x = Math.abs(fpos[i * 3]); if (x > 0.13 && x < 0.16) shY = Math.max(shY, fpos[i * 3 + 1]); }
  if (shY < -0.9) shY = ey - 0.2;
  let zMin = 1, zMax = -1, rx = 0.05; for (let i = 0; i < NF; i++) { const y = fpos[i * 3 + 1]; if (y < shY - 0.02 && y > shY - 0.09) { zMin = Math.min(zMin, fpos[i * 3 + 2]); zMax = Math.max(zMax, fpos[i * 3 + 2]); rx = Math.max(rx, Math.abs(fpos[i * 3])); } }
  const cz = zMin < zMax ? (zMin + zMax) / 2 : -0.01, rz = zMin < zMax ? Math.max(0.03, (zMax - zMin) / 2) : 0.08;
  let ncz = 0, nc = 0, nr = 0.045; for (let i = 0; i < NF; i++) { const y = fpos[i * 3 + 1]; if (y < ey - 0.135 && y > ey - 0.155) { ncz += fpos[i * 3 + 2]; nc++; } } ncz = nc ? ncz / nc : -0.02;
  for (let i = 0; i < NF; i++) { const y = fpos[i * 3 + 1]; if (y < ey - 0.135 && y > ey - 0.155) nr = Math.max(nr, Math.min(0.07, Math.hypot(fpos[i * 3], fpos[i * 3 + 2] - ncz))); }
  const backZ = (x: number, lf: number): number => { const fx = Math.min(1, Math.abs(x) / (rx + 0.01)); return cz - rz * Math.sqrt(Math.max(0, 1 - fx * fx)) - 0.005 - lf; };
  const keep = (p: V3, lf: number): V3 => {
    let q = pushOut(p, lf);
    if (q[2] > HC[2] + 0.012 && q[1] < ey + 0.03 && q[1] > ey - 0.14 && Math.abs(q[0]) < 0.074 + lf) q = [Math.sign(q[0] || 1) * (0.074 + lf), q[1], q[2]];
    if (q[1] < ey - 0.06 && q[1] > shY - 0.02) { const dx = q[0], dz = q[2] - ncz; const l = Math.hypot(dx, dz) || 1; const want = nr + 0.005 + lf; if (l < want) q = [dx / l * want, q[1], ncz + dz / l * want]; }
    if (q[1] < shY + 0.012) { const zb = backZ(q[0], lf); if (q[2] > zb) q = [q[0], q[1], zb]; }
    return q;
  };
  const outN = (p: V3): V3 => norm(sub(p, [0, Math.min(p[1], HC[1]), p[1] < shY ? cz : HC[2]]));
  const strand = (pts: V3[], w: number, rnd: number, layer: number): void => {
    const side: V3[] = [], wid: number[] = []; const S = pts.length;
    for (let k = 0; k < S; k++) { const t = k / (S - 1); const d = norm(k < S - 1 ? sub(pts[k + 1], pts[k]) : sub(pts[k], pts[k - 1])); side.push(norm(cross(outN(pts[k]), d))); wid.push(w * (1 - 0.4 * t * t) * (0.8 + R() * 0.4)); }
    card(pts, side, wid, rnd, layer);
  };
  const ellZ = (y: number, out: number): number => HC[2] - HR[2] * Math.sqrt(Math.max(0, 1 - ((y - HC[1]) / HR[1]) ** 2)) - out;
  const tie: V3 = st === "bun" ? [0, ey + 0.075, ellZ(ey + 0.075, 0.022)] : [0, ey + 0.025, ellZ(ey + 0.025, 0.004)];
  const toTie = st === "ponytail" || st === "bun";
  const layers = toTie ? [0.0012, 0.0028] : st === "bob" ? [0.0015, 0.0045, 0.0075, 0.0105] : [0.0015, 0.0045, 0.0075, 0.0105, 0.0135];
  for (let f = 0; f < m; f++) {
    const vs = [Q[f * 4], Q[f * 4 + 1], Q[f * 4 + 2], Q[f * 4 + 3]]; const c = scl(vs.reduce((s, v) => add(s, fp3(v)), [0, 0, 0]), 0.25);
    if (hairline(c, ey) < -0.004) continue;
    const area = Math.hypot(...cross(sub(fp3(vs[2]), fp3(vs[0])), sub(fp3(vs[3]), fp3(vs[1])))) * 0.5;
    const per = area * (toTie ? 16000 : 7500); let cnt = Math.floor(per) + (R() < per % 1 ? 1 : 0);
    while (cnt-- > 0) {
      const u = R(), v = R(); const lerp4 = (g: (i: number) => V3) => add(add(scl(g(vs[0]), (1 - u) * (1 - v)), scl(g(vs[1]), u * (1 - v))), add(scl(g(vs[2]), u * v), scl(g(vs[3]), (1 - u) * v)));
      const p0 = lerp4(fp3); const nn = norm(lerp4(fn3));
      const hl = hairline(p0, ey); if (hl < 0) continue; if (Math.abs(p0[0]) > 0.055 && p0[1] < ey + 0.012 && p0[2] < 0.03) continue;
      const guide = clumps.get(p0, nn); under.addRoot(p0, nn, guide.dir);
      for (let li = 0; li < layers.length; li++) {
        if (li > 0 && R() < 0.25) continue;
        const lift = layers[li]; const pts: V3[] = [];
        if (toTie) {
          const S = 8; const toT = sub(tie, p0); const projT = sub(toT, scl(nn, dot(toT, nn))); const flowT = clumps.direction(guide, p0, nn);
          const field = dot(projT, projT) > 1e-8 ? tang(add(scl(norm(projT), 0.75), scl(flowT, 0.25)), nn) : flowT;   /* review: bias the arc toward the tie */
          const target = add(tie, [(R() - 0.5) * 0.004, (R() - 0.5) * 0.004, 0]);
          for (let k = 0; k < S; k++) { const t = k / (S - 1); const e = t * t * (3 - 2 * t); const q = add(add(scl(p0, 1 - e), scl(target, e)), scl(field, 0.012 * 4 * t * (1 - t) * (1 - t))); pts.push(pushOut(add(q, scl(nn, 0.0008 * (1 - t))), lift * (1 - 0.6 * t) + 0.0006)); }   // flow-biased arc to the tie, lifted off the scalp over the under-layer
          clumps.converge(guide, li, pts, (q, t) => pushOut(q, lift * (1 - 0.6 * t) + 0.0006));
          strand(pts, 0.011, R(), 2 + li / Math.max(1, layers.length - 1)); continue;   // layer >= 2: pinned, no sway
        }
        const sx = Math.sign(p0[0]) || (R() < 0.5 ? -1 : 1);
        const front = sstep(-0.02, 0.05, p0[2]);
        const drape = tang(norm([sx * (0.3 + 0.55 * front), -1 + 0.5 * front, -0.25 - 0.3 * front]), nn);   // keeps the face clear
        const fw = 0.76 - 0.4 * front; let d = tang(add(scl(clumps.direction(guide, p0, nn), fw), scl(drape, 1 - fw)), nn);
        const lr = guide.len * 0.9 + R() * 0.1; const endY = st === "bob" ? ey - 0.115 - lr * 0.012 : ey - 0.30 - lr * 0.05;
        const total = Math.max(0.03, (p0[1] - endY) * (st === "bob" ? 1.3 : 1.12) + 0.02);
        const S = st === "bob" ? 10 : 15; const seg = total / (S - 1);
        let p = keep(add(p0, scl(nn, lift * 0.3)), lift * 0.4);
        const phase = guide.phase + (R() - 0.5) * 0.32;
        for (let k = 0; k < S; k++) { const t = k / (S - 1);
          pts.push(p);
          d = norm(add(d, [0, -0.45 - 0.6 * t, 0]));
          if (st !== "bob" && p[1] < ey - 0.02) { const zb = backZ(p[0], lift); if (p[2] > zb - 0.01) d = norm(add(d, [0, 0, -(p[2] > ncz - 0.01 ? 1.3 : 0.7) * sstep(ey - 0.02, ey - 0.11, p[1])])); }
          if (st === "bob" && t > 0.7) d = norm(add(d, [-Math.sign(p[0] || sx) * 0.5, 0.1, 0]));
          const np = keep(add(p, scl(d, seg)), lift * (0.7 + 0.3 * t));
          d = norm(sub(np, p)); p = np; }
        if (st === "waves") for (let k = 1; k < S; k++) { const t = k / (S - 1); const dd = norm(sub(pts[k], pts[k - 1])); const sd = norm(cross(outN(pts[k]), dd)); pts[k] = add(pts[k], scl(sd, 0.0075 * Math.sin(k * 1.35 + phase) * sstep(0.12, 0.4, t))); }
        clumps.converge(guide, li, pts, (q, t) => keep(q, lift * (0.7 + 0.3 * t)));
        strand(pts, st === "bob" ? 0.012 : 0.0135, R(), li / (layers.length - 1));
      } } }
  if (st === "ponytail") {
    const ax = norm([0, -0.35, -1]); const ux = [1, 0, 0], vx = norm(cross(ax, ux));
    const tail = makeClumps("short", rng(9341));
    for (let c = 0; c < 340; c++) { const a = R() * 6.283, r = Math.sqrt(R()) * 0.011; const o = add(scl(ux, Math.cos(a) * r), scl(vx, Math.sin(a) * r));
      const tg = tail.get(add(tie, o), ax); const go = sub(tg.p, tie);
      const S = 13, Lt = 0.24 + (tg.len * 0.9 + R() * 0.1) * 0.06; let p = add(tie, o); let d = norm(add(ax, scl(add(scl(go, 0.8), scl(o, 0.2)), 25))); const pts: V3[] = [];
      for (let k = 0; k < S; k++) { const t = k / (S - 1); pts.push(p); d = norm(add(d, [o[0] * 6 * (1 - t), -0.5 - 0.7 * t, 0])); const np = keep(add(p, scl(d, Lt / (S - 1))), 0.002 + r * 0.3); d = norm(sub(np, p)); p = np; }
      tail.converge(tg, 0, pts, (q) => keep(q, 0.002 + r * 0.3));
      strand(pts, 0.011, R(), 0.6 + 0.4 * (r / 0.011)); }
  }
  if (st === "bun") {
    const rb = 0.027;
    for (let c = 0; c < 320; c++) { const axis = norm([R() - 0.5, R() - 0.5, R() - 0.5]); const u0 = norm(cross(axis, Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), v0 = cross(axis, u0);
      const r = rb * (0.75 + R() * 0.3); const th0 = R() * 6.283; const S = 11; const pts: V3[] = [];
      for (let k = 0; k < S; k++) { const th = th0 + k / (S - 1) * 4.2; pts.push(add(tie, add(scl(u0, Math.cos(th) * r), scl(v0, Math.sin(th) * r)))); }
      card(pts, pts.map(() => axis), pts.map((_, k) => 0.011 * (1 - 0.3 * k / (S - 1))), R(), 2.4 + 0.6 * (r / rb)); }   // pinned bun loops
  }
}
// head proxy ellipsoid for card collision
const HC = [0, 0.035, -0.008], HR = [0.079, 0.112, 0.1];
function pushOut(p: V3, minLift: number) { const d = [(p[0]-HC[0])/HR[0], (p[1]-HC[1])/HR[1], (p[2]-HC[2])/HR[2]]; const l = Math.hypot(d[0], d[1], d[2]); const want = 1 + minLift / 0.09; if (l < want && p[1] > -0.06) return [HC[0] + d[0]/l*want*HR[0], HC[1] + d[1]/l*want*HR[1], HC[2] + d[2]/l*want*HR[2]]; return p; }
// ---- 1.25.15 hair realism pass (Wayne pt91u). Ideas from mesh-2-hair (MIT, three.js WebGPU; no code taken) and a gpt-6.3-astra draft
// (research/astra-hair-notes.md), rewritten here: a scalp flow field, clump guides that strands converge to, a fine dark under-layer, and a
// head-turn sway spring. All CPU work runs only on rebuild; the sway is one vec3 uniform.
const LONGS = ["bob", "long", "waves", "ponytail", "bun"];
function flowDir(p: V3, nn: V3, style: string): V3 {
  const x = p[0], y = p[1], z = p[2];
  const tied = style === "ponytail" || style === "bun", long = tied || LONGS.includes(style);
  const dx = x - 0.009, dz = z + 0.043; const r2 = dx * dx + dz * dz; const ir = 1 / Math.sqrt(r2 + 0.000036);   // crown, slightly off centre
  const top = sstep(0.25, 0.85, nn[1]), front = sstep(0.005, 0.065, z), whorl = Math.exp(-r2 / 0.0018) * top;
  const partX = -0.018 + 0.009 * Math.sin(24 * z + 0.4); const partSide = Math.tanh((x - partX) / 0.008); const part = top * sstep(-0.055, 0.015, z);   // a soft side part
  const d: V3 = [dx * ir * 0.82 - dz * ir * whorl * 1.35, -0.38 - 0.85 * (1 - top), dz * ir * 0.82 + dx * ir * whorl * 1.35];
  d[0] += part * partSide * (long ? 0.35 : 1.15) + front * (long ? 0.2 : 0.48);   /* long hair parts softly: a strong part opened a gap at the crown */ d[2] += front * (long ? -0.25 : 0.75);   // long hair parts off the face, short fringe sweeps forward
  if (long) { d[0] += 0.65 * front * partSide; d[2] -= 0.45 * (1 - top); d[1] -= 0.35; }
  if (tied) { d[2] -= 1.25; d[1] += (style === "bun" ? 0.65 : 0.25) + 1.6 * front; }   // front roots go up and back ("back" alone projects down the forehead)
  const noise = 0.14 * Math.sin(67 * x + 31 * z + 19 * y) + 0.09 * Math.sin(48 * y - 39 * x + 51 * z + 1.7);   // low-frequency, coherent between neighbours
  let q = sub(d, scl(nn, dot(d, nn))); if (dot(q, q) < 1e-8) q = cross(nn, Math.abs(nn[0]) < 0.8 ? [1, 0, 0] : [0, 0, 1]);
  q = norm(q); return norm(add(q, scl(cross(nn, q), noise)));
}
type Guide = { p: V3; n: V3; dir: V3; len: number; phase: number; curves: (V3[] | undefined)[] };
function makeClumps(style: string, R: () => number) {
  const buzz = style === "buzz", curly = style === "curly", long = LONGS.includes(style);
  const radius = buzz ? 0.0035 : curly ? 0.006 : long ? 0.010 : 0.0065, inv = 1 / radius; const grid = new Map<number, Guide[]>(); let count = 0;
  const key = (x: number, y: number, z: number): number => (x + 256) * 262144 + (y + 256) * 512 + z + 256;
  const get = (p: V3, n: V3): Guide => {
    const ix = Math.floor(p[0] * inv), iy = Math.floor(p[1] * inv), iz = Math.floor(p[2] * inv); let best: Guide | undefined, bestD = radius * radius; const localDir = flowDir(p, n, style);
    for (let a = ix - 1; a <= ix + 1; a++) for (let b = iy - 1; b <= iy + 1; b++) for (let c = iz - 1; c <= iz + 1; c++) { const bk = grid.get(key(a, b, c)); if (!bk) continue;
      for (const g of bk) { const q = sub(p, g.p); const dd = dot(q, q); if (dd < bestD && dot(n, g.n) > 0.92 && dot(localDir, g.dir) > 0.35) { best = g; bestD = dd; }   /* review: never join a clump whose flow runs the other way (across the part) */ } }
    if (best) return best;
    const g: Guide = { p, n, dir: localDir, len: R(), phase: R() * Math.PI * 2, curves: [] }; count++;
    const k = key(ix, iy, iz); const bk = grid.get(k); if (bk) bk.push(g); else grid.set(k, [g]); return g;
  };
  const direction = (g: Guide, p: V3, n: V3): V3 => { const d = tang(add(scl(g.dir, 0.82), scl(flowDir(p, n, style), 0.18)), n); return tang(add(d, scl(cross(n, d), (R() - 0.5) * 0.12)), n); };
  // the first card of a clump (per layer) is its guide; later cards pull toward it toward the tip, so locks read as locks
  const converge = (g: Guide, li: number, pts: V3[], project?: (q: V3, t: number) => V3): void => {
    const ref = g.curves[li]; if (!ref) { g.curves[li] = pts.slice(); return; } if (ref.length !== pts.length) return;
    const e = sub(ref[ref.length - 1], pts[pts.length - 1]); if (dot(e, e) > (long ? 0.0009 : 0.00004)) return;   // guide went another way (round the neck): stay free
    const s = buzz ? 0.24 : curly ? 0.54 : long ? 0.68 : 0.52;
    for (let k = 1; k < pts.length; k++) { const t = k / (pts.length - 1); const q = add(pts[k], scl(sub(ref[k], pts[k]), s * sstep(0.08, 1, t))); pts[k] = project ? project(q, t) : q; }
  };
  return { get, direction, converge, count: () => count };
}
type Clumps = ReturnType<typeof makeClumps>;
// fine, thin, darker short cards close to the scalp that fill the gaps between locks (layer -1 marks them for the shader); capped at +24% triangles
function makeUnder(style: string, R: () => number) {
  const roots: { p: V3; n: V3; d: V3 }[] = []; const buzz = style === "buzz", long = LONGS.includes(style), tied = style === "ponytail" || style === "bun"; let tris = 0;
  const addRoot = (p: V3, n: V3, d: V3): void => { roots.push({ p, n, d }); };
  const emit = (card: CardFn, baseTris: number): void => {
    if (!roots.length || style === "bald") return;
    const count = Math.min(Math.floor(baseTris * 0.24 / 4), Math.floor(roots.length * (long ? 2.0 : buzz ? 0.45 : 0.85)));
    for (let i = roots.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); const tmp = roots[i]; roots[i] = roots[j]; roots[j] = tmp; }
    for (let i = 0; i < count; i++) { const { p, n, d } = roots[i % roots.length];
      const dir = tang(add(d, scl(cross(n, d), (R() - 0.5) * 0.34)), n); const side = norm(cross(n, dir));
      let L = buzz ? 0.0024 + R() * 0.0012 : tied ? 0.006 + R() * 0.003 : long ? 0.009 + R() * 0.004 : 0.007 + R() * 0.004; const w = buzz ? 0.002 : tied ? 0.0045 : long ? 0.0075 : 0.0031;
      const root = add(p, scl(side, (R() - 0.5) * w * 1.3)); const pts: V3[] = [], sides: V3[] = [], wid: number[] = [];
      for (let k = 0; k < 3; k++) { const t = k * 0.5, dist = L * t; const lift = (buzz ? 0.00006 : 0.0001) + (buzz ? 0.0001 : 0.00014) * t;   // below every main card's lift, above the skin
        const q = add(add(root, scl(dir, dist)), scl(n, lift - dist * dist / (2 * 0.092))); pts.push(q); /* on the real scalp, under the proxy-pushed cards: seen only through the gaps */ sides.push(side); wid.push(w * (1 - 0.48 * t)); }
      /* long-hair under cards that would run past the hairline onto the forehead are cut at the hairline */
      if (long) { let keepN = 3; while (keepN > 1 && hairline(pts[keepN - 1], eyes.L[1]) < 0.0 && pts[keepN - 1][2] > 0.02) keepN--; if (keepN < 3) { const a0 = pts[0], a1 = pts[keepN - 1]; pts.length = 0; for (let k = 0; k < 3; k++) pts.push(add(a0, scl(sub(a1, a0), k * 0.5))); } }
      card(pts, sides, wid, R(), -1); tris += 4; }
  };
  return { addRoot, emit, tris: () => tris };
}
type Under = ReturnType<typeof makeUnder>;
// head-turn sway: relative rotation between frames -> filtered angular velocity -> inertial lag of a point behind the head -> ~3 Hz spring
const SWAY_AMT: Record<string, number> = { bald: 0, buzz: 0.012, short: 0.065, curly: 0.085, bob: 0.48, long: 0.85, waves: 0.95, ponytail: 1.0, bun: 0 };
const sway = { prev: null as V3[] | null, t: -1, pos: [0, 0, 0], vel: [0, 0, 0], om: [0, 0, 0] };
function swayUpdate(M: ArrayLike<number>, time: number): number[] {
  const s = sway; if (time === s.t) return s.pos;   // drawn twice in one frame (picture in picture): same value
  const dt = time - s.t; s.t = time;
  const X = norm([M[0], M[1], M[2]]), Y = norm([M[4], M[5], M[6]]), Z = norm([M[8], M[9], M[10]]); const old = s.prev; s.prev = [X, Y, Z];
  const zero = (): number[] => { s.pos = [0, 0, 0]; s.vel = [0, 0, 0]; s.om = [0, 0, 0]; return s.pos; };
  if (!old || !(dt > 0) || dt > 0.1) return zero();
  const [PX, PY, PZ] = old; const sx = 0.5 * (dot(PZ, Y) - dot(PY, Z)), sy = 0.5 * (dot(PX, Z) - dot(PZ, X)), sz = 0.5 * (dot(PY, X) - dot(PX, Y));
  const sinA = Math.hypot(sx, sy, sz), cosA = Math.max(-1, Math.min(1, 0.5 * (dot(PX, X) + dot(PY, Y) + dot(PZ, Z) - 1))); const ang = Math.atan2(sinA, cosA);
  if (ang > 0.65) return zero();   // a jump (reset, new pose) is not motion
  const k0 = sinA > 1e-6 ? ang / (sinA * dt) : 1 / dt, f = 1 - Math.exp(-25 * dt), cl = (w: number): number => Math.max(-7, Math.min(7, w));
  s.om = [s.om[0] + (cl(sx * k0) - s.om[0]) * f, s.om[1] + (cl(sy * k0) - s.om[1]) * f, s.om[2] + (cl(sz * k0) - s.om[2]) * f];
  const rt = 0.032; let tg = [rt * (0.105 * s.om[1] - 0.075 * s.om[2]), rt * (-0.105 * s.om[0]), rt * (0.075 * s.om[0])];
  const mag = Math.hypot(tg[0], tg[1], tg[2]); if (mag > 0.014) tg = tg.map((v) => v * 0.014 / mag);
  const w0 = 19, kk = w0 * w0, c = 2 * 0.78 * w0, steps = Math.max(1, Math.ceil(dt * 120)), h = dt / steps;
  for (let j = 0; j < steps; j++) for (let i = 0; i < 3; i++) { s.vel[i] += (kk * (tg[i] - s.pos[i]) - c * s.vel[i]) * h; s.pos[i] += s.vel[i] * h; }
  return s.pos;
}
function buildCards() {
  const V: number[] = [], I: number[] = []; const R = rng(1234);
  const card = (pts: V3[], side: V3[], widths: number[], rnd: number, layer: number, bd: V3 = [0, 0, 0], bq: V3 = [0, 0, 0], bw: V3 = [0, 0, 0]) => { const b = V.length / 19; const S = pts.length;
    for (let k = 0; k < S; k++) { const t = k / (S - 1); const T = norm(k < S - 1 ? sub(pts[k+1], pts[k]) : sub(pts[k], pts[k-1]));
      for (const sgn of [-1, 1]) { const p = add(pts[k], scl(side[k], sgn * widths[k] * 0.5)); V.push(p[0], p[1], p[2], T[0], T[1], T[2], sgn < 0 ? 0 : 1, t, rnd, layer, bd[0], bd[1], bd[2], bq[0], bq[1], bq[2], bw[0], bw[1], bw[2]); } }
    for (let k = 0; k < S - 1; k++) { const a = b + k*2; I.push(a, a+1, a+3, a, a+3, a+2); } };
  const ey = eyes.L[1];
  const LONG = ["bob", "long", "waves", "ponytail", "bun"].includes(hairStyle);
  const clumps = makeClumps(hairStyle, rng(8173)), under = makeUnder(hairStyle, rng(5197));
  if (LONG) longHair(card, R, ey, clumps, under);
  if (hairStyle !== "bald" && !LONG) {
    const medium = hairStyle === "medium", buzz = hairStyle === "buzz", curly = hairStyle === "curly";
    const crown = [0, 0.125, -0.045];
    const layers = medium ? [0.002, 0.005, 0.009, 0.013] : buzz ? [0.0005, 0.0011] : curly ? [0.0012, 0.0028, 0.0045] : [0.0008, 0.0018, 0.003];
    for (let f = 0; f < m; f++) {
      const vs = [Q[f*4], Q[f*4+1], Q[f*4+2], Q[f*4+3]]; const c = scl(vs.reduce((s, v) => add(s, fp3(v)), [0,0,0]), 0.25);
      if (hairline(c, ey) < -0.004) continue;
      const area = Math.hypot(...cross(sub(fp3(vs[2]), fp3(vs[0])), sub(fp3(vs[3]), fp3(vs[1])))) * 0.5;
      const per = area * (medium ? 9000 : buzz ? 52000 : 36000); let cnt = Math.floor(per) + (R() < per % 1 ? 1 : 0);
      while (cnt-- > 0) {
        const u = R(), v = R(); const lerp4 = (g: (i: number) => V3) => add(add(scl(g(vs[0]), (1-u)*(1-v)), scl(g(vs[1]), u*(1-v))), add(scl(g(vs[2]), u*v), scl(g(vs[3]), (1-u)*v)));
        const p0 = lerp4(fp3); const nn = norm(lerp4(fn3));
        const hl = hairline(p0, ey); if (hl < 0) continue; if (Math.abs(p0[0]) > 0.055 && p0[1] < ey + 0.012 && p0[2] < 0.03) continue;
        const edge = sstep(0, 0.012, hl);
        const guide = clumps.get(p0, nn); under.addRoot(p0, nn, guide.dir);
        for (let li = 0; li < layers.length; li++) {
          if (li === layers.length - 1 && R() < 0.45) continue;
          let dir = clumps.direction(guide, p0, nn);   // 1.25.15: the shared scalp flow (crown whorl, side part, fringe) replaces the radial crown + jitter
          const front = sstep(0.02, 0.07, p0[2]) * sstep(ey + 0.03, ey + 0.09, p0[1]);
          if (medium) dir = tang(add(add(dir, scl([0, -1, 0], 0.9)), scl([0.0, -0.4, 1], front * 0.4)), nn);
          const lr = guide.len * 0.88 + R() * 0.12;
          const L = (medium ? (0.045 + lr * 0.035) * (1 - 0.55 * front) : (buzz ? 0.0032 + lr * 0.0022 : curly ? 0.013 + lr * 0.008 : 0.010 + lr * 0.009)) * (0.55 + 0.45 * edge) * (li === 0 ? 0.8 : 1);
          const S = medium ? 7 : 4; const pts: V3[] = [], side: V3[] = [], wid: number[] = [];
          let p = add(p0, scl(nn, layers[li] * 0.3)); let d = dir; const lift = layers[li]; const R0 = 0.092;
          for (let k = 0; k < S; k++) { const t = k / (S - 1);
            const lifted = add(p, scl(nn, lift * Math.min(1, t * 3 + 0.2))); const pp = medium ? pushOut(lifted, lift * (0.6 + 0.4 * t)) : lifted; pts.push(pp);
            side.push(norm(cross(nn, d))); wid.push((medium ? 0.011 : buzz ? 0.0032 : 0.0042) * (1 - 0.45 * t) * (0.8 + R() * 0.4));
            const g = medium ? [0, -1, 0] : [0, 0, 0]; d = norm(add(d, scl(g, 0.45 * t)));
            if (curly) d = tang(add(d, scl(cross(nn, d), 0.88 * Math.sin(guide.phase + k * 2.35) + (k % 2 ? 0.45 : -0.45))), nn);
            p = add(p, scl(d, L / (S - 1))); if (!medium) { p = sub(p, scl(nn, (L / (S - 1)) ** 2 * (k + 1) / R0)); d = tang(d, nn); } }
          clumps.converge(guide, li, pts, medium ? (q, t) => pushOut(q, lift * (0.6 + 0.4 * t)) : undefined);
          for (let k = 0; k < S; k++) { const T = norm(sub(pts[Math.min(S - 1, k + 1)], pts[Math.max(0, k - 1)])); let w = norm(cross(nn, T)); if (k && dot(w, side[k - 1]) < 0) w = scl(w, -1); side[k] = w; }
          card(pts, side, wid, R(), li / (layers.length - 1));
        } } }
  }
  const baseTris = I.length / 3; under.emit(card, baseTris);
  hairCount = I.length; lashStart = I.length;
  // lash cards along the lid edge (fine vertex v == coarse vertex point v, so they follow blink)
  for (const sd of ["L", "R"] as const) { const lp = meta.loops[sd]; const ec = sd === "L" ? eyes.L : eyes.R;
    for (const [ids, up] of [[lp.up, 1], [lp.lo, 0]] as [number[], number][]) {
      const pts0 = ids.map(i => fp3(i)); const cnt = up ? 60 : 26;
      for (let c = 0; c < cnt; c++) { const s = (c + R() * 0.6) / cnt * (pts0.length - 1); const i0 = Math.floor(s), fr = s - i0; const i1 = Math.min(i0 + 1, pts0.length - 1);
        const root = add(scl(pts0[i0], 1 - fr), scl(pts0[i1], fr)); const along = norm(sub(pts0[i1], pts0[Math.max(0, i1 - 1)] ) );
        const out = norm(sub(root, [ec[0], ec[1], ec[2]])); const tpos = s / (pts0.length - 1); const prof = Math.sin(Math.PI * (0.12 + 0.8 * tpos));
        const L = (up ? 0.0068 : 0.0026) * (0.4 + 0.6 * prof) * (0.85 + R() * 0.3);
        let d = norm(add(scl(out, up ? 0.25 : 0.15), up ? [0, 0.3, 1] : [0, -0.55, 1]));
        const er = ec[3]; const pts: V3[] = [], side: V3[] = [], wid: number[] = []; let p = add(add(root, scl(out, 0.0004)), up ? [0, -0.2 * er, 0.07 * er] : [0, 0.03 * er, 0.05 * er]);
        for (let k = 0; k < 4; k++) { const t = k / 3; pts.push(p); side.push(along); wid.push((up ? 0.0017 : 0.0012) * (1 - 0.3 * t));
          d = norm(add(d, [0, up ? 0.3 : -0.1, -0.08])); p = add(p, scl(d, L / 3)); }
        const lerpI = (g: (i: number) => V3): V3 => add(scl(g(ids[i0]), 1 - fr), scl(g(ids[i1]), fr));
        card(pts, side, wid, R(), up ? 1 : 0.9, lerpI(bl3), lerpI(sq3), lerpI(sw3));
      } } }
  lashCount = I.length - lashStart;
  gl.bindVertexArray(hvao); gl.bindBuffer(gl.ARRAY_BUFFER, hvb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, hib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(I), gl.DYNAMIC_DRAW);
  (window as any).__cards = { style: hairStyle, hairTris: hairCount / 3, underTris: under.tris(), clumps: clumps.count(), lashTris: lashCount / 3, verts: V.length / 19 };
}

  const P: Record<string, number> = {};
  function rebuild(p: PersonParams): void {
    P.headWidth = sgn(p.width); P.headLength = sgn(p.length); P.jaw = sgn(p.jaw); P.chin = sgn(p.chin); P.nose = sgn(p.noseSize);
    P.eyeSize = sgn(p.eyeSize); P.lips = sgn(p.lips); P.mouthWidth = sgn(p.mouthWidth); P.age = p.age >= 35 ? (p.age - 35) / 65 : (p.age - 35) / 35;
    P.cheeks = sgn(p.cheeks); P.ears = sgn(p.ears); P.noseWidth = sgn(p.noseWidth); P.eyeSpacing = sgn(p.eyeSpacing);
    P.eyeRound = p.eyeShape === 0 ? 0.7 : 0; P.eyeAlmond = p.eyeShape === 1 ? 0.8 : 0; P.eyeSoft = p.eyeShape === 2 ? 0.8 : 0;
    // 1.25.10 hair: every style has realistic cards (long styles in longHair()). Hats are Stylized only.
    hairStyle = ["bald", "buzz", "short", "bob", "long", "ponytail", "bun", "curly", "waves"][p.hair] ?? "short";
    pos.set(base);
    for (const mm of morphs) { if (EXPR.includes(mm.name)) continue; const w = P[mm.name] ?? 0; if (mm.sign === "+" ? w <= 0 : w >= 0) continue; const a = Math.abs(w) * mm.max / 32767;
      for (let j = 0; j < mm.n; j++) { const v = mm.idx[j] * 3; pos[v] += mm.d[j * 3] * a; pos[v + 1] += mm.d[j * 3 + 1] * a; pos[v + 2] += mm.d[j * 3 + 2] * a; } }
    subdivide(pos, 3, fpos);
    fnrm.fill(0);
    for (let t = 0; t < fineIdx.length; t += 3) { const a = fineIdx[t] * 3, b = fineIdx[t + 1] * 3, c = fineIdx[t + 2] * 3;
      const ux = fpos[b] - fpos[a], uy = fpos[b + 1] - fpos[a + 1], uz = fpos[b + 2] - fpos[a + 2], vx = fpos[c] - fpos[a], vy = fpos[c + 1] - fpos[a + 1], vz = fpos[c + 2] - fpos[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; fnrm[a] += nx; fnrm[a + 1] += ny; fnrm[a + 2] += nz; fnrm[b] += nx; fnrm[b + 1] += ny; fnrm[b + 2] += nz; fnrm[c] += nx; fnrm[c + 1] += ny; fnrm[c + 2] += nz; }
    for (let i = 0; i < NF * 3; i += 3) { const l = Math.hypot(fnrm[i], fnrm[i + 1], fnrm[i + 2]) || 1; fnrm[i] /= l; fnrm[i + 1] /= l; fnrm[i + 2] /= l; }
    gl.bindBuffer(gl.ARRAY_BUFFER, vbP); gl.bufferSubData(gl.ARRAY_BUFFER, 0, fpos);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbN); gl.bufferSubData(gl.ARRAY_BUFFER, 0, fnrm);
    eyes.L = sphereOf(meta.eyeL); eyes.R = sphereOf(meta.eyeR);
    { let sy = 0, sw = 0; for (let i = 0; i < n; i++) { const w = zones8[i * 12] / 255; if (w > 0.8) { sy += pos[i * 3 + 1]; sw++; } } mouthY = sw ? sy / sw : eyes.L[1] - 0.075; }   // 1.25.12: the lip line, for the anger lip press
    buildCards();
    gl.bindVertexArray(null);
  }
  function draw(F: PersonFrame, Mh: M4, Mb: M4, p: PersonParams): void {
    const W = F.w; const inv = inv4(Mh);
    const camO = xf(inv, F.cam, 1);
    const toObj = (v: number[]): number[] => { const o = xf(inv, v, 0); const l = Math.hypot(o[0], o[1], o[2]) || 1; return o.map((x) => x / l); };
    const Ls = F.lights.map(toObj), up = toObj([0, 1, 0]);
    const sk = hexLin(SKIN[p.skin] ?? SKIN[4]); const ut = (p.under - 55) / 45; const skin = [sk[0] * (1 + 0.05 * ut), sk[1] * (1 + 0.01 * ut), sk[2] * (1 - 0.08 * ut)];
    const hc = hexLin(HAIR[p.hairColor] ?? HAIR[2]);
    const brow = p.browColor === 0 ? hc.map((v) => v * 0.8) : hexLin(HAIR[p.browColor - 1]);
    const lip = LIPS[p.lipColor]; const lc = lip ? hexLin(lip) : [0, 0, 0];
    const blink = Math.max(W.eyeBlinkLeft ?? 0, W.eyeBlinkRight ?? 0);
    const smile = Math.max(W.mouthSmileLeft ?? 0, W.mouthSmileRight ?? 0);
    const bL = Math.min(1, W.eyeBlinkLeft ?? 0), bR = Math.min(1, W.eyeBlinkRight ?? 0); void blink;
    // 1.25.10: the same face weights the Stylized look reads drive the realistic morphs (feelings, emotes, assistant states, mimic, talk)
    const curve = (W.mouthCurve ?? 0.32) - 0.32;
    // 1.25.12 anger: brow-down is the anger/scowl driver. Brows drop and squeeze in, the upper lids come down and the lower lids rise (tense eyes), the mouth corners drop and the lips press shut.
    const ang = Math.min(1, Math.max(W.browDownLeft ?? 0, W.browDownRight ?? 0));
    const press = ang * Math.max(0, 1 - smile * 2) * Math.max(0, 1 - (W.jawOpen ?? 0) * 3);
    const bLa = Math.max(bL, ang * 0.12), bRa = Math.max(bR, ang * 0.12);
    const expr = [Math.min(1, (W.jawOpen ?? 0) * 1.1), bLa * BLINK_K, bRa * BLINK_K, Math.min(1, Math.max(smile * 0.9, curve * 0.75)), Math.min(1, Math.max(W.browInnerUp ?? 0, W.browRaise ?? 0))];
    const ex2 = [
      Math.min(1, Math.max(Math.max(W.eyeSquintLeft ?? 0, W.eyeSquintRight ?? 0) * 0.8 + Math.max(W.cheekSquintLeft ?? 0, W.cheekSquintRight ?? 0) * 0.25, ang * 0.8)),
      Math.min(1, Math.max(W.eyeWideLeft ?? 0, (W.browOuterUpLeft ?? 0) * 0.8)), Math.min(1, Math.max(W.eyeWideRight ?? 0, (W.browOuterUpRight ?? 0) * 0.8)),
      Math.min(1, Math.max(W.browDownLeft ?? 0, W.browDownRight ?? 0)),
      Math.min(1, Math.max(W.mouthFrownLeft ?? 0, W.mouthFrownRight ?? 0, -curve * 0.9, ang * 0.85)),
      Math.min(1, Math.max((W.mouthWidth ?? 0.105) < 0.08 ? 0 : Math.min(1, Math.max(0, (0.105 - (W.mouthWidth ?? 0.105)) / 0.013) * 0.8), (W.mouthPucker ?? 0) * 0.9))];   // < 0.08 is the frozen test pose; 1.25.13 Copy face pucker
    // 1.25.13: per-side factors so Copy face can show a half smile, one frown corner, one lowered brow or one squint (1 = symmetric, as before)
    const fac = (eff: number, base: number): number => (base > 0.002 ? Math.max(0, Math.min(1, eff / base)) : 1);
    const sideSmile = (k: "Left" | "Right"): number => Math.max((W["mouthSmile" + k] ?? 0) * 0.9, curve * 0.75);
    const sideFrown = (k: "Left" | "Right"): number => Math.max(W["mouthFrown" + k] ?? 0, -curve * 0.9, (W["browDown" + k] ?? 0) * 0.85);
    const sideSq = (k: "Left" | "Right"): number => Math.max((W["eyeSquint" + k] ?? 0) * 0.8 + (W["cheekSquint" + k] ?? 0) * 0.25, (W["browDown" + k] ?? 0) * 0.8);
    const side1 = [fac(sideSmile("Left"), expr[3]), fac(sideSmile("Right"), expr[3]), fac(sideFrown("Left"), ex2[4]), fac(sideFrown("Right"), ex2[4])];
    const side2 = [fac(W.browDownLeft ?? 0, ex2[3]), fac(W.browDownRight ?? 0, ex2[3]), fac(sideSq("Left"), ex2[0]), fac(sideSq("Right"), ex2[0])];
    if (leftX === 0) leftX = sideOfLeft();
    (window as any).__realExpr = [...expr, ...ex2]; (window as any).__realAngry = [ang, press]; (window as any).__realSide = [...side1, ...side2, leftX];
    const common = (pr: { u: (n: string) => WebGLUniformLocation | null }): void => {
      gl.uniformMatrix4fv(pr.u("uVP"), false, F.vp); gl.uniformMatrix4fv(pr.u("uM"), false, Mh); gl.uniform3fv(pr.u("uCam"), camO);
      gl.uniform3fv(pr.u("L0"), Ls[0]); gl.uniform3fv(pr.u("L1"), Ls[1]); gl.uniform3fv(pr.u("L2"), Ls[2]); gl.uniform3fv(pr.u("uUp"), up);
      gl.uniform4f(pr.u("uTint"), F.tint[0], F.tint[1], F.tint[2], F.tint[3]); gl.uniform1f(pr.u("uDim"), F.dim);
    };
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.CULL_FACE);
    gl.useProgram(pSkin.p); common(pSkin); gl.uniformMatrix4fv(pSkin.u("uMb"), false, Mb);
    gl.uniform4f(pSkin.u("uExpr"), expr[0], expr[1], expr[2], expr[3]); gl.uniform1f(pSkin.u("uBrowUp"), expr[4]);
    gl.uniform4f(pSkin.u("uAng"), ang, press, 0, 0); gl.uniform4f(pSkin.u("uFeat"), eyes.L[0], eyes.L[1], mouthY, 0);
    gl.uniform4f(pSkin.u("uBrowE"), ang, Math.min(1, W.browInnerUp ?? 0), Math.min(1, Math.max(W.browOuterUpLeft ?? 0, W.browRaise ?? 0)), Math.min(1, Math.max(W.browOuterUpRight ?? 0, W.browRaise ?? 0)));
    gl.uniform4f(pSkin.u("uExpr2"), ex2[0], ex2[1], ex2[2], ex2[3]); gl.uniform2f(pSkin.u("uExpr3"), ex2[4], ex2[5]);
    gl.uniform4f(pSkin.u("uSide1"), side1[0], side1[1], side1[2], side1[3]); gl.uniform4f(pSkin.u("uSide2"), side2[0], side2[1], side2[2], side2[3]); gl.uniform1f(pSkin.u("uLX"), leftX);
    const BS = [[0.2, 1.0, 0], [1.6, 1.0, 0], [0.9, 0.85, 0], [1.0, 1.5, 0], [0.6, 1.0, 1], [1.0, 0.55, 0]][p.brow] ?? [1, 1, 0];
    gl.uniform4f(pSkin.u("uBrowS"), BS[0], BS[1] * (1 + 0.6 * sgn(p.browThick)), sgn(p.browHeight) * 0.0045, BS[2]);
    gl.uniform4f(pSkin.u("uSkinX"), p.blush / 100, p.freckles / 100, sgn(p.stylize), 0); gl.uniform1f(pSkin.u("uSize"), 1 + 0.1 * sgn(p.shoulders));
    gl.uniform3fv(pSkin.u("uSkin"), skin); gl.uniform3fv(pSkin.u("uBrow"), brow); gl.uniform3fv(pSkin.u("uShirt"), hexLin(SHIRT[p.shirt] ?? SHIRT[7]));
    gl.uniform1f(pSkin.u("uAge"), Math.max(0, P.age ?? 0)); gl.uniform3fv(pSkin.u("uHair"), hc); gl.uniform1f(pSkin.u("uHairOn"), hairStyle === "bald" ? 0 : 1);
    gl.uniform4f(pSkin.u("uLip"), lc[0], lc[1], lc[2], lip ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texD); gl.uniform1i(pSkin.u("uDetail"), 0);
    gl.uniform3fv(pSkin.u("uEye"), [eyes.L[0], eyes.L[1], eyes.L[2]]); gl.uniform1f(pSkin.u("uEyeR"), eyes.L[3]); gl.uniform1i(pSkin.u("uDebug"), 0);
    gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, fineIdx.length, gl.UNSIGNED_SHORT, 0);
    gl.useProgram(pEye.p); common(pEye); gl.uniform3fv(pEye.u("uIris"), hexLin(EYES[p.eyeColor] ?? EYES[0])); gl.uniform1f(pEye.u("uIrisS"), 1 + 0.2 * sgn(p.iris));
    const gx = (W.eyeLookX ?? 0) * 0.35, gy = (W.eyeLookY ?? 0) * 0.25; const cy = Math.cos(gx), sy = Math.sin(gx), cp = Math.cos(gy), sp = Math.sin(gy);
    gl.uniformMatrix3fv(pEye.u("uGaze"), false, [cy, 0, sy, -sy * sp, cp, cy * sp, -sy * cp, -sp, cy * cp]);
    gl.bindVertexArray(eyeVao);
    for (const [e, s] of [[eyes.L, 1], [eyes.R, -1]] as [number[], number][]) { gl.uniform3f(pEye.u("uC"), e[0], e[1], e[2] - e[3] * 0.04); gl.uniform1f(pEye.u("uR"), e[3] * 0.985); gl.uniform1f(pEye.u("uSide"), s); gl.drawElements(gl.TRIANGLES, eyeIdx.length, gl.UNSIGNED_SHORT, 0); }
    gl.useProgram(pHair.p); common(pHair); gl.uniform2f(pHair.u("uBlink2"), expr[1], expr[2]); gl.uniform1f(pHair.u("uSq"), ex2[0]); gl.uniform1f(pHair.u("uLong"), ["bob", "long", "waves", "ponytail", "bun"].includes(hairStyle) ? 1 : 0); const sw = swayUpdate(Mh, F.time), swa = SWAY_AMT[hairStyle] ?? 0.1; gl.uniform3f(pHair.u("uSway"), sw[0], sw[1], sw[2]); gl.uniform1f(pHair.u("uSwayAmt"), swa); (window as any).__hairSway = { x: sw[0], y: sw[1], z: sw[2], amt: swa }; gl.uniform2f(pHair.u("uSurp2"), ex2[1], ex2[2]);
    const hi = HIGHLIGHT[p.highlight]; const hil = hi ? hexLin(hi) : [0, 0, 0]; gl.uniform4f(pHair.u("uHi"), hil[0], hil[1], hil[2], hi ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texH); gl.uniform1i(pHair.u("uStr"), 0);
    gl.bindVertexArray(hvao); gl.disable(gl.BLEND);
    // The canvas is premultiplied and transparent: pass 1 writes strand colour by alpha-to-coverage without touching the stored alpha
    // (so soft strand edges never let the page show through as light flecks); pass 2 marks the solid core of each strand opaque.
    const cards = (): void => {
      if (hairCount) { gl.uniform3fv(pHair.u("uHair"), hc); gl.uniform1f(pHair.u("uLash"), 0); gl.drawElements(gl.TRIANGLES, hairCount, gl.UNSIGNED_INT, 0); }
      gl.uniform3fv(pHair.u("uHair"), hc.map((v) => v * 0.25 + 0.003)); gl.uniform1f(pHair.u("uLash"), 1); gl.drawElements(gl.TRIANGLES, lashCount, gl.UNSIGNED_INT, lashStart * 4);
    };
    gl.uniform1f(pHair.u("uSolid"), 0); gl.colorMask(true, true, true, false); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); cards();
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.colorMask(false, false, false, true); gl.depthFunc(gl.LEQUAL); gl.uniform1f(pHair.u("uSolid"), 1);
    const bs = [gl.getParameter(gl.BLEND_SRC_RGB), gl.getParameter(gl.BLEND_DST_RGB), gl.getParameter(gl.BLEND_SRC_ALPHA), gl.getParameter(gl.BLEND_DST_ALPHA), gl.getParameter(gl.BLEND_EQUATION_RGB), gl.getParameter(gl.BLEND_EQUATION_ALPHA)];
    gl.enable(gl.BLEND); gl.blendEquationSeparate(gl.FUNC_ADD, gl.FUNC_ADD); gl.blendFuncSeparate(gl.ONE, gl.ZERO, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); cards();   // alpha "over": stacked strand tips add up like their colour did
    gl.blendFuncSeparate(bs[0], bs[1], bs[2], bs[3]); gl.blendEquationSeparate(bs[4], bs[5]);
    gl.colorMask(true, true, true, true); gl.depthFunc(gl.LESS); gl.enable(gl.BLEND);
    gl.bindTexture(gl.TEXTURE_2D, null); gl.bindVertexArray(null); gl.enable(gl.CULL_FACE);
  }
  return { rebuild, draw, hairTris: () => hairCount / 3, eyeL: (): number[] => eyes.L.slice(), tris: () => fineIdx.length / 3 + hairCount / 3 + lashCount / 3 + eyeIdx.length / 3 * 2 };
}
