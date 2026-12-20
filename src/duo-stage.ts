// Duo view renderer: draws the avatar once per pane of glass, each through its own off-axis projection, plus the
// hologram stage (floor light, contact shadow, fold glow and reflection). The engine hands over its own draw call, so
// every style, mood, emote and lip movement arrives here without knowing about it.
import { GLASS_GAP, place, project, REST_EYE, stage, viewerLook, clamp } from "./duo-math";
import type { Eye, Frustum, Layout, M4, SceneOut, Stand, V3 } from "./duo-math";
import { SILA_FLOOR } from "./sila";
import { unitPx } from "./visi/attention";

export interface Lens { vp: M4; eye: number[]; right: number[]; up: number[] }
type Draw = (lens: Lens) => void;

const BUST: Stand = { base: -1.72, height: 2.36, width: 2.1 };
// Lumi has no body and floats. Baymax is the one figure with feet, so he stands at full height.
const STANDS: Partial<Record<string, Stand>> = {
  lumi: { base: -1, height: 1.82, width: 1.8 },
  // Sila brings its own floor, which has to lie exactly on the lower screen.
  sila: { base: SILA_FLOOR, height: 2.45, width: 2.2 },
  baymax: { base: -6.69, height: 7.5, width: 5.6 },
};

const QUAD = `#version 300 es
precision highp float;
uniform mat4 uVP; uniform vec3 uO, uX, uY; out vec3 vW; out vec2 vT;
void main(){ vT = vec2(gl_VertexID & 1, gl_VertexID >> 1); vW = uO + uX * vT.x + uY * vT.y; gl_Position = uVP * vec4(vW, 1.0); }`;
// Light on the glass: a pool under the avatar, the contact shadow inside it, and a soft line where the halves meet.
const LIGHT = `#version 300 es
precision highp float;
in vec3 vW; in vec2 vT; out vec4 o; uniform vec3 uSpot, uBase, uWall; uniform float uSize, uFold, uIsWall, uFeet;
float noise(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec3 d = (vW - uSpot) / uSize; vec3 c = uBase;
  // Unroll the wall onto the floor's own ruler, so light and shadow carry on up it without a step at the fold.
  float along = uIsWall > 0.5 ? dot(vW - vec3(0.0, uSpot.y, 0.0), uWall) / uSize : 0.0;
  float back = uIsWall > 0.5 ? along + uSpot.z / uSize : d.z;
  float r = length(vec2(d.x, back));
  c += vec3(0.105, 0.112, 0.125) * exp(-r * r * 0.75) * exp(-along * 0.9);
  float fold = uIsWall > 0.5 ? along : abs(vW.z) / uSize;
  c += uFold * vec3(0.17, 0.18, 0.2) * (0.75 * exp(-fold * 26.0) + 0.3 * exp(-fold * 5.0)) * exp(-d.x * d.x * 0.35);
  float s = length(vec2(d.x / (1.1 * uFeet), back / (0.5 * uFeet)));
  c *= 1.0 - 0.82 * exp(-s * s * 1.6);
  o = vec4(c + (noise(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`;
const PICTURE = `#version 300 es
precision highp float;
in vec3 vW; in vec2 vT; out vec4 o; uniform sampler2D uTex; uniform float uMirror, uGain, uSize; uniform vec3 uSpot;
void main(){
  vec4 c = texture(uTex, uMirror > 0.5 ? vec2(1.0 - vT.x, vT.y) : vT);
  float fade = uMirror > 0.5 ? uGain * exp(-length((vW - uSpot).xz) / uSize * 1.1) : smoothstep(0.0, 0.16, vT.y);   // the picture has no feet, so it fades into the floor
  o = c * fade;
}`;

interface Target { fb: WebGLFramebuffer; tex: WebGLTexture; depth: WebGLRenderbuffer; w: number; h: number }

export interface DuoReadout { layout: Layout; angle: number; fold: number; eye: V3; panes: { id: string; frustum: Frustum }[] }

