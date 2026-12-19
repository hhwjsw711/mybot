import type { AssistState, RGB } from "./engine";
import { PARTS_GLSL } from "./parts";
import { Spring } from "./spring";
import headVertex from "./lumi-head.vert.glsl?raw";
import headFragment from "./lumi-head.frag.glsl?raw";
import glowVertex from "./lumi-glow.vert.glsl?raw";
import glowFragment from "./lumi-glow.frag.glsl?raw";

export const LUMI_SHAPES = ["circle", "square"] as const;
export const LUMI_COLOURS = ["blue", "violet", "coral", "mood"] as const;
export interface LumiOptions {
  shape: typeof LUMI_SHAPES[number];
  colour: typeof LUMI_COLOURS[number];
  glow: boolean;
}
export const LUMI_DEFAULTS: LumiOptions = { shape: "circle", colour: "blue", glow: true };
/** Centre of the floating head in world units, and its radius as a sphere. */
export const LUMI_Y = -0.02;
export const LUMI_RADIUS = 0.5;

/** Accept only known values, so a saved look or a link can never set anything else. */
export function readLumi(value: { shape?: unknown; colour?: unknown; glow?: unknown }): Partial<LumiOptions> {
  const out: Partial<LumiOptions> = {};
  const shape = LUMI_SHAPES.find(s => s === value.shape), colour = LUMI_COLOURS.find(c => c === value.colour);
  if (shape) out.shape = shape;
  if (colour) out.colour = colour;
  if (typeof value.glow === "boolean") out.glow = value.glow;
  return out;
}

interface Tint { core: RGB; rim: RGB; halo: RGB }
const TINTS: Record<Exclude<LumiOptions["colour"], "mood">, Tint> = {
  blue: { core: [.02, .43, 1], rim: [.22, .87, 1], halo: [.10, .62, 1] },
  violet: { core: [.44, .19, 1], rim: [.86, .50, 1], halo: [.62, .34, 1] },
  coral: { core: [1, .27, .25], rim: [1, .70, .57], halo: [1, .44, .36] },
};
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const light = (c: RGB): number => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
// Moods range from near white to navy. Keep the body dark enough for white eyes.
function moodTint(mood: RGB): Tint {
  const blend = mix([.38, .48, .95], mood, .80), grey = light(blend);
  // Lift pale moods to a clear colour, or they turn to mud once darkened.
  const boost = Math.min(7, Math.max(1.2, .74 / Math.max(.05, Math.max(...blend) - Math.min(...blend))));
  const soft = blend.map(v => Math.max(0, Math.min(1, grey + (v - grey) * boost))) as RGB, k = Math.min(1, .50 / Math.max(.01, light(soft)));
  const core: RGB = [soft[0] * k, soft[1] * k, soft[2] * k];
  return { core, rim: mix(core, [1, 1, 1], .52), halo: mix(core, mood, .35) };
}

interface Motion {
  mood: RGB; lift: number; eyeScale: number; squint: number; droop: number; mouth: number;
  state: AssistState | null; asleep: boolean; still: boolean; reduced: boolean;
}
const SPIN = 2 * Math.PI;

/** Everything that moves on its own: shape and colour changes, the entrance, the spin and the jelly wobble. */
export class LumiMotion {
  options: LumiOptions = { ...LUMI_DEFAULTS };
  private square = new Spring(0); private edge = new Spring(1); private enter = new Spring(1);
  private turn = new Spring(0); private turning = false; private squash = new Spring(1);
  private flash = 0; private lift = 0; private time = 0;
  private tint: Tint | null = null;
  private weight = { listening: 0, sweep: 0, typing: 0, waiting: 0, voice: 0, grey: 0 };

