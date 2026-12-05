import { describe, expect, it } from 'vitest';
import { CueEngine, patternFor, type CueConfig } from '../cueEngine';

const cfg: CueConfig = { shortMs: 400, longMs: 1200, cooldownMs: 2000, reminderEnabled: false, reminderSec: 10 };

function engine() {
  let n = 0;
  return new CueEngine(() => `cue${++n}`);
}

describe('pattern rule (V-3)', () => {
  it('1 hand → short, 2+ → long', () => {
    expect(patternFor(1)).toBe('short');
    expect(patternFor(2)).toBe('long');
    expect(patternFor(5)).toBe('long');
  });

  it('first hand buzzes short with the configured duration', () => {
    const e = engine();
    const cues = e.onNewRaise({ personId: 1, side: 'LEFT', detectedAt: 0 }, 1, 0, cfg);
    expect(cues).toHaveLength(1);
    expect(cues[0]).toMatchObject({ target: 'LEFT', pattern: 'short', durationMs: 400, reason: 'raise' });
  });

  it('second hand (other phone) buzzes long', () => {
    const e = engine();
    e.onNewRaise({ personId: 1, side: 'LEFT', detectedAt: 0 }, 1, 0, cfg);
    const cues = e.onNewRaise({ personId: 2, side: 'RIGHT', detectedAt: 3000 }, 2, 3000, cfg);
    expect(cues).toHaveLength(1);
    expect(cues[0]).toMatchObject({ target: 'RIGHT', pattern: 'long', durationMs: 1200 });
  });

  it('CENTER buzzes both phones', () => {
    const cues = engine().onNewRaise({ personId: 1, side: 'CENTER', detectedAt: 0 }, 1, 0, cfg);
    expect(cues.map((c) => c.target).sort()).toEqual(['LEFT', 'RIGHT']);
    expect(cues.every((c) => c.pattern === 'short')).toBe(true);
  });
});

describe('cooldown merge (V-4)', () => {
  it('hands during cooldown merge into ONE long cue after the cooldown', () => {
    const e = engine();
    expect(e.onNewRaise({ personId: 1, side: 'LEFT', detectedAt: 0 }, 1, 0, cfg)).toHaveLength(1);
    expect(e.onNewRaise({ personId: 2, side: 'LEFT', detectedAt: 500 }, 2, 500, cfg)).toHaveLength(0);
    expect(e.onNewRaise({ personId: 3, side: 'LEFT', detectedAt: 900 }, 3, 900, cfg)).toHaveLength(0);
    const raised = [1, 2, 3].map((personId) => ({ personId, side: 'LEFT' as const }));
    expect(e.tick(1999, raised, cfg).cues).toHaveLength(0);
    const { cues } = e.tick(2000, raised, cfg);
    expect(cues).toHaveLength(1);
    expect(cues[0]).toMatchObject({ target: 'LEFT', pattern: 'long', reason: 'merged', personIds: [2, 3], detectedAt: 500 });
    // nothing more afterwards
    expect(e.tick(2100, raised, cfg).cues).toHaveLength(0);
  });

  it('cooldown is per phone', () => {
    const e = engine();
    e.onNewRaise({ personId: 1, side: 'LEFT', detectedAt: 0 }, 1, 0, cfg);
    const cues = e.onNewRaise({ personId: 2, side: 'RIGHT', detectedAt: 100 }, 2, 100, cfg);
    expect(cues).toHaveLength(1);
    expect(cues[0].target).toBe('RIGHT');
  });

  it('after the cooldown a new hand cues immediately', () => {
    const e = engine();
    e.onNewRaise({ personId: 1, side: 'LEFT', detectedAt: 0 }, 1, 0, cfg);
    expect(e.onNewRaise({ personId: 2, side: 'LEFT', detectedAt: 2500 }, 2, 2500, cfg)).toHaveLength(1);
  });

  it('drops a merged cue if all its hands were lowered before the cooldown ended', () => {
    const e = engine();
    e.onNewRaise({ personId: 1, side: 'LEFT', detectedAt: 0 }, 1, 0, cfg);
    e.onNewRaise({ personId: 2, side: 'LEFT', detectedAt: 500 }, 2, 500, cfg);
    const r = e.tick(2000, [{ personId: 1, side: 'LEFT' }], cfg);
    expect(r.cues).toHaveLength(0);
    expect(r.dropped).toEqual([{ target: 'LEFT', personIds: [2], at: 2000 }]);
  });

  it('cooldown duration is configurable', () => {
    const e = engine();
    const c = { ...cfg, cooldownMs: 500 };
    e.onNewRaise({ personId: 1, side: 'RIGHT', detectedAt: 0 }, 1, 0, c);
    expect(e.onNewRaise({ personId: 2, side: 'RIGHT', detectedAt: 600 }, 2, 600, c)).toHaveLength(1);
  });
});

describe('reminder (V-5)', () => {
  it('is off by default: holding a hand never re-buzzes', () => {
    const e = engine();
    e.onNewRaise({ personId: 1, side: 'LEFT', detectedAt: 0 }, 1, 0, cfg);
    for (let t = 0; t <= 60_000; t += 1000) expect(e.tick(t, [{ personId: 1, side: 'LEFT' }], cfg).cues).toHaveLength(0);
  });

  it('when on, repeats every N s while hands stay up', () => {
    const e = engine();
    const c = { ...cfg, reminderEnabled: true, reminderSec: 5 };
    e.onNewRaise({ personId: 1, side: 'LEFT', detectedAt: 0 }, 1, 0, c);
    const up = [{ personId: 1, side: 'LEFT' as const }];
    expect(e.tick(4999, up, c).cues).toHaveLength(0);
    const r = e.tick(5000, up, c).cues;
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ target: 'LEFT', reason: 'reminder', pattern: 'short' });
    expect(e.tick(9999, up, c).cues).toHaveLength(0);
    expect(e.tick(10000, up, c).cues).toHaveLength(1);
    // hand lowered → no more reminders
    expect(e.tick(20000, [], c).cues).toHaveLength(0);
  });
});

describe('manual cues (M-1)', () => {
  it('bypass the cooldown and target the right phones', () => {
    const e = engine();
    e.onNewRaise({ personId: 1, side: 'LEFT', detectedAt: 0 }, 1, 0, cfg);
    const cues = e.manual('CENTER', 'long', 100, cfg);
    expect(cues.map((c) => [c.target, c.pattern, c.reason])).toEqual([
      ['LEFT', 'long', 'manual'],
      ['RIGHT', 'long', 'manual'],
    ]);
  });
});
