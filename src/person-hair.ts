// Combed guides for loose hair. Design in millimetres, then fit the same
// curves to each morphed skull. Every ribbon retains its own root and UVs.
type Point = number[];
export type HairCard = (points: Point[], sides: Point[], widths: number[], seed: number, layer: number) => void;
type Cut = "bob" | "long" | "waves" | "shag" | "swept";
const { sin, cos, PI } = Math;
function ease(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Centred differences keep the tangent continuous through every control point.
function spline(path: Point[], steps: number): Point[] {
  const points: Point[] = [];
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[Math.max(0, i - 1)], b = path[i], c = path[i + 1], d = path[Math.min(path.length - 1, i + 2)];
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      points.push(b.map((v, k) => v + 0.5 * t * (c[k] - a[k] +
        t * (2*a[k] - 5*v + 4*c[k] - d[k] + t * (3*(v - c[k]) + d[k] - a[k])))));
    }
  }
  points.push(path[path.length - 1]);
  return points;
}

export function looseHair(cut: Cut, skull: Float32Array, random: () => number, emit: HairCard): void {
  let top = 0, temple = 0, brow = 0;
  for (let i = 0; i < skull.length; i += 3) {
    const x = Math.abs(skull[i]), y = skull[i + 1], z = skull[i + 2];
    top = Math.max(top, y);
    if (y > 0.042 && y < 0.086) {
      temple = Math.max(temple, x);
      brow = Math.max(brow, z);
    }
  }
  const sx = temple / 75, sy = top / 150, sz = brow / 98;
  const jitter = () => random() - 0.5;
  const shag = cut === "shag", swept = cut === "swept";
  const bob = cut === "bob" || shag || swept, wave = cut === "waves" || swept;
  // Neighbours share a bend, then separate slightly along the length.
  function ribbon(path: Point[], width: number, layer: number, angle: number, phase: number, pair: number, fringe = false) {
    const points = spline(path, wave && !fringe ? 4 : 3);
    const drift = random()*2*PI, wisp = width < 2;
    const sides: Point[] = [], widths: number[] = [];
    const lateral = (swept ? 13.2 : wave ? 11.8 : shag ? 7 : bob ? 3.5 : 6.3)*(1+0.32*sin(phase*2));
    // Two neighbouring ribbons share a smaller turn within the lock.
    // Keep their roots still and let the individual tips separate.
    const twist = phase*1.93 + pair*2.4;
    const spread = (fringe ? 1.7 : bob ? 3.5 : 4.8) * layer;
    for (let k = 0; k < points.length; k++) {
      const p = points[k], t = k / (points.length - 1);
      const fall = swept ? ease(.34, .65, t) : ease(0.17, 0.61, t);
      const turn = (swept ? 13.6 : wave ? 19.7 : 9)*t + phase + 1.35*sin(phase)*t;
      const curl = fringe ? 0 : fall*lateral*(sin(turn)+0.11*sin(turn*2+phase));
      const arc = spread*fall*(.42+.58*t);
      const bend = arc*sin(10*t+twist) + sin(8*t + drift) * t * (wisp ? 5 : shag ? 3.2 : fringe ? 0.68 : 1.8);
      const depth = fringe ? 0 : fall*(wave ? 6 : 2.9)*cos(turn+0.5) + .65*arc*cos(10*t+twist);
      p[0] = (p[0] + (curl + bend)*cos(angle) + depth*sin(angle)) * sx;
      p[1] *= sy;
      p[2] = (p[2] - (curl + bend)*sin(angle) + depth*cos(angle)) * sz;
      const taper = ease(fringe ? 0.39 : (bob ? 0.76 : 0.87)-0.09*layer, 1, t);
      widths.push(width * 0.001 * (0.61 + 0.39 * ease(0, 0.27, t)) * (1 - taper * (fringe || layer > 0.6 ? 0.95 : 0.59)));
    }
    for (let k = 0; k < points.length; k++) {
      const [x,y,z] = points[k], a = points[Math.max(0,k-1)], b = points[Math.min(points.length-1,k+1)];
      const dx = b[0]-a[0], dy = b[1]-a[1], dz = b[2]-a[2];
      // Surface-aligned ribbons at the crown turn into a curtain down the neck.
      const ny = Math.max(0, y - 0.044) * 0.68;
      const axis = [ny*dz-z*dy, z*dx-x*dz, x*dy-ny*dx];
      const prev = sides[k-1];
      const flip = prev && axis[0]*prev[0]+axis[1]*prev[1]+axis[2]*prev[2] < 0;
      const scale = (flip ? -1 : 1) / (Math.hypot(...axis) || 1);
      sides.push(axis.map(v => v * scale));
    }
    // Narrow the wide inner ribbons over the last few centimetres.
    // Retain more weight at the nape than beside the face.
    if (!fringe && layer < .6) {
      const front = 1 - ease(1.34, 2.52, Math.abs(angle));
      const range = (layer ? 28 : 21) + 10*front + 6*sin(drift);
      const narrow = .52 + .34*front + .08*cos(phase+drift);
      let mm = 0;
      for (let k = points.length-1; k > 0 && mm < range; k--) {
        widths[k] *= 1 - narrow*(1-ease(0,range,mm));
        const [x,y,z] = points[k], [a,b,c] = points[k-1];
        mm += 1000*Math.hypot(x-a,y-b,z-c);
      }
    }
    emit(points, sides, widths, random(), layer);
  }

  for (const sign of [-1,1]) {
    // Overlapping foundations follow the skull. In the outer layers, a
    // family of narrower strands gathers and turns around each guide.
    for (let layer = 0; layer < 4; layer++) {
      const groups = [26, 23, 24, 32][layer], pieces = [5, 6, 6, 1][layer];
      const base = swept ? 0.83 : bob ? 0.68 : 0.73;
      for (let g = 0; g < groups; g++) {
        const mid = (g+0.5 + 0.24*jitter())/groups;
        const center = base + (PI + 0.067 - base)*mid;
        const phase = (swept ? 3.1 : 4.8)*center*sign + (swept ? .38 : .7)*layer + (layer === 0 ? 0.3 : 1.75)*jitter();
        const crest = sin(phase*2.1);
        const arch = (swept ? [0,4,7,9] : [0, 5.8, 10.1, 11.6])[layer] + 1.9*crest + jitter()*2.8;
        const cutOffset = (bob ? 7 : 29)*jitter() + (bob ? 3.8 : 12)*sin(phase*1.7);
        for (let i = 0; i < pieces; i++) {
          const f = ((i+random())/pieces-0.5);
          const a = center + (PI-base)*f/groups;
          const u = sin(a)*sign, v = cos(a);
          const bundle = (layer ? 0.59 : 0.17)*(center-a);
          const angle = a + bundle + (layer ? 0.045 : 0.019)*sin(phase);
          const x = sin(angle)*sign, back = cos(angle);
          const lift = arch - f*f*8 + 1.7*jitter();
          const temple = sign*(1-ease(base,1.15,a))*5.5;
          const part = (swept ? 16 : -6) + 2*sin(2*a) + jitter()*3 - sign*2;
          const z = 79*v, rootY = 151 + lift*0.46 - z*z*0.0047 + jitter()*1.1;
          const path = [
            [part, rootY, z],
            [part*0.87+u*29, rootY+2+lift*0.16+(swept && sign<0 ? 6 : 0), z*1.13],
            [part*0.35+u*(55+lift*0.6), 129-8*v*v+lift*0.70, v*(89+lift*0.72)],
            [u*(74+lift), 92+lift*0.4, v*(102+lift)],
            [u*(84+lift)+temple, 47, v*(105+lift)],
            [x*(87+lift)+temple, 6+4*crest, back*(107+lift)-1],
          ];
          if (bob) {
            // Graduated at the nape, with longer sections framing the jaw.
            const cutY = swept ? -77-21*ease(.85,2.1,center) : -98 + 31*ease(0.71,2.92,center);
            const end = cutY + cutOffset + 12*jitter() + 2.7*layer + (shag ? 19*jitter()+6*layer : 0);
            const tuck = (swept ? -3 : shag ? 6 : 15) + 3.4*crest + 4*jitter();
            path.push([x*(86+lift)+temple, -28+7*crest, back*(106+lift)-1],
              [x*(82+lift), end+20, back*(99+lift)+2],
              [x*(79+lift-tuck), end, back*(97+lift-tuck)+2]);
          } else {
            const fore = center < 1.43;
            const h = (wave ? -257 : -278) + cutOffset + 17*jitter() + 4*layer + (fore ? 34*ease(1.21,0.66,center) : 25*sin(center));
            const endZ = fore ? 57 + lift + 14*v : -110 - lift + 18*x*x;
            const out = x*(88+lift), flick = sign*(5+9*crest);
            const chest = fore ? sign*(44 + 66*ease(0.68,1.48,angle) + lift) : out*1.08;
            path.push([out, -42+10*crest, back*(106+lift)+0.18*(endZ-back*108)],
              [out*1.04, -91+12*crest, endZ*0.7+back*14],
              [(out+chest)*0.53+flick*0.55, -143+10*crest, endZ],
              [chest+flick, (h-143)*0.5, endZ+6*sin(phase)],
              [chest*0.98+flick*0.48, h, endZ-4+6*crest]);
          }
          ribbon(path, [15.7,11.2,7.6,0.68][layer]*(1+0.28*jitter()), [0,0.45,0.87,1.2][layer], a*sign, phase, Math.floor(i/2));
        }
      }
    }

    // A broken, side-swept fringe on the bob. Longer cuts part above the
    // brow and curve back toward the ear, with shorter wisps at the temples.
    for (let g = 0; g < 15; g++) {
      const mid = (g+0.5)/15, phase = 13*mid+sign;
      const length = bob ? ease(0.58,1,mid) : mid;
      const depth = 3+3*sin(phase*1.7)+4*jitter();
      const endY = (shag ? 66 : bob ? 51 : 8) - (shag ? 88 : bob ? 53 : 69)*length + (shag ? 10 : bob ? 6 : 15)*sin(phase) + 7*jitter();
      for (let i = 0; i < 7; i++) {
        const f = (g+(i+random())/7)/15;
        const wisp = i === 6 || (swept && g === 14 && i > 2), inner = i < 3;
        const h = (inner ? -1 : depth)+1.5*jitter()+(wisp ? 2 : 0);
        const end = endY + (shag ? 22 : bob ? 13 : 21)*jitter() + (wisp ? -5 : inner ? 5 : 0);
        const origin = (swept ? 19 : -6)+sign*f*9, drift = (inner ? 0.8 : shag ? 7 : 3)*sin(phase)+2.2*jitter();
        const x = bob ? -1+sign*(65*(0.43*mid+0.57*f)+drift) : -3+sign*(61+14*f);
        const at = (t: number) => origin+(x-origin)*t+(drift-4)*sin(PI*t);
        const path = [[origin,148,32+random()*23]];
        if (swept) {
          // Lift away from the deep part, then wrap the long side over the temple.
          const sweep = sign < 0, rise = sweep ? 4 : 1;
          path.push([origin+sign*9,135+h*.34+rise,67-f*17],
            [sweep ? 13-f*42 : 28+f*22,102+rise+h*.4+f*17,98+h-28*f],
            [sweep ? -27-f*35 : 52+f*20,65+rise+h*.48+31*f,101+h-33*f],
            [sign*(66+f*15),49+39*f,93+h-29*f],
            [sign*(83+drift),34+10*f,74+h-36*f],
            [sign*(74+drift),-12+20*f,67+h-25*f],
            [sign*(91+drift),-51+24*f,57+h-42*f],
            [sign*(82+drift),-77+34*f+8*jitter(),43+h-33*f]);
        } else if (bob) {
          // The underside of the fringe overlaps the temple. Let the
          // outer fibres split away without opening a stripe of bare skin.
          const tuck = sign*ease(.71,1,mid)*(inner ? 13 : 4);
          path.push([at(0.15),140+.69*h,65], [at(0.38)+.66*tuck,127+h,89-7*f],
            [at(0.58)+tuck,100,101+h-0.004*x*x],
            [at(0.75)+tuck,78-17*length,105+h-0.005*x*x],
            [at(0.91)+.53*tuck,(end+74-16*length)*0.5,104+h-0.006*x*x],
            [x,end,99+h-0.007*x*x]);
        } else {
          const part = -6+sign*(f*5+2*jitter());
          path.push([part+sign*4,142+h,68-f*19],
            [part+sign*(6+f*12),110+h+f*15,94+h-12*f],
            [part+sign*(20+f*20),83+f*24,100+h-22*f],
            [at(0.89),61+f*15,90+h-34*f],
            [x+sign*6,27,84+h-36*f],
            [x+sign*(3+drift),end,79+h-23*f]);
        }
        const width = shag ? (inner ? 5.6 : 3.1) : bob ? (inner ? 8.4 : 4.8) : 9;
        ribbon(path,wisp ? 0.72 : width,wisp ? 1.15 : (inner ? 0.32 : 0.85),sign*mid*0.6,phase,Math.floor(i/2),true);
      }
    }
  }
}

