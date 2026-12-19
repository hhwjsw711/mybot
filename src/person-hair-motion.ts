type Point = number[];
const { sin, cos } = Math;

// Head-local angular lag and translation about a moving attachment point.
// Integrate once per frame, including when a recording draws a second view.
export function hairMotion(unitsPerMetre = 1) {
  const state = { bend: [0,0,0], trail: [0,0,0], swing: [0,0,0], shift: [0,0,0] };
  const speed = [0,0,0], tipSpeed = [0,0,0], swingSpeed = [0,0,0], linearSpeed = [0,0,0];
  let previous: Point[] | undefined, lastTime = -1, yaw = 0, pitch = 0;
  const dot = (a: Point,b: Point) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  return (matrix: ArrayLike<number>, time: number, view = { yaw: 0, pitch: 0 }) => {
    if (time === lastTime) return state;
    const dt = time-lastTime, old = previous;
    const scale = Math.hypot(matrix[0],matrix[1],matrix[2]) || 1;
    const axis = (i: number) => [matrix[i]/scale,matrix[i+1]/scale,matrix[i+2]/scale];
    const x = axis(0), y = axis(4), z = axis(8), center = axis(12).map(v => v/unitsPerMetre);
    const pan = view.yaw-yaw, tilt = view.pitch-pitch;
    previous = [x,y,z,center];
    lastTime = time;
    yaw = view.yaw;
    pitch = view.pitch;
    // Ignore teleports, time jumps and frame gaps after suspending a tab.
    if (!old || dt<=0 || dt>0.12 || Math.hypot(pan,tilt)>0.65 ||
        dot(old[0],x)+dot(old[1],y)+dot(old[2],z)<2.59) {
      for (const a of [state.bend,state.trail,state.swing,state.shift,speed,tipSpeed,swingSpeed,linearSpeed]) a.fill(0);
      return state;
    }
    // A finger drag rotates the view around the model. Treat this as a
    // turntable spin, projecting its world axes into the tilted head frame.
    const orbit = [tilt*cos(view.yaw), -pan, -tilt*sin(view.yaw)];
    const turn = [
      0.5*(dot(old[2],y)-dot(old[1],z))+0.81*dot(x,orbit),
      0.5*(dot(old[0],z)-dot(old[2],x))+0.81*dot(y,orbit),
      0.5*(dot(old[1],x)-dot(old[0],y))+0.81*dot(z,orbit)
    ];
    const delta = old[3].map((v,i) => v-center[i]);
    const steps = Math.ceil(dt*120), h = dt/steps;
    const interval = Math.max(dt,0.235*Math.hypot(...turn));
    for (let i=0; i<3; i++) {
      const angularSpeed = turn[i]/interval;
      const target = .043*angularSpeed;
      const velocity = Math.max(-.29, Math.min(.29, dot(delta,previous[i])/dt));
      for (let j=0; j<steps; j++) {
        // Faster response near the scalp, independent lower-frequency
        // swing at the ends. Both decay to zero after release.
        speed[i] += (620*(target-state.bend[i])-28*speed[i])*h;
        state.bend[i] += speed[i]*h;
        tipSpeed[i] += (238*(target-state.trail[i])-19.8*tipSpeed[i])*h;
        state.trail[i] += tipSpeed[i]*h;
        // The pivot of a hanging lock advances with the head. Its free end
        // carries momentum through stops and reversals like a damped pendulum.
        state.swing[i] += .68*angularSpeed*h;
        swingSpeed[i] -= (145*state.swing[i]+12.4*swingSpeed[i])*h;
        state.swing[i] += swingSpeed[i]*h;
        // A bob or lateral step moves the root first. Let the tips keep
        // their momentum through the next beat and rebound when it stops.
        state.shift[i] += .74*velocity*h;
        linearSpeed[i] -= (198*state.shift[i]+14*linearSpeed[i])*h;
        state.shift[i] += linearSpeed[i]*h;
      }
    }
    return state;
  };
}