export class DuoView {
  /** Duo view is on and the stage is drawn through the viewer's eye. */
  active = false;
  rise = 0;
  size = 100;
  private lift = 0;

  sharePlacement(params: URLSearchParams): void {
    if (this.rise) params.set("duoY", String(this.rise)); else params.delete("duoY");
    if (this.size !== 100) params.set("duoSize", String(this.size)); else params.delete("duoSize");
  }
  layout: Layout = "window";
  angle = 105;
  /** Fold position in CSS px from the top of the canvas. null means the middle. */
  fold: number | null = null;
  hologram = true;
  /** Where the viewer's eye should be, and where it is this frame. */
  aim: Eye = { ...REST_EYE };
  eye: Eye = { ...REST_EYE };
  /** Snap instead of gliding (reduced motion). */
  still = false;
  /** Seconds the eye takes to cover most of a move. Camera input is already filtered, so it needs very little. */
  glide = .12;
  onDrag: ((dx: number, dy: number) => void) | null = null;
  onHover: ((x: number, y: number) => void) | null = null;
  onDolly: ((factor: number) => void) | null = null;
  look: [number, number] = [0, 0];
  readout: DuoReadout | null = null;
  private scene: SceneOut | null = null;
  private stand = BUST;
  private width = 1; private height = 1;
  private light?: WebGLProgram; private picture?: WebGLProgram;
  private targets = new Map<string, Target>();
  private locs = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();

  constructor(private gl: WebGL2RenderingContext) {}

  step(style: string, width: number, height: number, region: { top: number; bottom: number } | null, right: number, dt: number): void {
    const k = this.still ? 1 : 1 - Math.exp(-dt / this.glide);
    for (const key of ["x", "y", "z"] as const) this.eye[key] += (this.aim[key] - this.eye[key]) * k;
    this.stand = STANDS[style] ?? BUST; this.width = width; this.height = height;
    this.scene = stage({
      layout: this.layout, stand: this.stand, scale: this.size / 100, width, height, fold: this.fold ?? height / 2, angle: this.angle, eye: this.eye,
      region: { top: region?.top ?? Math.min(60, height * .12), bottom: region?.bottom ?? height - Math.min(110, height * .2), right },
    });
    // Lower a folded avatar toward the viewer along the desk so it never sinks through the floor.
    const offset = this.rise / 100 * Math.min(width, height) * this.scene.unitPerPx;
    this.lift = this.layout === "laptop" ? Math.max(0, offset) : offset;
    if (this.layout === "laptop" && offset < 0) this.scene.spot[2] -= offset;
    // A glance at the viewer, not a stare. Moods and gestures are added on top of this in the engine.
    this.look = viewerLook(this.scene.eye, [this.scene.spot[0], this.lift, this.scene.spot[2]], this.layout === "laptop" ? .42 : .5);
  }
  private planes(): [number, number] { const d = this.scene!.distance; return [d * .12, d * 6]; }
  /** A point on the avatar as a canvas position in CSS px. */
  locate(x: number, y: number, z: number): [number, number] {
    const s = this.scene!, pane = s.panes[0], [near, far] = this.planes();
    return place(pane, project(pane, s.eye, near, far).vp, [x + s.spot[0], y + this.lift, z + s.spot[2]]);
  }

