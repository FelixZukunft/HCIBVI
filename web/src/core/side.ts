import type { Role, Side } from '../../../shared/protocol';

export interface SideConfig {
  /** Split line, fraction of image width (unmirrored). */
  splitX: number;
  /** Width of the center band, fraction of image width. 0 disables CENTER. */
  centerBand: number;
  swapSides: boolean;
}

/**
 * D-4: side for a person's shoulder midpoint x (unmirrored camera coordinates).
 * Camera and teacher both face the class, so image left = teacher's left.
 */
export function sideForX(x: number, cfg: SideConfig): Side {
  const half = Math.max(0, cfg.centerBand) / 2;
  if (half > 0 && Math.abs(x - cfg.splitX) <= half) return 'CENTER';
  const side: Side = x < cfg.splitX ? 'LEFT' : 'RIGHT';
  if (!cfg.swapSides) return side;
  return side === 'LEFT' ? 'RIGHT' : 'LEFT';
}

/** V-2: which phones buzz for a side. */
export function phonesForSide(side: Side): Role[] {
  if (side === 'CENTER') return ['LEFT', 'RIGHT'];
  return [side];
}

/** Does a hand on `side` concern the phone `role`? */
export function sideConcerns(side: Side, role: Role): boolean {
  return side === 'CENTER' || side === role;
}
