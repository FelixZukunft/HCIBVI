/**
 * D-1: MediaPipe Tasks Vision PoseLandmarker, pinned (package.json) and fully offline:
 * the WASM runtime is copied to /mediapipe/wasm and the models live in /models.
 */
import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import type { Point } from '../core/handRaise';

export const MAX_PEOPLE = 6;
export const POSE_CONNECTIONS: { start: number; end: number }[] = PoseLandmarker.POSE_CONNECTIONS;

export class PoseDetector {
  private landmarker: PoseLandmarker | null = null;
  delegate: 'GPU' | 'CPU' = 'GPU';

  static async create(model: 'lite' | 'full'): Promise<PoseDetector> {
    const d = new PoseDetector();
    const base = import.meta.env.BASE_URL;
    const fileset = await FilesetResolver.forVisionTasks(`${base}mediapipe/wasm`);
    const make = (delegate: 'GPU' | 'CPU') =>
      PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: `${base}models/pose_landmarker_${model}.task`, delegate },
        runningMode: 'VIDEO',
        numPoses: MAX_PEOPLE,
        // Slightly below MediaPipe's 0.5 defaults: classrooms have many small, partly hidden people.
        minPoseDetectionConfidence: 0.35,
        minPosePresenceConfidence: 0.35,
        minTrackingConfidence: 0.4,
        outputSegmentationMasks: false,
      });
    try {
      d.landmarker = await make('GPU');
    } catch (err) {
      console.warn('GPU delegate unavailable, falling back to CPU', err);
      d.delegate = 'CPU';
      d.landmarker = await make('CPU');
    }
    return d;
  }

  /** Landmarks of every detected person (normalized, unmirrored). Nothing is stored (N-3). */
  detect(video: HTMLVideoElement, timestampMs: number): Point[][] {
    if (!this.landmarker) return [];
    const r = this.landmarker.detectForVideo(video, timestampMs);
    return r.landmarks as Point[][];
  }

  close(): void {
    this.landmarker?.close();
    this.landmarker = null;
  }
}
