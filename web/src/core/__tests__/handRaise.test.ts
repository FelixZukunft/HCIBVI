import { describe, expect, it } from 'vitest';
import { handsAboveShoulder, RaiseHysteresis, torsoHeight } from '../handRaise';
import { mockPerson } from './mockPose';

describe('raised-hand classification (D-2)', () => {
  it('hands hanging down are not raised', () => {
    expect(handsAboveShoulder(mockPerson({ x: 0.3 }), 0.1).any).toBe(false);
  });

  it('a wrist clearly above its shoulder is raised', () => {
    const r = handsAboveShoulder(mockPerson({ x: 0.3, rightWrist: 0.5 }), 0.1);
    expect(r).toEqual({ left: false, right: true, any: true });
  });

  it('respects the margin (10 % of torso by default)', () => {
    // 5 % above the shoulder: not enough for a 10 % margin, enough for 2 %
    const lm = mockPerson({ x: 0.3, leftWrist: 0.05 });
    expect(handsAboveShoulder(lm, 0.1).any).toBe(false);
    expect(handsAboveShoulder(lm, 0.02).any).toBe(true);
  });

  it('a wrist exactly at shoulder height is not raised', () => {
    expect(handsAboveShoulder(mockPerson({ x: 0.3, leftWrist: 0 }), 0.1).any).toBe(false);
  });

  it('ignores invisible wrists', () => {
    const lm = mockPerson({ x: 0.3, leftWrist: 0.8, wristVisibility: 0.1 });
    expect(handsAboveShoulder(lm, 0.1).any).toBe(false);
  });

  it('falls back to shoulder width when hips are hidden behind desks', () => {
    const lm = mockPerson({ x: 0.3, hipsVisible: false, rightWrist: 0.6 });
    expect(torsoHeight(lm)).toBeGreaterThan(0);
    expect(handsAboveShoulder(lm, 0.1).any).toBe(true);
  });
});

describe('hysteresis (D-2)', () => {
  const RAISE = 500;
  const LOWER = 800;

  it('needs ≥ 500 ms above before raised', () => {
    const h = new RaiseHysteresis();
    expect(h.update(true, 0, RAISE, LOWER)).toBe(null);
    expect(h.update(true, 499, RAISE, LOWER)).toBe(null);
    expect(h.raised).toBe(false);
    expect(h.update(true, 500, RAISE, LOWER)).toBe('raised');
    expect(h.raised).toBe(true);
    expect(h.raisedAt).toBe(500);
  });

  it('a brief flicker up does not raise', () => {
    const h = new RaiseHysteresis();
    h.update(true, 0, RAISE, LOWER);
    h.update(true, 300, RAISE, LOWER);
    h.update(false, 350, RAISE, LOWER); // drops: timer resets
    expect(h.update(true, 400, RAISE, LOWER)).toBe(null);
    expect(h.update(true, 850, RAISE, LOWER)).toBe(null);
    expect(h.update(true, 900, RAISE, LOWER)).toBe('raised');
  });

  it('needs ≥ 800 ms below before lowered; flicker down keeps it raised', () => {
    const h = new RaiseHysteresis();
    h.update(true, 0, RAISE, LOWER);
    h.update(true, 500, RAISE, LOWER);
    expect(h.update(false, 600, RAISE, LOWER)).toBe(null);
    expect(h.update(true, 700, RAISE, LOWER)).toBe(null); // back up → no lowering
    expect(h.update(false, 800, RAISE, LOWER)).toBe(null);
    expect(h.update(false, 1599, RAISE, LOWER)).toBe(null);
    expect(h.raised).toBe(true);
    expect(h.update(false, 1600, RAISE, LOWER)).toBe('lowered');
    expect(h.raised).toBe(false);
  });

  it('only reports a transition once', () => {
    const h = new RaiseHysteresis();
    h.update(true, 0, RAISE, LOWER);
    expect(h.update(true, 600, RAISE, LOWER)).toBe('raised');
    expect(h.update(true, 5000, RAISE, LOWER)).toBe(null);
  });
});