// Coarse local density of the actual ribbons, built only when the hairstyle
// changes. Sampling above the skin softens shadows as locks leave the face.
export function hairShade() {
  const size = 32, plane = size*size, scale = 80;
  const grid = new Float32Array(plane*size);
  const mark = (path: Point[], widths: number[]) => {
    for (let i = 1; i < path.length; i++) {
      const a = path[i-1], b = path[i];
      const x = Math.round((a[0]+b[0])*scale/2)+16;
      const y = Math.round((a[1]+b[1])*scale/2)+16;
      const z = Math.round((a[2]+b[2])*scale/2)+16;
      if (x<1 || x>=31 || y<1 || y>=31 || z<1 || z>=31) continue;
      const area = widths[i] * Math.hypot(b[0]-a[0], b[1]-a[1], b[2]-a[2]) * scale*scale;
      grid[x+y*size+z*plane] += area;
    }
  };
  function bake(points: Float32Array, normals: Float32Array, zones: Float32Array) {
    const temp = new Float32Array(grid.length);
    for (const step of [1,size,plane]) {
      temp.fill(0);
      for (let i=2*step; i<grid.length-2*step; i++) {
        const coord = Math.floor(i/step)%size;
        if (coord<2 || coord>=size-2) continue;
        temp[i] = (grid[i-2*step]+grid[i+2*step]+4*(grid[i-step]+grid[i+step])+6*grid[i])/16;
      }
      grid.set(temp);
    }
    for (let i=0; i<points.length; i+=3) {
      const x = 16+scale*(points[i]+0.009*normals[i]);
      const y = 16+scale*(points[i+1]+0.009*normals[i+1]+0.006);
      const z = 16+scale*(points[i+2]+0.009*normals[i+2]);
      let density = 0;
      if (x>1 && x<30 && y>1 && y<30 && z>1 && z<30) {
        const base = Math.floor(x) + Math.floor(y)*size + Math.floor(z)*plane;
        for (let j=0; j<8; j++) {
          const dx=j&1, dy=(j>>1)&1, dz=j>>2;
          density += grid[base+dx+dy*size+dz*plane] *
            (1-Math.abs(x%1-dx)) * (1-Math.abs(y%1-dy)) * (1-Math.abs(z%1-dz));
        }
      }
      zones[i*4+10] = density/(density+0.45);
    }
  }
  return { mark, bake };
}

