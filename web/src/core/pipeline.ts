/**
 * Frame pipeline: pose landmarks → tracked persons → raise/lower events → cues.
 * Pure (no DOM), so it can be unit-tested with mocked landmarks.
 */
import type { Side } from '../../../shared/protocol';
import { CueEngine, type Cue, type CueConfig, type DroppedCue } from './cueEngine';
import { handsAboveShoulder, isVisible, LM, RaiseHysteresis, type HandsAbove, type Point } from './handRaise';
import type { Settings } from './settings';
import { sideForX } from './side';
import { CentroidTracker, DEFAULT_TRACKER, type TrackerOptions } from './tracker';

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface PersonState {
  id: number;
  raised: boolean;
  side: Side;
  /** Shoulder midpoint (tracking centroid + side anchor). */
  anchor: { x: number; y: number };
  box: Box;
  hands: HandsAbove;
  landmarks: Point[];
}

export type DetectionKind = 'raised' | 'lowered' | 'lost';

export interface DetectionEvent {
  kind: DetectionKind;
  personId: number;
  side: Side;
  at: number;
}

export interface FrameResult {
  persons: PersonState[];
  events: DetectionEvent[];
  cues: Cue[];
  dropped: DroppedCue[];
  raisedCount: number;
}

interface TrackMemory {
  hyst: RaiseHysteresis;
  side: Side;
}

export type PipelineSettings = Pick<
  Settings,
  | 'raiseMargin'
  | 'raiseHoldMs'
  | 'lowerHoldMs'
  | 'splitX'
  | 'centerBand'
  | 'swapSides'
  | 'shortMs'
  | 'longMs'
  | 'cooldownMs'
  | 'reminderEnabled'
  | 'reminderSec'
>;

export function cueConfig(s: PipelineSettings): CueConfig {
  return {
    shortMs: s.shortMs,
    longMs: s.longMs,
    cooldownMs: s.cooldownMs,
    reminderEnabled: s.reminderEnabled,
    reminderSec: s.reminderSec,
  };
}

/** Shoulder midpoint, or null if the shoulders are not visible enough. */
export function shoulderAnchor(lm: Point[]): { x: number; y: number } | null {
  const ls = lm[LM.LEFT_SHOULDER];
  const rs = lm[LM.RIGHT_SHOULDER];
  if (!isVisible(ls) || !isVisible(rs)) return null;
  return { x: (ls.x + rs.x) / 2, y: (ls.y + rs.y) / 2 };
}

export function boundingBox(lm: Point[]): Box {
  let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
  for (const p of lm) {
    if (!isVisible(p, 0.3)) continue;
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return { x0: clamp(x0), y0: clamp(y0), x1: clamp(x1), y1: clamp(y1) };
}

export class Pipeline {
  readonly engine: CueEngine;
  private tracker: CentroidTracker;
  private memory = new Map<number, TrackMemory>();

  constructor(engine = new CueEngine(), trackerOpts: TrackerOptions = DEFAULT_TRACKER) {
    this.engine = engine;
    this.tracker = new CentroidTracker(trackerOpts);
  }

  process(poses: Point[][], now: number, s: PipelineSettings, aspect = 4 / 3): FrameResult {
    const events: DetectionEvent[] = [];
    const cfg = cueConfig(s);

    // 1. Usable detections: people whose shoulders are visible.
    const dets = poses
      .map((lm) => ({ lm, anchor: shoulderAnchor(lm) }))
      .filter((d): d is { lm: Point[]; anchor: { x: number; y: number } } => d.anchor !== null);

    // 2. Track.
    const { ids, removed } = this.tracker.update(
      dets.map((d) => d.anchor),
      now,
    );
    for (const id of removed) {
      const mem = this.memory.get(id);
      if (mem?.hyst.raised) events.push({ kind: 'lost', personId: id, side: mem.side, at: now });
      this.memory.delete(id);
    }

    // 3. Classify + hysteresis.
    const persons: PersonState[] = [];
    const newRaises: { personId: number; side: Side; detectedAt: number }[] = [];
    dets.forEach((d, i) => {
      const id = ids[i];
      let mem = this.memory.get(id);
      const side = sideForX(d.anchor.x, s);
      if (!mem) {
        mem = { hyst: new RaiseHysteresis(), side };
        this.memory.set(id, mem);
      }
      mem.side = side;
      const hands = handsAboveShoulder(d.lm, s.raiseMargin, aspect);
      const tr = mem.hyst.update(hands.any, now, s.raiseHoldMs, s.lowerHoldMs);
      if (tr === 'raised') {
        events.push({ kind: 'raised', personId: id, side, at: now });
        newRaises.push({ personId: id, side, detectedAt: now });
      } else if (tr === 'lowered') {
        events.push({ kind: 'lowered', personId: id, side, at: now });
      }
      persons.push({ id, raised: mem.hyst.raised, side, anchor: d.anchor, box: boundingBox(d.lm), hands, landmarks: d.lm });
    });

    // 4. Cues. Count = hands up in the room after all of this frame's new hands.
    const raised = this.raisedPersons();
    const cues: Cue[] = [];
    for (const r of newRaises) cues.push(...this.engine.onNewRaise(r, raised.length, now, cfg));
    const t = this.engine.tick(now, raised, cfg);
    cues.push(...t.cues);

    return { persons, events, cues, dropped: t.dropped, raisedCount: raised.length };
  }

  /** Timer tick for when no frames arrive (camera paused): flush merged cues / reminders. */
  idleTick(now: number, s: PipelineSettings) {
    return this.engine.tick(now, this.raisedPersons(), cueConfig(s));
  }

  raisedPersons(): { personId: number; side: Side }[] {
    const out: { personId: number; side: Side }[] = [];
    for (const [personId, mem] of this.memory) if (mem.hyst.raised) out.push({ personId, side: mem.side });
    return out;
  }

  /** Drop all tracks (e.g. camera switched). Returns 'lost' events for raised persons. */
  reset(now: number): DetectionEvent[] {
    const events: DetectionEvent[] = [];
    for (const [id, mem] of this.memory) {
      if (mem.hyst.raised) events.push({ kind: 'lost', personId: id, side: mem.side, at: now });
    }
    this.memory.clear();
    this.tracker.reset();
    this.engine.reset();
    return events;
  }
}
