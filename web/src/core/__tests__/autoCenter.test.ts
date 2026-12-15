import { describe, expect, it } from 'vitest';
import { AutoCenter, percentile } from '../autoCenter';

/** Feeds the same people every 250 ms for `ms`, applying every move. Returns the final line. */
function run(ac: AutoCenter, xs: number[], splitX: number, ms: number, start = 0, handUp = false): number {
  let x = splitX;
  for (let t = start; t <= start + ms; t += 250) {
    const next = ac.update(xs, handUp, x, t);
    if (next !== null) x = next;
  }
  return x;
}

describe('auto-center', () => {
  it('percentile interpolates', () => {
    expect(percentile([0, 1], 0.5)).toBe(0.5);
    expect(percentile([0.2, 0.4, 0.6, 0.8, 1], 0)).toBe(0.2);
    expect(percentile([0.2, 0.4, 0.6, 0.8, 1], 1)).toBe(1);
  });

  it('moves the line to the middle of a class that sits off to one side', () => {
    const ac = new AutoCenter();
    // Class fills 0.3–0.9 of the image → middle 0.6
    const x = run(ac, [0.3, 0.45, 0.6, 0.75, 0.9], 0.5, 15_000);
    expect(x).toBeGreaterThan(0.58);
    expect(x).toBeLessThan(0.62);
  });

  it('waits for enough samples before moving', () => {
    const ac = new AutoCenter();
    expect(ac.update([0.3, 0.9], false, 0.5, 0)).toBeNull();
    expect(ac.update([0.3, 0.9], false, 0.5, 250)).toBeNull();
  });

  it('does not move for a single person (no middle of a class)', () => {
    const ac = new AutoCenter();
    expect(run(ac, [0.8], 0.5, 20_000)).toBe(0.5);
  });

  it('is frozen while a hand is up', () => {
    const ac = new AutoCenter();
    expect(run(ac, [0.3, 0.6, 0.9], 0.5, 15_000, 0, true)).toBe(0.5);
  });

  it('ignores one person at the far edge', () => {
    const ac = new AutoCenter();
    // 9 students in 0.2–0.6 (middle 0.4) + 1 teacher at 0.95
    const xs = [0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.95];
    const x = run(ac, xs, 0.5, 15_000);
    expect(x).toBeGreaterThan(0.38);
    expect(x).toBeLessThan(0.48);
  });

  it('keeps the line still inside the dead band (no jitter)', () => {
    const ac = new AutoCenter();
    expect(run(ac, [0.21, 0.81], 0.5, 15_000)).toBe(0.5);
  });

  it('never moves the line past 10 % / 90 %', () => {
    const ac = new AutoCenter();
    expect(run(ac, [0.0, 0.05, 0.1, 0.15, 0.2], 0.5, 30_000)).toBeGreaterThanOrEqual(0.1);
  });

  it('forgets positions after the window and after reset', () => {
    const ac = new AutoCenter();
    run(ac, [0.3, 0.9], 0.5, 10_000);
    expect(ac.center()).toBeCloseTo(0.6, 2);
    ac.reset();
    expect(ac.center()).toBeNull();
    run(ac, [0.1, 0.5], 0.5, 10_000, 0);
    // later only the new class layout counts
    run(ac, [0.5, 0.9], 0.5, 40_000, 10_250);
    expect(ac.center()).toBeCloseTo(0.7, 2);
  });
});
