/**
 * Auto-center: places the split line in the middle of the class.
 *
 * Collects the shoulder x of every detected person over the last WINDOW_MS and
 * takes the midpoint between the 10th and 90th percentile, so one person at the
 * edge (or the teacher walking by) does not pull the line. The line only moves when
 * the class clearly spans both sides, it moves gradually, and it is frozen while
 * a hand is up so nobody changes side in the middle of a raise.
 *
 * Pure (no DOM), unit-tested in __tests__/autoCenter.test.ts.
 */
import { clamp } from './settings';

export interface AutoCenterOptions {
  /** How far back positions are remembered. */
  windowMs: number;
  /** Minimum time between two samples. */
  sampleEveryMs: number;
  /** Minimum time between two moves of the line. */
  moveEveryMs: number;
  /** Need at least this many samples before the first move. */
  minSamples: number;
  /** The class must span at least this fraction of the image width (else: one person, no "middle"). */
  minSpread: number;
  /** Ignore differences smaller than this (no jitter). */
  deadband: number;
  /** Fraction of the remaining distance the line moves per step. */
  smoothing: number;
}

export const DEFAULT_AUTO_CENTER: AutoCenterOptions = {
  windowMs: 30_000,
  sampleEveryMs: 250,
  moveEveryMs: 1_000,
  minSamples: 20,
  minSpread: 0.2,
  deadband: 0.02,
  smoothing: 0.5,
};

/** Same range as dragging the line by hand. */
const MIN_X = 0.1;
const MAX_X = 0.9;

export function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return NaN;
  const i = clamp(p, 0, 1) * (sorted.length - 1);
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

export class AutoCenter {
  private samples: { t: number; x: number }[] = [];
  private lastSample = -Infinity;
  private lastMove = -Infinity;

  constructor(private opts: AutoCenterOptions = DEFAULT_AUTO_CENTER) {}

  reset(): void {
    this.samples = [];
    this.lastSample = -Infinity;
    this.lastMove = -Infinity;
  }

  /** Middle of the class from the remembered positions, or null if not known yet. */
  center(): number | null {
    if (this.samples.length < this.opts.minSamples) return null;
    const xs = this.samples.map((s) => s.x).sort((a, b) => a - b);
    const lo = percentile(xs, 0.1);
    const hi = percentile(xs, 0.9);
    if (hi - lo < this.opts.minSpread) return null;
    return (lo + hi) / 2;
  }

  /**
   * Feed one frame: person x positions (unmirrored, 0–1) and whether a hand is up.
   * Returns the new split line when it should move, otherwise null.
   */
  update(xs: number[], handUp: boolean, splitX: number, now: number): number | null {
    if (now - this.lastSample >= this.opts.sampleEveryMs && xs.length > 0) {
      this.lastSample = now;
      for (const x of xs) this.samples.push({ t: now, x });
    }
    while (this.samples.length && now - this.samples[0].t > this.opts.windowMs) this.samples.shift();

    if (handUp || now - this.lastMove < this.opts.moveEveryMs) return null;
    const c = this.center();
    if (c === null) return null;
    const target = clamp(c, MIN_X, MAX_X);
    if (Math.abs(target - splitX) < this.opts.deadband) return null;

    this.lastMove = now;
    const next = splitX + (target - splitX) * this.opts.smoothing;
    return Math.round(next * 1000) / 1000;
  }
}
