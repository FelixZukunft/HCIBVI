/**
 * WebSocket hub: routes cues from dashboards to phones and acks back, tracks phone presence.
 */
import type { WebSocket } from 'ws';
import {
  OFFLINE_AFTER_MS,
  ROLES,
  safeParse,
  type AckRelay,
  type CueResult,
  type DashboardToServer,
  type PhoneInfo,
  type PhonesStatus,
  type PhoneToServer,
  type Role,
  type ServerToDashboard,
  type ServerToPhone,
} from '../../shared/protocol.js';

interface PhoneConn {
  ws: WebSocket;
  role: Role;
  deviceName?: string;
  lastSeen: number;
  connectedAt: number;
}

type Logger = (msg: string) => void;

export class Hub {
  private dashboards = new Set<WebSocket>();
  private phones = new Map<Role, PhoneConn>();
  private timer: NodeJS.Timeout | null = null;
  private lastStatusJson = '';

  constructor(
    private log: Logger = () => {},
    private now: () => number = Date.now,
  ) {}

  start(): void {
    this.timer = setInterval(() => this.sweep(), 500);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
  }

  attach(ws: WebSocket): void {
    let kind: 'unknown' | 'dashboard' | 'phone' = 'unknown';
    let role: Role | null = null;

    ws.on('message', (raw) => {
      const msg = safeParse<PhoneToServer | DashboardToServer>(raw);
      if (!msg) return;

      if (msg.type === 'hello') {
        if (msg.client === 'dashboard') {
          kind = 'dashboard';
          this.dashboards.add(ws);
          this.sendTo(ws, this.status());
          return;
        }
        if (msg.client === 'phone' && ROLES.includes(msg.role)) {
          kind = 'phone';
          role = msg.role;
          const prev = this.phones.get(role);
          if (prev && prev.ws !== ws) {
            this.sendTo(prev.ws, { type: 'replaced' } satisfies ServerToPhone);
            prev.ws.close(4000, 'replaced');
            this.log(`phone ${role}: replaced by a new device`);
          }
          const t = this.now();
          this.phones.set(role, { ws, role, deviceName: msg.deviceName, lastSeen: t, connectedAt: t });
          this.sendTo(ws, { type: 'welcome', role, serverTime: t } satisfies ServerToPhone);
          this.log(`phone ${role} connected${msg.deviceName ? ` (${msg.deviceName})` : ''}`);
          this.broadcastStatus();
        }
        return;
      }

      if (kind === 'phone' && role) {
        const conn = this.phones.get(role);
        if (!conn || conn.ws !== ws) return;
        conn.lastSeen = this.now();
        if (msg.type === 'heartbeat') {
          this.sendTo(ws, { type: 'heartbeat-ok', t: msg.t } satisfies ServerToPhone);
        } else if (msg.type === 'ack') {
          const relay: AckRelay = { type: 'ack', cueId: msg.cueId, role, phoneTs: msg.phoneTs, serverTs: this.now() };
          this.toDashboards(relay);
        }
        return;
      }

      if (kind === 'dashboard' && msg.type === 'cue') {
        const conn = this.phones.get(msg.target);
        const online = !!conn && this.isOnline(conn);
        if (online) {
          this.sendTo(conn!.ws, {
            type: 'vibrate',
            cueId: msg.cueId,
            pattern: msg.pattern,
            durationMs: msg.durationMs,
          } satisfies ServerToPhone);
        }
        const result: CueResult = { type: 'cue-result', cueId: msg.cueId, target: msg.target, delivered: online };
        this.sendTo(ws, result);
      }
    });

    ws.on('close', () => {
      if (kind === 'dashboard') this.dashboards.delete(ws);
      if (kind === 'phone' && role && this.phones.get(role)?.ws === ws) {
        this.phones.delete(role);
        this.log(`phone ${role} disconnected`);
        this.broadcastStatus();
      }
    });
    ws.on('error', () => ws.close());
  }

  status(): PhonesStatus {
    const phones = {} as Record<Role, PhoneInfo>;
    for (const role of ROLES) {
      const c = this.phones.get(role);
      phones[role] = c
        ? { role, online: this.isOnline(c), deviceName: c.deviceName, lastSeen: c.lastSeen, connectedAt: c.connectedAt }
        : { role, online: false, lastSeen: null, connectedAt: null };
    }
    return { type: 'phones', phones };
  }

  private isOnline(c: PhoneConn): boolean {
    return c.ws.readyState === c.ws.OPEN && this.now() - c.lastSeen < OFFLINE_AFTER_MS;
  }

  /** Marks silent phones offline (UI-3) and drops dead sockets. */
  sweep(): void {
    for (const [role, c] of this.phones) {
      if (this.now() - c.lastSeen > OFFLINE_AFTER_MS * 3) {
        this.log(`phone ${role} timed out`);
        c.ws.terminate();
        this.phones.delete(role);
      }
    }
    this.broadcastStatus(true);
  }

  private broadcastStatus(onlyIfChanged = false): void {
    const s = this.status();
    // lastSeen changes every heartbeat; compare only the parts the UI shows as state.
    const key = JSON.stringify(ROLES.map((r) => [s.phones[r].online, s.phones[r].connectedAt, s.phones[r].deviceName]));
    if (onlyIfChanged && key === this.lastStatusJson) return;
    this.lastStatusJson = key;
    this.toDashboards(s);
  }

  private toDashboards(msg: ServerToDashboard): void {
    for (const d of this.dashboards) this.sendTo(d, msg);
  }

  private sendTo(ws: WebSocket, msg: object): void {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
  }
}
