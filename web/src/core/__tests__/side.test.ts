import { describe, expect, it } from 'vitest';
import { phonesForSide, sideForX } from '../side';

const cfg = { splitX: 0.5, centerBand: 0.2, swapSides: false };

describe('side mapping (D-4)', () => {
  it('maps image left / center band / image right', () => {
    expect(sideForX(0.1, cfg)).toBe('LEFT');
    expect(sideForX(0.39, cfg)).toBe('LEFT');
    expect(sideForX(0.41, cfg)).toBe('CENTER');
    expect(sideForX(0.5, cfg)).toBe('CENTER');
    expect(sideForX(0.59, cfg)).toBe('CENTER');
    expect(sideForX(0.61, cfg)).toBe('RIGHT');
    expect(sideForX(0.95, cfg)).toBe('RIGHT');
  });

  it('center band of 0 disables CENTER', () => {
    const c = { ...cfg, centerBand: 0 };
    expect(sideForX(0.499, c)).toBe('LEFT');
    expect(sideForX(0.5, c)).toBe('RIGHT');
  });

  it('moves with the split line', () => {
    const c = { ...cfg, splitX: 0.3, centerBand: 0.1 };
    expect(sideForX(0.2, c)).toBe('LEFT');
    expect(sideForX(0.3, c)).toBe('CENTER');
    expect(sideForX(0.5, c)).toBe('RIGHT');
  });

  it('swap left/right flips LEFT and RIGHT but not CENTER', () => {
    const c = { ...cfg, swapSides: true };
    expect(sideForX(0.1, c)).toBe('RIGHT');
    expect(sideForX(0.9, c)).toBe('LEFT');
    expect(sideForX(0.5, c)).toBe('CENTER');
  });

  it('routes sides to phones (V-2)', () => {
    expect(phonesForSide('LEFT')).toEqual(['LEFT']);
    expect(phonesForSide('RIGHT')).toEqual(['RIGHT']);
    expect(phonesForSide('CENTER')).toEqual(['LEFT', 'RIGHT']);
  });
});