  get spinning(): boolean { return this.turning; }
  /** One full turn. A tap during the turn is ignored, so it always ends facing front. */
  spin(reduced: boolean): void {
    this.flash = 1;
    if (reduced || this.turning) return;
    this.turning = true;
    // Wind up a little the other way first.
    this.turn.value = 0; this.turn.velocity = -2.4; this.squash.velocity -= 1.5;
  }
  entrance(reduced: boolean): void {
    this.settle();
    if (reduced) return;
    this.enter.value = 0; this.enter.velocity = 0; this.flash = 1;
  }
  settle(): void {
    this.turning = false; this.turn = new Spring(0); this.enter = new Spring(1); this.squash = new Spring(1);
    this.flash = 0; this.tint = null;
    this.square = new Spring(this.options.shape === "square" ? 1 : 0); this.edge = new Spring(this.options.glow ? 1 : 0);
  }
  step(dt: number, m: Motion): void {
    if (dt <= 0) return;
    this.time += dt;
    const { options } = this, ease = (rate: number): number => 1 - Math.exp(-dt * rate);
    this.square.step(options.shape === "square" ? 1 : 0, dt, 9, m.reduced ? 1 : .62);
    this.edge.step(options.glow ? 1 : 0, dt, 9);
    this.enter.step(1, dt, 7.2, .58);
    if (this.turning) {
      this.turn.step(SPIN, dt, 6.6, .68);
      if (Math.abs(this.turn.value - SPIN) < .004 && Math.abs(this.turn.velocity) < .05) { this.turn = new Spring(0); this.turning = false; }
    }
    const want = options.colour === "mood" ? moodTint(m.mood) : TINTS[options.colour], k = ease(9);
    const from = this.tint ?? want;
    this.tint = { core: mix(from.core, want.core, k), rim: mix(from.rim, want.rim, k), halo: mix(from.halo, want.halo, k) };
    // Rising stretches the head, landing squashes it. Expressions lean on the same spring.
    const speed = (m.lift - this.lift) / dt; this.lift = m.lift;
    const breath = m.still || m.reduced ? 0 : .010 * Math.sin(this.time * 1.5 + .8);
    const pose = 1 + .34 * (m.eyeScale - 1) - .075 * m.squint - .07 * m.droop + .06 * m.mouth - (m.asleep ? .07 : 0);
    this.squash.step(Math.max(.82, Math.min(1.2, pose + breath + (m.reduced ? 0 : .24 * speed))), dt, 17, m.reduced ? 1 : .42);
    this.flash *= Math.exp(-dt * 2.6);
    const w = this.weight, to = (key: keyof typeof w, v: number, rate = 7): void => { w[key] += (v - w[key]) * ease(rate); };
    to("listening", m.state === "listening" ? 1 : 0);
    to("sweep", m.state === "loading" ? 1 : m.state === "waiting" ? .55 : 0);
    to("typing", m.state === "typing" ? 1 : 0, 12);
    to("waiting", m.state === "waiting" ? 1 : 0, 12);
    to("voice", m.mouth, 16);
    to("grey", m.state === "offline" ? .62 : m.asleep ? .25 : 0, 4);
  }
  /** held: a fixed test pose, with no motion of its own. */
  frame(m: Pick<Motion, "still" | "reduced">, held: boolean) {
    const t = this.time, idle = held || m.still || m.reduced ? 0 : 1;
    const e = held ? 1 : this.enter.value, turn = held ? 0 : this.turn.value, s = held ? 1 : Math.max(.7, Math.min(1.35, this.squash.value));
    const square = Math.max(0, Math.min(1.08, this.square.value)), size = Math.max(.02, e);
    const wide = size / Math.sqrt(s);
    return {
      power: 2 + 3.4 * square, radius: LUMI_RADIUS - .075 * square,
      squash: [wide, size * s, wide],
      yaw: turn - 2.6 * (1 - e), tip: .26 * Math.sin(turn / 2), roll: .022 * idle * Math.sin(t * .83),
      y: idle * .020 * Math.sin(t * 1.5) - .55 * (1 - e),
      edge: Math.max(0, this.edge.value), flash: this.flash,
      tint: this.tint ?? (this.options.colour === "mood" ? moodTint([.6, .7, .9]) : TINTS[this.options.colour]), ...this.weight,
    };
  }
  /** Test hook. */
  state() {
    return { ...this.options, square: this.square.value, edge: this.edge.value, enter: this.enter.value, spin: this.turn.value, spinning: this.turning, squash: this.squash.value };
  }
}

