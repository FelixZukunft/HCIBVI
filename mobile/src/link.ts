/**
 * Phone ↔ Mac WebSocket link.
 * P-2: vibrate on command, ack right after the vibration starts.
 * P-5: heartbeat every 2 s, auto-reconnect, watchdog for silently dead connections.
 */
import { Platform } from 'react-native';
import {
  HEARTBEAT_MS,
  safeParse,
  WS_PATH,
  type PhoneToServer,
  type Role,
  type ServerToPhone,
  type VibrateCommand,
} from '../../shared/protocol';
import { buzz } from './haptics';

export type LinkState = 'connecting' | 'connected' | 'disconnected' | 'replaced';

export interface LinkHandlers {
  onState: (s: LinkState) => void;
  onCue: (cmd: VibrateCommand) => void;
}

/** No message from the Mac for this long → assume the connection is dead and reconnect. */
const WATCHDOG_MS = HEARTBEAT_MS * 3;

export class PhoneLink {
  private ws: WebSocket | null = null;
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private lastMessageAt = 0;
  private attempts = 0;
  private stopped = false;

  constructor(
    readonly host: string,
    readonly port: number,
    readonly role: Role,
    private h: LinkHandlers,
  ) {}

  start(): void {
    this.stopped = false;
    this.connect();
  }

  stop(): void {
    this.stopped = true;
    this.cleanup();
    this.ws?.close();
    this.ws = null;
  }

  /** Called when the app returns to the foreground: reconnect at once if needed. */
  nudge(): void {
    if (this.stopped) return;
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || Date.now() - this.lastMessageAt > WATCHDOG_MS) {
      this.reconnectNow();
    }
  }

  private connect() {
    this.cleanup();
    this.h.onState('connecting');
    const ws = new WebSocket(`ws://${this.host}:${this.port}${WS_PATH}`);
    this.ws = ws;

    ws.onopen = () => {
      this.attempts = 0;
      this.lastMessageAt = Date.now();
      this.send({ type: 'hello', client: 'phone', role: this.role, deviceName: `iPhone · iOS ${Platform.Version}` });
      this.heartbeat = setInterval(() => {
        if (Date.now() - this.lastMessageAt > WATCHDOG_MS) {
          this.reconnectNow();
          return;
        }
        this.send({ type: 'heartbeat', t: Date.now() });
      }, HEARTBEAT_MS);
    };

    ws.onmessage = (ev) => {
      this.lastMessageAt = Date.now();
      const m = safeParse<ServerToPhone>(ev.data);
      if (!m) return;
      switch (m.type) {
        case 'welcome':
          this.h.onState('connected');
          break;
        case 'vibrate':
          buzz(m.durationMs);
          this.send({ type: 'ack', cueId: m.cueId, phoneTs: Date.now() });
          this.h.onCue(m);
          break;
        case 'replaced':
          // Another phone claimed this role: do not fight over it.
          this.stopped = true;
          this.h.onState('replaced');
          break;
      }
    };

    ws.onerror = () => {
      /* onclose follows */
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.cleanup();
      if (this.stopped) return;
      this.h.onState('disconnected');
      const delay = Math.min(3000, 500 + this.attempts * 500);
      this.attempts++;
      this.retry = setTimeout(() => this.connect(), delay);
    };
  }

  private reconnectNow() {
    const old = this.ws;
    this.ws = null;
    old?.close();
    this.connect();
  }

  private send(m: PhoneToServer) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  private cleanup() {
    if (this.heartbeat) clearInterval(this.heartbeat);
    if (this.retry) clearTimeout(this.retry);
    this.heartbeat = null;
    this.retry = null;
  }
}
