// Shape the plate in millimetres before subdivision, using the original lid
// loops and the mouth seam so speech, tracking and blinks still share one rig.
const ramp = (t: number) => {
  t = Math.max(0, Math.min(1, t));
  return t*t*(3-2*t);
};

export function shapeAlloy(mesh: Float32Array): void {
  const mouthY = mesh[493*3+1]*1000;
  for (let i = 0; i < mesh.length; i += 3) {
    const x = Math.abs(mesh[i])*1000, y = mesh[i+1]*1000, z = mesh[i+2]*1000;
    const front = ramp((z-31)/34);
    // Taper from the temples to a small chin. Leave the receiver mounts
    // and the eye sockets in place while pulling in the lower cheek.
    const taper = ramp((18-y)/73)*ramp((z+25)/63);
    const ear = ramp((x-58)/15)*ramp((37-Math.abs(y-6))/24)*ramp((31-Math.abs(z+7))/16);
    mesh[i] *= 1 - .018*ramp((y-34)/64) - taper*(.033+.111*ramp((x-19)/27)) - .128*ear;
    const socket = ramp((24-Math.hypot(y-9,z+7))/6);
    mesh[i] -= Math.sign(mesh[i])*Math.max(0,Math.abs(mesh[i])-.061)*socket;
    mesh[i+1] -= .001*(.085*Math.max(y-49,0) + .052*Math.min(y,0)*front);
    // Roll the rear edge back into the neck bearing.
    const nape = ramp((-9-y)/40)*(1-ramp((z+22)/58));
    mesh[i] *= 1-.12*nape;
    mesh[i+2] -= .19*nape*(mesh[i+2]+.022);

    // A continuous convex shield replaces the fleshy lip rolls and folds.
    // The bridge grows out of it and ends in a narrow, softly bevelled tip.
    const dy = y-mouthY;
    const shield = 95.8 + .064*dy - .0024*dy*dy - x*x*(.0078+.006*ramp(-dy/33));
    const nose = (12.5 + 3.1*ramp((12-y)/21))*ramp((y+21)/13)*ramp((38-y)/38);
    const ridge = nose*Math.exp(-Math.pow(x/(9.8 + 2.2*ramp((4-y)/16)),2));
    const orbit = ramp((16-Math.hypot(x-31,(y-22)*1.42))/7);
    const blend = front*(1-orbit)*ramp((y+80)/20)*ramp((45-y)/36)*(1-ramp((x-23)/28));
    const corner = ramp((x-5)/19);
    const lip = Math.exp(-Math.pow((Math.abs(dy-1)-2.6)/2.9,2))*(1-.82*corner);
    mesh[i+1] += .00038*(1-corner)*ramp((17-Math.abs(dy))/13)*front;
    mesh[i+2] += .001*blend*.94*(shield+ridge+1.54*lip-z);
  }
}
