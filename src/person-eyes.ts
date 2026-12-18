// Keep a small residual glance. Fade contact in profile instead of rolling the eyes back.
export function eyeAim(cam: number[], center: number[], x: number, y: number, contact: number) {
  const dx = cam[0] - center[0], dy = cam[1] - center[1], dz = cam[2] - center[2];
  const facing = dz / (Math.hypot(dx, dy, dz) || 1);
  const weight = contact * Math.max(0, Math.min(1, (facing - 0.52) / 0.4));
  const limit = (v: number, max: number) => Math.max(-max, Math.min(max, v));
  return {
    yaw: x * 0.35 * (1 - weight * 0.88) + weight * limit(Math.atan2(dx, dz), 0.34),
    pitch: y * 0.25 * (1 - weight * 0.88) + weight * limit(Math.atan2(dy, Math.hypot(dx, dz)), 0.23),
  };
}

// Follow the globe with the existing blink and widening morphs, including the lash roots.
export function followLid(pitch: number, blink: number, wide: number) {
  const down = Math.min(1, Math.max(0, -pitch / 0.25));
  const up = Math.min(1, Math.max(0, pitch / 0.25));
  const closed = blink + down * 0.27 * (1 - blink);
  return { closed, wide: (wide + (1 - wide) * up * 0.32) * (1 - closed) };
}

// Two independent, repeatable grooms. Mipmaps combine fine tips at normal viewing distance.
export function browAtlas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  let seed = 8731;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (const mid of [64, 192]) {
    for (let i = 0; i < 440; i++) {
      const u = random(), root = 20 + u * 420;
      const row = (random() + random() - 1) * 46;
      const rise = Math.exp(-u * 9);
      const y = mid + row - rise * 12;
      const dx = (32 + random() * 44) * (1 - 0.69 * rise) * (1 - 0.36 * u);
      const dy = 31 * rise - row * 0.39 + (random() - 0.5) * 17 - u * 5;
      const bend = 3 + random() * 7;
      const width = 0.6 + random() * 1.15;
      ctx.globalAlpha = 0.48 + random() * 0.5;
      ctx.beginPath();
      ctx.moveTo(root, y);
      ctx.quadraticCurveTo(root + dx * 0.42 - width, y + dy * 0.6 + bend + width, root + dx, y + dy);
      ctx.quadraticCurveTo(root + dx * 0.42 + width, y + dy * 0.6 + bend - width, root, y);
      ctx.fill();
    }
  }
  return canvas;
}
