import type { BroskiScene } from "./engine";
import { toast } from "./modes";

type Rotation = [number, number, number, number];
type MotionAccess = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<PermissionState> };

// Device orientation uses intrinsic Z-X-Y angles. Comparing rotations instead
// of subtracting angles avoids a jump at north or when held upright.
function rotation(alpha: number, beta: number, gamma: number): Rotation {
  const half = Math.PI / 360;
  const a = alpha * half, b = beta * half, g = gamma * half;
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
  return [
    ca*cb*cg - sa*sb*sg, ca*sb*cg - sa*cb*sg,
    ca*cb*sg + sa*sb*cg, sa*cb*cg + ca*sb*sg,
  ];
}

function screenAngle(): number {
  return screen.orientation?.angle ?? window.orientation ?? 0;
}

// Ignore about a degree of hand tremor. The scene's existing head springs
// smooth the resulting target without another frame loop or sensor delay.
function axis(value: number): number {
  return Math.sign(value) * Math.min(1, Math.max(0, (Math.abs(value) - .01) / .19));
}

export function initTilt(scene: BroskiScene): void {
  const button = document.querySelector<HTMLButtonElement>("#tiltbtn")!;
  let active = false, timer = 0, angle = 0;
  let pending: symbol | null = null;
  let center: Rotation | null = null, last: Rotation | null = null;
  function update() {
    button.setAttribute("aria-pressed", String(active || !!pending));
    button.setAttribute("aria-label", "Tilt to move the avatar");
    button.title = pending ? "Cancel Tilt" : active ? "Turn off Tilt" : "Move the avatar by tilting your phone";
  }
  function sample({ alpha, beta, gamma }: DeviceOrientationEvent) {
    if (beta == null || gamma == null || !Number.isFinite(beta) || !Number.isFinite(gamma)) return;
    const q = rotation(alpha != null && Number.isFinite(alpha) ? alpha : 0, beta, gamma);
    last = q;
    const orientation = screenAngle();
    if (!center || orientation !== angle) {
      clearTimeout(timer);
      angle = orientation;
      center = q;
      scene.tilt(0, 0);
      return;
    }
    // Inverse of the starting rotation times the current rotation, expressed
    // in screen coordinates. Include wrist roll so twisting also turns the head.
    const [w,x,y,z] = center, [a,b,c,d] = q;
    const sign = w*a + x*b + y*c + z*d < 0 ? -1 : 1;
    const pitch = w*b - x*a - y*d + z*c;
    const yaw = w*c - y*a - z*b + x*d;
    const roll = w*d - z*a - x*c + y*b;
    const rad = angle * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
    scene.tilt(axis(sign * (yaw*cos + pitch*sin - .6*roll)), axis(sign * (yaw*sin - pitch*cos)));
  }
  function pause() {
    clearTimeout(timer);
    window.removeEventListener("deviceorientation", sample);
    last = center = null;
    scene.tiltRelease();
  }
  function stop(message: string) {
    pending = null;
    active = false;
    pause();
    update();
    toast(message);
  }
  function listen() {
    if (!active || document.hidden) return;
    window.addEventListener("deviceorientation", sample);
    timer = window.setTimeout(() => stop("No motion data. Check motion access on your phone."), 5000);
  }
  button.addEventListener("click", async () => {
    if (pending || active) return stop("Tilt off");
    const sensor: MotionAccess | undefined = window.DeviceOrientationEvent;
    if (!window.isSecureContext || !sensor) return toast("Tilt needs a phone with motion sensors and HTTPS.");
    const request = pending = Symbol();
    update();
    try {
      // iOS requires this call directly inside the tap. Never ask on page load.
      const permission = sensor.requestPermission ? await sensor.requestPermission() : "granted";
      if (pending !== request) return;
      if (permission !== "granted") return stop("Tilt is off. Allow motion access to use it.");
      active = true;
      listen();
      pending = null;
      update();
      toast("Tilt on. Move your phone to turn the avatar.");
    } catch {
      if (pending === request) stop("Tilt is off. Check motion access in your browser.");
    }
  });
  scene.canvas.addEventListener("broski-viewreset", () => {
    if (!active || !last) return;
    center = last;
    scene.tilt(0, 0);
  });
  document.addEventListener("visibilitychange", () => {
    if (!active) return;
    pause();
    listen();
  });
  update();
}