interface Program {
  use(): void;
  f(name: string, value: number): void;
  m4(name: string, value: Float32Array): void;
  v3(name: string, value: ArrayLike<number>): void;
  v4(name: string, x: number, y: number, z: number, w: number): void;
}
interface Frame {
  vp: Float32Array; rigid: Float32Array; eye: number[]; right: number[]; up: number[]; time: number;
  look: ReturnType<LumiMotion["frame"]>;
  blink: number[]; gaze: number[]; eyeSize: number[]; lids: number[]; face: number[]; mouth: number[];
  tint: number[]; orb: number[]; ring: number[]; ringAngle: number; eyes: number; dim: number; glow: number;
  parts: number; mask: boolean;
}

// Six subdivided faces pushed onto a sphere. Triangles stay even across the rounded cube too.
function ball(n: number) {
  const points: number[] = [], indices: number[] = [];
  for (let face = 0; face < 6; face++) {
    const start = points.length / 3, axis = face >> 1, sign = face & 1 ? -1 : 1;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const p = [0, 0, 0];
      p[axis] = sign;
      p[(axis + 1) % 3] = Math.tan((i / n - .5) * Math.PI / 2) * sign;
      p[(axis + 2) % 3] = Math.tan((j / n - .5) * Math.PI / 2);
      const length = Math.hypot(...p);
      points.push(p[0] / length, p[1] / length, p[2] / length);
      if (i === n || j === n) continue;
      const a = start + i * (n + 1) + j, b = a + n + 1;
      indices.push(a, b, b + 1, a, b + 1, a + 1);
    }
  }
  return { points: new Float32Array(points), indices: new Uint16Array(indices) };
}

export function createLumi(gl: WebGL2RenderingContext, compile: (vs: string, fs: string) => Program) {
  const insert = (source: string): string => source.replace("#include <parts>", PARTS_GLSL);
  const head = compile(headVertex, insert(headFragment)), glow = compile(glowVertex, insert(glowFragment));
  const mesh = ball(40), vao = gl.createVertexArray(), empty = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, mesh.points, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return (f: Frame): void => {
    const { look, rigid: m } = f, quad = (p: Program, name: string, v: number[]): void => p.v4(name, v[0], v[1], v[2], v[3]);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CCW);
    if (look.edge > .004 && !f.mask) {
      // Put the camera in the head's own space. The glow measures how closely each view ray passes the surface there.
      const at = [f.eye[0] - m[12], f.eye[1] - m[13], f.eye[2] - m[14]];
      const local = [0, 1, 2].map(i => (m[i * 4] * at[0] + m[i * 4 + 1] * at[1] + m[i * 4 + 2] * at[2]) / look.squash[i]);
      glow.use();
      glow.m4("uVP", f.vp); glow.m4("uRigid", m); glow.v3("uSquash", look.squash);
      glow.v3("uRight", f.right); glow.v3("uUp", f.up); glow.v3("uLocalEye", local);
      glow.v4("uShape", look.power, look.radius, look.edge, f.time);
      glow.v4("uPulse", look.listening, look.sweep, f.ringAngle, look.voice);
      glow.v3("uHalo", look.tint.halo); quad(glow, "uTint", f.tint);
      glow.v4("uLevel", f.glow, f.dim, look.grey, look.flash); glow.f("uParts", f.parts);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);
    }
    head.use();
    head.m4("uVP", f.vp); head.m4("uRigid", m); head.v3("uSquash", look.squash); head.v3("uCam", f.eye);
    head.v4("uShape", look.power, look.radius, look.edge, f.time);
    head.v3("uCore", look.tint.core); head.v3("uRim", look.tint.rim);
    quad(head, "uBlink", f.blink); quad(head, "uGaze", f.gaze); quad(head, "uSize", f.eyeSize); quad(head, "uLids", f.lids);
    quad(head, "uFace", f.face); quad(head, "uMouth", f.mouth); quad(head, "uTint", f.tint); quad(head, "uOrb", f.orb); quad(head, "uRing", f.ring);
    head.v4("uLevel", f.eyes, f.dim, look.grey, f.ringAngle); head.f("uTyping", look.typing); head.f("uWaiting", look.waiting);
    head.f("uFlash", look.flash); head.f("uMask", f.mask ? 1 : 0); head.f("uParts", f.parts);
    gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.CULL_FACE);
  };
}
