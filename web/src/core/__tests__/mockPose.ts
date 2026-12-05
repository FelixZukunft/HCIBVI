import type { Point } from '../handRaise';
import { LM } from '../handRaise';

export interface MockPersonOpts {
  /** Shoulder midpoint x (normalized, unmirrored). */
  x: number;
  shoulderY?: number;
  /** Shoulder → hip distance (normalized y). */
  torso?: number;
  /** Shoulder width (normalized x). */
  shoulderWidth?: number;
  /** Wrist heights relative to shoulder, as a fraction of torso (+ = above). Default: hanging at hips. */
  leftWrist?: number;
  rightWrist?: number;
  hipsVisible?: boolean;
  wristVisibility?: number;
}

/** 33 BlazePose landmarks for a synthetic person facing the camera. */
export function mockPerson(o: MockPersonOpts): Point[] {
  const shoulderY = o.shoulderY ?? 0.4;
  const torso = o.torso ?? 0.3;
  const half = (o.shoulderWidth ?? 0.12) / 2;
  const lm: Point[] = Array.from({ length: 33 }, () => ({ x: o.x, y: shoulderY - 0.1, visibility: 0.9 }));
  // MediaPipe "left" = the person's left = image right when facing the camera.
  lm[LM.LEFT_SHOULDER] = { x: o.x + half, y: shoulderY, visibility: 0.99 };
  lm[LM.RIGHT_SHOULDER] = { x: o.x - half, y: shoulderY, visibility: 0.99 };
  const hipVis = o.hipsVisible === false ? 0.05 : 0.95;
  lm[LM.LEFT_HIP] = { x: o.x + half * 0.8, y: shoulderY + torso, visibility: hipVis };
  lm[LM.RIGHT_HIP] = { x: o.x - half * 0.8, y: shoulderY + torso, visibility: hipVis };
  const wv = o.wristVisibility ?? 0.95;
  lm[LM.LEFT_WRIST] = { x: o.x + half * 1.2, y: shoulderY - (o.leftWrist ?? -1) * torso, visibility: wv };
  lm[LM.RIGHT_WRIST] = { x: o.x - half * 1.2, y: shoulderY - (o.rightWrist ?? -1) * torso, visibility: wv };
  return lm;
}
