import { MP_BASE } from "./camhub.ts";

const MODEL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
interface Landmark { x: number; y: number; visibility?: number }
interface PoseDetector {
  detectForVideo(video: HTMLVideoElement, time: number): { landmarks: Landmark[][] };
  close(): void;
}
interface Vision {
  FilesetResolver: { forVisionTasks(path: string): Promise<unknown> };
  PoseLandmarker: { createFromOptions(files: unknown, options: Record<string, unknown>): Promise<PoseDetector> };
}

export function shoulderPose(points: Landmark[], aspect: number) {
  const a = points[11], b = points[12];
  if (!a || !b || !Number.isFinite(aspect) || aspect <= 0) return null;
  if ([a,b].some(p => (p.visibility ?? 0) < 0.6 || !(p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1))) return null;
  // The preview mirrors x and WebGL inverts y. Use pixels for the angle on wide cameras.
  const left = a.x > b.x ? a : b, right = left === a ? b : a;
  const span = left.x - right.x;
  if (span < 0.08) return null;
  const roll = Math.atan2(left.y - right.y, span * aspect);
  return { roll: Math.max(-0.32, Math.min(0.32, roll)), x: 0.5 - (a.x + b.x) / 2 };
}

export class ShoulderTracker {
  private detector?: PoseDetector;
  private loading = false;
  private generation = 0;
  private next = 0;
  private center?: number;
  private last: ReturnType<typeof shoulderPose> = null;
  private seen = 0;

  private async load() {
    const generation = this.generation;
    this.loading = true;
    try {
      const vision = await import(/* @vite-ignore */ MP_BASE + "/vision_bundle.mjs") as Vision;
      const files = await vision.FilesetResolver.forVisionTasks(MP_BASE + "/wasm");
      if (generation !== this.generation) return;
      const detector = await vision.PoseLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: MODEL }, runningMode: "VIDEO", numPoses: 1,
      });
      if (generation === this.generation) this.detector = detector;
      else detector.close();
    } catch (error) {
      this.next = performance.now() + 30000;
      console.warn("Shoulder tracking unavailable", error);
    } finally { this.loading = false; }
  }

  reset() {
    this.center = undefined;
    this.last = null;
    this.next = 0;
  }

  stop() {
    this.generation++;
    this.detector?.close();
    this.detector = undefined;
    this.reset();
  }

  sample(video: HTMLVideoElement, now: number) {
    if (now - this.seen > 350) this.last = null;
    if (now < this.next) return this.last;
    if (!this.detector) {
      if (!this.loading) void this.load();
      return null;
    }
    // Shoulders move more slowly than lips. Limit CPU work on the shared camera loop.
    this.next = now + 100;
    try {
      const points = this.detector.detectForVideo(video, now).landmarks[0];
      const pose = shoulderPose(points ?? [], video.videoWidth / video.videoHeight);
      if (pose) {
        this.center ??= pose.x;
        this.last = { roll: pose.roll, x: Math.max(-0.24, Math.min(0.24, (pose.x - this.center) * 1.6)) };
        this.seen = now;
      }
    } catch {
      this.next = now + 1000;
      this.last = null;
    }
    return this.last;
  }
}
