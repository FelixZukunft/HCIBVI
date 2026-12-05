import { safeParse, WS_PATH, type DashboardToServer, type ServerToDashboard } from '../../../shared/protocol';

/** Dashboard ↔ server WebSocket with automatic reconnect. */
export class DashboardSocket {
  private ws: WebSocket | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private closed = false;

  constructor(
    private onMessage: (m: ServerToDashboard) => void,
    private onState: (connected: boolean) => void,
    private url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${WS_PATH}`,
  ) {}

  connect(): void {
    this.closed = false;
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.onopen = () => {
      this.send({ type: 'hello', client: 'dashboard' });
      this.onState(true);
    };
    ws.onmessage = (ev) => {
      const m = safeParse<ServerToDashboard>(ev.data);
      if (m) this.onMessage(m);
    };
    ws.onclose = () => {
      this.onState(false);
      if (!this.closed) this.retry = setTimeout(() => this.connect(), 1000);
    };
    ws.onerror = () => ws.close();
  }

  get connected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  send(m: DashboardToServer): boolean {
    if (!this.connected) return false;
    this.ws!.send(JSON.stringify(m));
    return true;
  }

  close(): void {
    this.closed = true;
    if (this.retry) clearTimeout(this.retry);
    this.ws?.close();
  }
}
