import { describe, expect, it } from 'vitest';
import { CueEngine } from '../cueEngine';
import { toCsv, applyAck, type LogEntry } from '../eventLog';
import { Pipeline } from '../pipeline';
import { DEFAULT_SETTINGS } from '../settings';
import { CentroidTracker } from '../tracker';
import { mockPerson } from './mockPose';

const S = DEFAULT_SETTINGS;

function pipeline() {
  let n = 0;
  return new Pipeline(new CueEngine(() => `cue${++n}`));
}

/** Feed the same frame repeatedly at 30 fps from t0 to t1, collecting results. */
function run(p: Pipeline, poses: ReturnType<typeof mockPerson>[], t0: number, t1: number, s = S) {
  const cues = [];
  const events = [];
  let last;
  for (let t = t0; t <= t1; t += 33) {
    last = p.process(poses, t, s);
    cues.push(...last.cues);
    events.push(...last.events);
  }
  return { cues, events, last: last! };
}

describe('tracker (D-3)', () => {
  it('keeps ids stable when people move a little', () => {
    const tr = new CentroidTracker();
    const a = tr.update([{ x: 0.2, y: 0.4 }, { x: 0.8, y: 0.4 }], 0).ids;
    const b = tr.update([{ x: 0.81, y: 0.41 }, { x: 0.21, y: 0.39 }], 33).ids;
    expect(b).toEqual([a[1], a[0]]);
  });

  it('gives a new id to someone far away and expires stale tracks', () => {
    const tr = new CentroidTracker({ maxDistance: 0.15, ttlMs: 500 });
    const [id1] = tr.update([{ x: 0.2, y: 0.4 }], 0).ids;
    const [id2] = tr.update([{ x: 0.7, y: 0.4 }], 33).ids;
    expect(id2).not.toBe(id1);
    const r = tr.update([{ x: 0.7, y: 0.4 }], 600);
    expect(r.removed).toEqual([id1]);
  });
});

describe('pipeline end-to-end with mocked landmarks', () => {
  it('left student raises → one short cue to LEFT after the 500 ms hold', () => {
    const p = pipeline();
    run(p, [mockPerson({ x: 0.2 })], 0, 300);
    const { cues, events } = run(p, [mockPerson({ x: 0.2, rightWrist: 0.5 })], 333, 1200);
    expect(events.filter((e) => e.kind === 'raised')).toHaveLength(1);
    expect(cues).toHaveLength(1);
    expect(cues[0]).toMatchObject({ target: 'LEFT', pattern: 'short', side: 'LEFT' });
    expect(cues[0].at - 333).toBeGreaterThanOrEqual(500);
    expect(cues[0].at - 333).toBeLessThan(600);
  });

  it('second student on the right → long cue to RIGHT; holding does not re-buzz; lowering does not buzz', () => {
    const p = pipeline();
    const left = mockPerson({ x: 0.2, rightWrist: 0.5 });
    run(p, [left, mockPerson({ x: 0.8 })], 0, 1000);
    const second = run(p, [left, mockPerson({ x: 0.8, leftWrist: 0.5 })], 1033, 2000);
    expect(second.cues).toHaveLength(1);
    expect(second.cues[0]).toMatchObject({ target: 'RIGHT', pattern: 'long' });
    // hold for 20 s
    expect(run(p, [left, mockPerson({ x: 0.8, leftWrist: 0.5 })], 2033, 22000).cues).toHaveLength(0);
    // lower both
    const lowered = run(p, [mockPerson({ x: 0.2 }), mockPerson({ x: 0.8 })], 22033, 24000);
    expect(lowered.cues).toHaveLength(0);
    expect(lowered.events.filter((e) => e.kind === 'lowered')).toHaveLength(2);
    expect(lowered.last.raisedCount).toBe(0);
  });

  it('center student buzzes both phones', () => {
    const p = pipeline();
    const { cues } = run(p, [mockPerson({ x: 0.5, rightWrist: 0.5 })], 0, 1000);
    expect(cues.map((c) => c.target).sort()).toEqual(['LEFT', 'RIGHT']);
  });

  it('swap left/right sends a left student to the RIGHT phone', () => {
    const p = pipeline();
    const { cues } = run(p, [mockPerson({ x: 0.2, rightWrist: 0.5 })], 0, 1000, { ...S, swapSides: true });
    expect(cues.map((c) => c.target)).toEqual(['RIGHT']);
  });

  it('two hands on the same side within the cooldown → short now, one long later', () => {
    const p = pipeline();
    const a = mockPerson({ x: 0.1, rightWrist: 0.5 });
    const first = run(p, [a, mockPerson({ x: 0.3 })], 0, 800);
    expect(first.cues.map((c) => c.pattern)).toEqual(['short']);
    const second = run(p, [a, mockPerson({ x: 0.3, rightWrist: 0.5 })], 833, 3000);
    expect(second.cues.map((c) => [c.pattern, c.reason])).toEqual([['long', 'merged']]);
  });

  it('a person who disappears while raised is "lost", not a cue', () => {
    const p = pipeline();
    run(p, [mockPerson({ x: 0.2, rightWrist: 0.5 })], 0, 1000);
    const gone = run(p, [], 1033, 3000);
    expect(gone.events.map((e) => e.kind)).toEqual(['lost']);
    expect(gone.cues).toHaveLength(0);
  });
});

describe('CSV export (L-1)', () => {
  it('contains latency per cue', () => {
    const cue: LogEntry = {
      id: 1,
      time: Date.UTC(2026, 0, 1, 10, 0, 0),
      kind: 'cue',
      personIds: [3],
      side: 'LEFT',
      cueId: 'cue1',
      target: 'LEFT',
      pattern: 'short',
      reason: 'raise',
      durationMs: 400,
      detectedAt: Date.UTC(2026, 0, 1, 10, 0, 0) - 10,
      delivered: true,
    };
    const acked = applyAck(cue, cue.time + 85);
    const csv = toCsv([acked]);
    const [header, row] = csv.trim().split('\n');
    expect(header).toContain('latency_sent_to_ack_ms');
    expect(row).toContain(',85,95,');
    expect(row.startsWith('2026-01-01T10:00:00.000Z,cue,3,LEFT,cue1,LEFT,short,raise,400,yes,')).toBe(true);
  });
});