// Head-local angular lag and a small linear pull when the whole body moves.
// Integrate once per frame, including when a recording draws a second view.
export function hairMotion() {
  const state = { bend: [0,0,0], trail: [0,0,0], shift: [0,0,0] };
  const speed = [0,0,0];
  let previous: Point[] | undefined, lastTime = -1, yaw = 0, pitch = 0;
  const dot = (a: Point,b: Point) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  return (matrix: ArrayLike<number>, time: number, view = { yaw: 0, pitch: 0 }) => {
    if (time === lastTime) return state;
    const dt = time-lastTime, old = previous;
    const scale = Math.hypot(matrix[0],matrix[1],matrix[2]) || 1;
    const axis = (i: number) => [matrix[i]/scale,matrix[i+1]/scale,matrix[i+2]/scale];
    const x = axis(0), y = axis(4), z = axis(8), center = axis(12);
    const pan = view.yaw-yaw, tilt = view.pitch-pitch;
    previous = [x,y,z,center];
    lastTime = time;
    yaw = view.yaw;
    pitch = view.pitch;
    // Ignore teleports, time jumps and frame gaps after suspending a tab.
    if (!old || dt<=0 || dt>0.12 || Math.hypot(pan,tilt)>0.65 ||
        dot(old[0],x)+dot(old[1],y)+dot(old[2],z)<2.59) {
      for (const a of [state.bend,state.trail,state.shift,speed]) a.fill(0);
      return state;
    }
    const turn = [
      0.5*(dot(old[2],y)-dot(old[1],z))+0.23*tilt,
      0.5*(dot(old[0],z)-dot(old[2],x))-0.23*pan,
      0.5*(dot(old[1],x)-dot(old[0],y))
    ];
    const delta = old[3].map((v,i) => v-center[i]);
    const steps = Math.ceil(dt*120), h = dt/steps;
    const rate = 0.036/Math.max(dt,0.30*Math.hypot(...turn));
    for (let i=0; i<3; i++) {
      const target = turn[i]*rate;
      const pull = Math.max(-0.006, Math.min(0.006, dot(delta,previous[i])*0.031/dt));
      for (let j=0; j<steps; j++) {
        speed[i] += (400*(target-state.bend[i])-26*speed[i])*h;
        state.bend[i] += speed[i]*h;
        state.trail[i] += (state.bend[i]-state.trail[i])*h*15;
        state.shift[i] += (pull-state.shift[i])*h*16;
      }
    }
    return state;
  };
}