  /** `size` is the buffer being drawn into. `visi` is set for the one style that is a flat picture, not a model. */
  draw(o: { buffer: WebGLFramebuffer | null; w: number; h: number; avatar: Draw; visi?: (w: number, h: number, frame: Float32Array) => void; clear: readonly number[] | null; room?: boolean }): void {
    const gl = this.gl, s = this.scene!, [near, far] = this.planes(), sx = o.w / this.width, sy = o.h / this.height;
    const size = this.stand.height / 2.36, ground = this.stand.base;
    // A style with its own room already draws the floor light and the reflection.
    const hologram = this.hologram && !o.room;
    // The avatar's own origin moves to its spot by sliding the world the other way.
    const lens = (vp: M4, eye: V3): Lens => {
      const at = new Float32Array(vp);
      for (let i = 0; i < 4; i++) at[12 + i] += vp[i] * s.spot[0] + vp[4 + i] * this.lift + vp[8 + i] * s.spot[2];
      const e: V3 = [eye[0] - s.spot[0], eye[1] - this.lift, eye[2] - s.spot[2]], l = Math.hypot(e[0], e[1], e[2]) || 1, f = e.map(v => v / l);
      const flat = Math.hypot(f[0], f[2]) || 1, right = [f[2] / flat, 0, -f[0] / flat];
      return { vp: at, eye: e, right, up: [f[1] * right[2], f[2] * right[0] - f[0] * right[2], -f[1] * right[0]] };
    };
    let card: Target | null = null;
    if (o.visi) {
      const px = Math.min(1024, Math.round(Math.max(o.w, o.h) * .8));
      card = this.target("card", px, px);
      this.begin(card);
      const frame = new Float32Array(16);
      // Visi measures itself against the canvas. Undo that so it always fills the card the same way.
      frame[0] = px * CARD.unit / (unitPx({ width: this.width, height: this.height }) * px / this.width);
      frame[13] = CARD.lift;
      o.visi(px, px, frame);
      gl.disable(gl.DEPTH_TEST);
    }
    const figure = (L: Lens): void => {
      if (!card) { o.avatar(L); return; }
      // Turn the card to the viewer around its own upright, as a standing picture would be.
      const w = CARD.size, r = L.right;
      this.quad(this.picture ??= this.build(QUAD, PICTURE), L.vp, [-r[0] * w / 2, ground, -r[2] * w / 2], [r[0] * w, 0, r[2] * w], [0, w, 0], { uMirror: 0 }, card.tex);
    };
    const floor = s.panes[s.panes.length - 1];
    let mirror: Target | null = null;
    if (hologram) {
      // The reflection is the avatar seen from under the floor. Flipping it sideways keeps every triangle's winding, so
      // the shaders see an ordinary front face. The flip is undone when it lands on the glass.
      mirror = this.target("mirror", Math.max(2, Math.round(floor.w * sx * .5)), Math.max(2, Math.round(floor.h * sy * .5)));
      const { vp } = project(floor, s.eye, near, far), under = new Float32Array(vp);
      for (let i = 0; i < 4; i++) { under[4 + i] = -vp[4 + i]; under[12 + i] = vp[12 + i] + 2 * ground * vp[4 + i]; }
      for (let c = 0; c < 4; c++) under[c * 4] = -under[c * 4];
      this.begin(mirror);
      figure(lens(under, [s.eye[0], 2 * ground - s.eye[1], s.eye[2]]));
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, o.buffer);
    const bg = this.hologram ? [BLACK[0], BLACK[1], BLACK[2], 1] : o.clear ? [...o.clear, 1] : [0, 0, 0, 0];
    gl.viewport(0, 0, o.w, o.h); gl.clearColor(bg[0], bg[1], bg[2], bg[3]); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.SCISSOR_TEST);
    const shown: DuoReadout["panes"] = [];
    for (const pane of s.panes) {
      // Round both edges the same way on each side of the fold, so no row is drawn twice or missed.
      const y0 = o.h - Math.round((pane.y + pane.h) * sy), y1 = o.h - Math.round(pane.y * sy), w = Math.round(pane.w * sx);
      gl.viewport(0, y0, w, y1 - y0); gl.scissor(0, y0, w, y1 - y0);
      const { vp, frustum } = project(pane, s.eye, near, far);
      shown.push({ id: pane.id, frustum });
      if (hologram) {
        const wall = pane.id === "wall", halfW = pane.w * s.unitPerPx / 2;
        const corner: V3 = pane.id === "window" ? [-9 * size, ground, 2 * size] : pane.pa;
        const across: V3 = pane.id === "window" ? [18 * size, 0, 0] : [2 * halfW, 0, 0];
        const away: V3 = pane.id === "window" ? [0, 0, -16 * size] : [0, pane.pc[1] - pane.pa[1], pane.pc[2] - pane.pa[2]];
        gl.disable(gl.DEPTH_TEST);
        this.quad(this.light ??= this.build(QUAD, LIGHT), vp, corner, across, away,
          { uSpot: s.spot, uBase: BLACK, uWall: s.wall, uSize: size, uFold: pane.id === "window" ? 0 : 1, uIsWall: wall ? 1 : 0, uFeet: this.stand === BUST ? .75 : .6 });
        if (!wall && mirror) this.reflect(pane, vp, mirror.tex, s, size);
      }
      figure(lens(vp, s.eye));
    }
    gl.disable(gl.SCISSOR_TEST); gl.viewport(0, 0, o.w, o.h);
    this.readout = { layout: this.layout, angle: this.angle, fold: s.panes.length > 1 ? s.panes[1].y : 0, eye: s.eye, panes: shown };
  }
  private reflect(pane: SceneOut["panes"][number], vp: M4, tex: WebGLTexture, s: SceneOut, size: number): void {
    // Exactly the pane, so texture pixels and screen pixels line up.
    const p = this.picture ??= this.build(QUAD, PICTURE), across: V3 = [pane.pb[0] - pane.pa[0], 0, 0];
    this.quad(p, vp, pane.pa, across, [0, pane.pc[1] - pane.pa[1], pane.pc[2] - pane.pa[2]], { uMirror: 1, uGain: .4, uSize: size, uSpot: s.spot }, tex);
  }
  private build(vs: string, fs: string): WebGLProgram {
    const gl = this.gl, p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const sh = gl.createShader(type)!; gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error("duo shader: " + gl.getShaderInfoLog(sh));
      gl.attachShader(p, sh); gl.deleteShader(sh);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("duo link: " + gl.getProgramInfoLog(p));
    this.locs.set(p, new Map());
    return p;
  }
  private quad(p: WebGLProgram, vp: M4, o: V3, x: V3, y: V3, values: Record<string, number | ArrayLike<number>>, tex?: WebGLTexture): void {
    const gl = this.gl, at = this.locs.get(p)!;
    const loc = (n: string): WebGLUniformLocation | null => { if (!at.has(n)) at.set(n, gl.getUniformLocation(p, n)); return at.get(n)!; };
    gl.useProgram(p); gl.bindVertexArray(null); gl.disable(gl.CULL_FACE);
    gl.uniformMatrix4fv(loc("uVP"), false, vp);
    for (const [n, v] of [["uO", o], ["uX", x], ["uY", y]] as const) gl.uniform3fv(loc(n), v);
    for (const [n, v] of Object.entries(values)) typeof v === "number" ? gl.uniform1f(loc(n), v) : gl.uniform3f(loc(n), v[0], v[1], v[2]);
    if (tex) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(loc("uTex"), 0); }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (tex) gl.bindTexture(gl.TEXTURE_2D, null);
  }
  private begin(t: Target): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, t.w, t.h);
    gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }
  private target(name: string, w: number, h: number): Target {
    const gl = this.gl, old = this.targets.get(name);
    if (old && old.w === w && old.h === h) return old;
    if (old) this.drop(old);
    const tex = gl.createTexture()!, fb = gl.createFramebuffer()!, depth = gl.createRenderbuffer()!;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    const made = { fb, tex, depth, w, h };
    this.targets.set(name, made);
    return made;
  }
  private drop(t: Target): void { const gl = this.gl; gl.deleteFramebuffer(t.fb); gl.deleteTexture(t.tex); gl.deleteRenderbuffer(t.depth); }
  /** Give the extra textures back when Duo view closes. */
  release(): void { for (const t of this.targets.values()) this.drop(t); this.targets.clear(); this.readout = null; }
}
const BLACK: V3 = [.022, .024, .029];
/** Visi's standing card: its side in avatar units, and how much of it one Visi unit covers. */
const CARD = { size: 2.6, unit: 1.15, lift: .14 };
export const dollyEye = (z: number, factor: number): number => clamp(z * factor, .55, 1.7);
export { GLASS_GAP };
