// Fit a continuous faceplate to the same loops as the speech and blink rig.
// Work in millimetres before subdivision so reflections follow the new normals.
const ramp = (t: number) => {
  t = Math.max(0, Math.min(1, t));
  return t*t*(3-2*t);
};

export function shapeAlloy(mesh: Float32Array): void {
  const mouthY = mesh[493*3+1]*1000;
  for (let i = 0; i < mesh.length; i += 3) {
    const x = Math.abs(mesh[i])*1000, y = mesh[i+1]*1000, z = mesh[i+2]*1000;
    const front = ramp((z-36)/31);
    const jaw = ramp((14-y)/62);
    const ear = ramp((x-58)/15)*ramp((37-Math.abs(y-6))/24)*ramp((31-Math.abs(z+7))/16);
    // Recess the ears and taper towards the chin. Keep the orbital rims fixed.
    mesh[i] *= 1 + .026*ramp((y-36)/81) + .035*jaw*front - .128*ear;
    const socket = ramp((24-Math.hypot(y-9,z+7))/6);
    mesh[i] -= Math.sign(mesh[i])*Math.max(0,Math.abs(mesh[i])-.061)*socket;
    mesh[i+1] -= .001*(.053*Math.max(y-49,0)+.11*Math.min(y,0)*front);
    const lip = ramp((y-mouthY+27)/16)*ramp((mouthY+29-y)/17)*ramp((41-x)/21)*front;
    const plane = 95 - x*x*.011 + (y-mouthY)*.095;
    const nose = ramp((y+32)/18)*ramp((25-y)/24)*ramp((27-x)/13)*front;
    const bridge = 96 + 10*ramp((19-y)/24)*ramp((y+24)/13) - .027*x*x;
    mesh[i+2] += .001*(.78*lip*(plane-z)+.76*nose*(bridge-z));
  }
}
