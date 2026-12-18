// Head-space joints inside the collar and between the ears.
export const neckBase = { y: -0.79, z: -0.15 };
export const skullBase = { y: -0.30, z: -0.08 };

function limit(value: number, knee: number, end: number): number {
  const excess = Math.abs(value) - knee;
  return excess <= 0 ? value : Math.sign(value) * (knee + (end - knee) * Math.tanh(excess / (end - knee)));
}

type NeckInput = { yaw: number; pitch: number; roll: number; lift: number; lean: number };
export function neckPose(p: NeckInput, shoulderRoll: number) {
  // Ease combined extremes of tracking plus expressions, especially
  // looking down while turning. The tracker gives absolute head roll.
  const yaw = limit(p.yaw, .66, .94);
  // Reserve chin clearance when a downwards nod is combined with a turn.
  const turn = Math.min(1, (yaw / .7) ** 2);
  const pitch = p.pitch < 0 ? limit(p.pitch, .2, .37 - .085 * turn) : limit(p.pitch, .235, .395);
  const roll = limit(p.roll - shoulderRoll, .34, .57);
  const torsoYaw = yaw * .17;
  const lowerRoll = roll * .38;
  const lowerPitch = pitch * .34;
  const length = skullBase.y - neckBase.y;
  const depth = skullBase.z - neckBase.z;
  const vertical = length * Math.cos(lowerRoll);
  return {
    torsoYaw, yaw: yaw - torsoYaw, pitch, roll,
    // Rotate a fixed length segment about the base of the neck.
    x: -length * Math.sin(lowerRoll),
    y: vertical * Math.cos(lowerPitch) + depth * Math.sin(lowerPitch),
    z: depth * Math.cos(lowerPitch) - vertical * Math.sin(lowerPitch),
    // Breathing and gesture accents move the whole upper body.
    lift: .048 * Math.tanh(p.lift / .08),
    lean: .07 * Math.tanh(p.lean / .10),
  };
}
