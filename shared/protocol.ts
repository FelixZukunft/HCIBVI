/**
 * ClassSense wire protocol, shared by /web (dashboard), /server (hub) and /mobile (phones).
 * Plain TypeScript with no runtime dependencies so every package can import it.
 *
 *   Dashboard ──cue──▶ Server ──vibrate──▶ Phone
 *   Dashboard ◀─ack─── Server ◀──ack────── Phone
 */

export const DEFAULT_PORT = 8787;
export const WS_PATH = '/ws';
/** Phones send a heartbeat this often. */
export const HEARTBEAT_MS = 2000;
/** A phone with no heartbeat for this long is shown offline (UI-3: within 5 s). */
export const OFFLINE_AFTER_MS = 4500;
/** One standard iOS system vibration lasts about this long. */
export const IOS_PULSE_MS = 400;
/** Prefix of the QR payload shown in the Demo View, e.g. classsense://192.168.1.20:8787 */
export const QR_SCHEME = 'classsense://';

export type Role = 'LEFT' | 'RIGHT';
export type Side = 'LEFT' | 'CENTER' | 'RIGHT';
export type Pattern = 'short' | 'long';
export type CueReason = 'raise' | 'merged' | 'reminder' | 'manual' | 'test';

export const ROLES: readonly Role[] = ['LEFT', 'RIGHT'];

/* ───────────── Phone → Server ───────────── */

export interface PhoneHello {
  type: 'hello';
  client: 'phone';
  role: Role;
  deviceName?: string;
}

export interface PhoneHeartbeat {
  type: 'heartbeat';
  /** Phone clock, ms since epoch. */
  t: number;
}

export interface PhoneAck {
  type: 'ack';
  cueId: string;
  /** Phone clock when the vibration was started (ms since epoch). */
  phoneTs: number;
}

export type PhoneToServer = PhoneHello | PhoneHeartbeat | PhoneAck;

/* ───────────── Server → Phone ───────────── */

export interface VibrateCommand {
  type: 'vibrate';
  cueId: string;
  pattern: Pattern;
  /** Total vibration time; the phone plays ceil(durationMs / IOS_PULSE_MS) back-to-back pulses. */
  durationMs: number;
}

export interface Welcome {
  type: 'welcome';
  role: Role;
  serverTime: number;
}

export interface HeartbeatReply {
  type: 'heartbeat-ok';
  t: number;
}

/** Sent to a phone that was replaced by another phone claiming the same role. */
export interface Replaced {
  type: 'replaced';
}

export type ServerToPhone = VibrateCommand | Welcome | HeartbeatReply | Replaced;

/* ───────────── Dashboard → Server ───────────── */

export interface DashboardHello {
  type: 'hello';
  client: 'dashboard';
}

export interface CueCommand {
  type: 'cue';
  cueId: string;
  target: Role;
  pattern: Pattern;
  durationMs: number;
}

export type DashboardToServer = DashboardHello | CueCommand;

/* ───────────── Server → Dashboard ───────────── */

export interface PhoneInfo {
  role: Role;
  online: boolean;
  deviceName?: string;
  /** Server clock, ms since epoch. */
  lastSeen: number | null;
  connectedAt: number | null;
}

export interface PhonesStatus {
  type: 'phones';
  phones: Record<Role, PhoneInfo>;
}

export interface CueResult {
  type: 'cue-result';
  cueId: string;
  target: Role;
  delivered: boolean;
}

export interface AckRelay {
  type: 'ack';
  cueId: string;
  role: Role;
  phoneTs: number;
  serverTs: number;
}

export type ServerToDashboard = PhonesStatus | CueResult | AckRelay;

/* ───────────── HTTP /api/info ───────────── */

export interface ServerInfo {
  port: number;
  /** LAN IPv4 addresses, best candidate first. */
  addresses: { name: string; address: string }[];
  /** QR payload for the best address, e.g. classsense://192.168.1.20:8787 */
  qr: string | null;
}

/* ───────────── Helpers ───────────── */

export function makeQrPayload(address: string, port: number): string {
  return `${QR_SCHEME}${address}:${port}`;
}

/** Accepts "classsense://1.2.3.4:8787", "ws://1.2.3.4:8787/ws", "1.2.3.4:8787" or "1.2.3.4". */
export function parseHostInput(input: string): { host: string; port: number } | null {
  const s = input.trim().replace(/^(classsense|wss?|https?):\/\//i, '').replace(/\/.*$/, '');
  const m = /^([a-zA-Z0-9.\-]+)(?::(\d{1,5}))?$/.exec(s);
  if (!m) return null;
  const port = m[2] ? Number(m[2]) : DEFAULT_PORT;
  if (!(port > 0 && port < 65536)) return null;
  return { host: m[1], port };
}

export function pulsesFor(durationMs: number): number {
  return Math.max(1, Math.round(durationMs / IOS_PULSE_MS));
}

export function safeParse<T>(raw: unknown): T | null {
  try {
    const v = JSON.parse(String(raw));
    return v && typeof v === 'object' && typeof v.type === 'string' ? (v as T) : null;
  } catch {
    return null;
  }
}
