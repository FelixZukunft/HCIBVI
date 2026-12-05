/**
 * D-2: raised-hand classification from MediaPipe pose landmarks + hysteresis.
 * Coordinates are normalized image coordinates (x → right, y → down), unmirrored.
 */

export interface Point {
  x: number;
  y: number;
  visibility?: number;
}

/** BlazePose landmark indices we use. */
export const LM = {
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
} as const;

export const MIN_VISIBILITY = 0.5;
/** Torso fallback when hips are hidden (students behind desks): shoulder width × this. */
export const SHOULDER_TO_TORSO = 1.4;

export function isVisible(p: Point | undefined, min = MIN_VISIBILITY): p is Point {
  return !!p && (p.visibility === undefined || p.visibility >= min);
}

/**
 * Torso height in normalized y units. Uses shoulder→hip distance when the hips are visible,
 * otherwise estimates it from shoulder width (converted to y units with the image aspect ratio).
 */
export function torsoHeight(lm: Point[], aspect = 4 / 3): number | null {
  const ls = lm[LM.LEFT_SHOULDER];
  const rs = lm[LM.RIGHT_SHOULDER];
  if (!isVisible(ls) || !isVisible(rs)) return null;
  const lh = lm[LM.LEFT_HIP];
  const rh = lm[LM.RIGHT_HIP];
  const shoulderY = (ls.y + rs.y) / 2;
  if (isVisible(lh) && isVisible(rh)) {
    const t = (lh.y + rh.y) / 2 - shoulderY;
    if (t > 0.01) return t;
  }
  const dx = (ls.x - rs.x) * aspect;
  const dy = ls.y - rs.y;
  const width = Math.hypot(dx, dy);
  return width > 0.005 ? width * SHOULDER_TO_TORSO : null;
}

export interface HandsAbove {
  left: boolean;
  right: boolean;
  any: boolean;
}

/** Instantaneous test: is a wrist above its own shoulder by `margin` × torso height? */
export function handsAboveShoulder(lm: Point[], margin: number, aspect = 4 / 3): HandsAbove {
  const torso = torsoHeight(lm, aspect);
  if (torso === null) return { left: false, right: false, any: false };
  const need = margin * torso;
  const up = (wrist: Point | undefined, shoulder: Point) => isVisible(wrist) && shoulder.y - wrist.y > need;
  const left = up(lm[LM.LEFT_WRIST], lm[LM.LEFT_SHOULDER]);
  const right = up(lm[LM.RIGHT_WRIST], lm[LM.RIGHT_SHOULDER]);
  return { left, right, any: left || right };
}

export type RaiseTransition = 'raised' | 'lowered' | null;

/**
 * Hysteresis: "raised" only after the hand has been continuously above for raiseHoldMs,
 * "lowered" only after it has been continuously below for lowerHoldMs.
 */
export class RaiseHysteresis {
  raised = false;
  /** Time the current raise was confirmed (detection time for latency). */
  raisedAt: number | null = null;
  private candidateSince: number | null = null;

  update(above: boolean, now: number, raiseHoldMs: number, lowerHoldMs: number): RaiseTransition {
    const wantsChange = above !== this.raised;
    if (!wantsChange) {
      this.candidateSince = null;
      return null;
    }
    if (this.candidateSince === null) this.candidateSince = now;
    const hold = this.raised ? lowerHoldMs : raiseHoldMs;
    if (now - this.candidateSince >= hold) {
      this.raised = above;
      this.candidateSince = null;
      this.raisedAt = above ? now : null;
      return above ? 'raised' : 'lowered';
    }
    return null;
  }
}
