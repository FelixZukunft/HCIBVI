/**
 * V-1 … V-5: decides when which phone vibrates and how.
 *
 * - A cue fires only for a *newly* raised hand (V-1).
 * - LEFT → LEFT phone, RIGHT → RIGHT phone, CENTER → both (V-2).
 * - 1 hand up in the room → short, 2+ → long (V-3).
 * - Per-phone cooldown; hands raised during cooldown are merged into one LONG cue
 *   that fires when the cooldown ends (V-4). If every merged hand was lowered again
 *   before then, the merged cue is dropped (nobody is waiting any more).
 * - Optional reminder every N s while hands concerning that phone stay up (V-5).
 */
import type { CueReason, Pattern, Role, Side } from '../../../shared/protocol';
import { ROLES } from '../../../shared/protocol';
import { phonesForSide, sideConcerns } from './side';

export interface CueConfig {
  shortMs: number;
  longMs: number;
  cooldownMs: number;
  reminderEnabled: boolean;
  reminderSec: number;
}

export interface Cue {
  cueId: string;
  target: Role;
  pattern: Pattern;
  durationMs: number;
  reason: CueReason;
  side: Side | null;
  personIds: number[];
  /** When the (earliest) hand behind this cue was confirmed raised; null for manual/test. */
  detectedAt: number | null;
  /** When the cue was emitted. */
  at: number;
}

export interface DroppedCue {
  target: Role;
  personIds: number[];
  at: number;
}

export interface NewRaise {
  personId: number;
  side: Side;
  detectedAt: number;
}

export interface RaisedPerson {
  personId: number;
  side: Side;
}

interface Pending {
  personIds: number[];
  side: Side;
  detectedAt: number;
}

interface PhoneState {
  lastCueAt: number | null;
  pending: Pending | null;
}

export function patternFor(raisedCount: number): Pattern {
  return raisedCount >= 2 ? 'long' : 'short';
}

export function durationFor(pattern: Pattern, cfg: Pick<CueConfig, 'shortMs' | 'longMs'>): number {
  return pattern === 'long' ? cfg.longMs : cfg.shortMs;
}

let seq = 0;
export const defaultCueId = (): string => `c${Date.now().toString(36)}${(seq++).toString(36)}`;

export class CueEngine {
  private phones: Record<Role, PhoneState> = {
    LEFT: { lastCueAt: null, pending: null },
    RIGHT: { lastCueAt: null, pending: null },
  };

  constructor(private makeId: () => string = defaultCueId) {}

  /** Call once per newly raised hand. `raisedCount` = hands up in the room including this one. */
  onNewRaise(raise: NewRaise, raisedCount: number, now: number, cfg: CueConfig): Cue[] {
    const cues: Cue[] = [];
    for (const role of phonesForSide(raise.side)) {
      const st = this.phones[role];
      if (st.pending) {
        st.pending.personIds.push(raise.personId);
        st.pending.detectedAt = Math.min(st.pending.detectedAt, raise.detectedAt);
        continue;
      }
      if (st.lastCueAt !== null && now - st.lastCueAt < cfg.cooldownMs) {
        st.pending = { personIds: [raise.personId], side: raise.side, detectedAt: raise.detectedAt };
        continue;
      }
      const pattern = patternFor(raisedCount);
      cues.push(this.emit(role, pattern, 'raise', raise.side, [raise.personId], raise.detectedAt, now, cfg));
    }
    return cues;
  }

  /**
   * Call every frame (and on a timer when detection is paused): flushes merged cues whose
   * cooldown has ended and fires reminders.
   */
  tick(now: number, raised: RaisedPerson[], cfg: CueConfig): { cues: Cue[]; dropped: DroppedCue[] } {
    const cues: Cue[] = [];
    const dropped: DroppedCue[] = [];
    const raisedIds = new Set(raised.map((r) => r.personId));
    for (const role of ROLES) {
      const st = this.phones[role];
      if (st.pending && (st.lastCueAt === null || now - st.lastCueAt >= cfg.cooldownMs)) {
        const p = st.pending;
        st.pending = null;
        if (p.personIds.some((id) => raisedIds.has(id))) {
          cues.push(this.emit(role, 'long', 'merged', p.side, p.personIds, p.detectedAt, now, cfg));
        } else {
          dropped.push({ target: role, personIds: p.personIds, at: now });
        }
        continue;
      }
      if (cfg.reminderEnabled && !st.pending && cfg.reminderSec > 0) {
        const concerned = raised.filter((r) => sideConcerns(r.side, role));
        if (concerned.length > 0 && st.lastCueAt !== null && now - st.lastCueAt >= cfg.reminderSec * 1000) {
          const side = concerned.length === 1 ? concerned[0].side : role;
          cues.push(
            this.emit(role, patternFor(raised.length), 'reminder', side, concerned.map((c) => c.personId), null, now, cfg),
          );
        }
      }
    }
    return { cues, dropped };
  }

  /** M-1 keyboard / Wizard-of-Oz cue, or a test buzz. Bypasses the cooldown. */
  manual(side: Side, pattern: Pattern, now: number, cfg: CueConfig, reason: CueReason = 'manual'): Cue[] {
    return phonesForSide(side).map((role) => {
      if (reason === 'test') return this.build(role, pattern, reason, side, [], null, now, cfg);
      return this.emit(role, pattern, reason, side, [], null, now, cfg);
    });
  }

  /** Forget merged cues of hands that are gone (e.g. detection stopped). */
  reset(): void {
    for (const role of ROLES) this.phones[role] = { lastCueAt: null, pending: null };
  }

  hasPending(role: Role): boolean {
    return this.phones[role].pending !== null;
  }

  private emit(
    role: Role,
    pattern: Pattern,
    reason: CueReason,
    side: Side | null,
    personIds: number[],
    detectedAt: number | null,
    now: number,
    cfg: CueConfig,
  ): Cue {
    this.phones[role].lastCueAt = now;
    return this.build(role, pattern, reason, side, personIds, detectedAt, now, cfg);
  }

  private build(
    role: Role,
    pattern: Pattern,
    reason: CueReason,
    side: Side | null,
    personIds: number[],
    detectedAt: number | null,
    now: number,
    cfg: CueConfig,
  ): Cue {
    return {
      cueId: this.makeId(),
      target: role,
      pattern,
      durationMs: durationFor(pattern, cfg),
      reason,
      side,
      personIds: [...personIds],
      detectedAt,
      at: now,
    };
  }
}
