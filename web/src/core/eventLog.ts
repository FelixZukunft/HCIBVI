/** L-1: event log + CSV export. */
import type { CueReason, Pattern, Role, Side } from '../../../shared/protocol';

export type LogKind = 'raised' | 'lowered' | 'lost' | 'cue' | 'dropped' | 'phone';

export interface LogEntry {
  id: number;
  /** ms since epoch */
  time: number;
  kind: LogKind;
  personIds: number[];
  side: Side | null;
  // cue fields
  cueId?: string;
  target?: Role;
  pattern?: Pattern;
  reason?: CueReason;
  durationMs?: number;
  detectedAt?: number | null;
  /** true = forwarded to an online phone, false = no phone, null = waiting for server */
  delivered?: boolean | null;
  ackAt?: number | null;
  /** cue sent → ack received (Mac clock, round trip) */
  latencyMs?: number | null;
  /** hand confirmed raised → ack received (N-1) */
  detectToAckMs?: number | null;
  note?: string;
}

export const CSV_COLUMNS = [
  'time_iso',
  'event',
  'person_ids',
  'side',
  'cue_id',
  'target_phone',
  'pattern',
  'reason',
  'duration_ms',
  'delivered',
  'ack_time_iso',
  'latency_sent_to_ack_ms',
  'latency_detect_to_ack_ms',
  'note',
] as const;

const iso = (t: number | null | undefined) => (t ? new Date(t).toISOString() : '');

function cell(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(entries: LogEntry[]): string {
  const rows = entries.map((e) =>
    [
      iso(e.time),
      e.kind,
      e.personIds.join(' '),
      e.side ?? '',
      e.cueId ?? '',
      e.target ?? '',
      e.pattern ?? '',
      e.reason ?? '',
      e.durationMs ?? '',
      e.delivered === undefined || e.delivered === null ? '' : e.delivered ? 'yes' : 'no',
      iso(e.ackAt),
      e.latencyMs ?? '',
      e.detectToAckMs ?? '',
      e.note ?? '',
    ]
      .map(cell)
      .join(','),
  );
  return [CSV_COLUMNS.join(','), ...rows].join('\n') + '\n';
}

/** Applies an ack to the matching cue entry. Returns the updated entry (new object) or null. */
export function applyAck(entry: LogEntry, ackAt: number): LogEntry {
  return {
    ...entry,
    ackAt,
    latencyMs: Math.round(ackAt - entry.time),
    detectToAckMs: entry.detectedAt ? Math.round(ackAt - entry.detectedAt) : null,
  };
}
