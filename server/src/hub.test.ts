import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket, { WebSocketServer } from 'ws';
import type { ServerToDashboard, ServerToPhone } from '../../shared/protocol.js';
import { Hub } from './hub.js';

let server: Server;
let hub: Hub;
const sockets: WebSocket[] = [];

async function start() {
  server = createServer();
  hub = new Hub();
  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', (ws) => hub.attach(ws));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return `ws://127.0.0.1:${(server.address() as AddressInfo).port}/ws`;
}

function connect(url: string): Promise<{ ws: WebSocket; next: <T>(pred: (m: T) => boolean) => Promise<T> }> {
  return new Promise((resolve) => {
    const ws = new WebSocket(url);
    sockets.push(ws);
    const inbox: unknown[] = [];
    const waiters: { pred: (m: unknown) => boolean; res: (m: unknown) => void }[] = [];
    ws.on('message', (raw) => {
      const m = JSON.parse(String(raw));
      const i = waiters.findIndex((w) => w.pred(m));
      if (i >= 0) waiters.splice(i, 1)[0].res(m);
      else inbox.push(m);
    });
    const next = <T,>(pred: (m: T) => boolean) =>
      new Promise<T>((res) => {
        const i = inbox.findIndex((m) => pred(m as T));
        if (i >= 0) res(inbox.splice(i, 1)[0] as T);
        else waiters.push({ pred: pred as (m: unknown) => boolean, res: res as (m: unknown) => void });
      });
    ws.on('open', () => resolve({ ws, next }));
  });
}

afterEach(async () => {
  sockets.forEach((s) => s.close());
  sockets.length = 0;
  hub?.stop();
  await new Promise((r) => server?.close(r));
});

describe('WebSocket hub', () => {
  it('routes a cue to the right phone and the ack back to the dashboard', async () => {
    const url = await start();
    const dash = await connect(url);
    dash.ws.send(JSON.stringify({ type: 'hello', client: 'dashboard' }));
    await dash.next<ServerToDashboard>((m) => m.type === 'phones');

    const left = await connect(url);
    left.ws.send(JSON.stringify({ type: 'hello', client: 'phone', role: 'LEFT' }));
    await left.next<ServerToPhone>((m) => m.type === 'welcome');
    const status = await dash.next<ServerToDashboard>((m) => m.type === 'phones' && m.phones.LEFT.online);
    expect(status.type === 'phones' && status.phones.RIGHT.online).toBe(false);

    dash.ws.send(JSON.stringify({ type: 'cue', cueId: 'c1', target: 'LEFT', pattern: 'long', durationMs: 1200 }));
    const vib = await left.next<ServerToPhone>((m) => m.type === 'vibrate');
    expect(vib).toMatchObject({ cueId: 'c1', pattern: 'long', durationMs: 1200 });
    expect(await dash.next<ServerToDashboard>((m) => m.type === 'cue-result')).toMatchObject({ cueId: 'c1', delivered: true });

    left.ws.send(JSON.stringify({ type: 'ack', cueId: 'c1', phoneTs: 123 }));
    expect(await dash.next<ServerToDashboard>((m) => m.type === 'ack')).toMatchObject({ cueId: 'c1', role: 'LEFT', phoneTs: 123 });
  });

  it('reports undelivered cues when the phone is missing', async () => {
    const url = await start();
    const dash = await connect(url);
    dash.ws.send(JSON.stringify({ type: 'hello', client: 'dashboard' }));
    dash.ws.send(JSON.stringify({ type: 'cue', cueId: 'c2', target: 'RIGHT', pattern: 'short', durationMs: 400 }));
    expect(await dash.next<ServerToDashboard>((m) => m.type === 'cue-result')).toMatchObject({ delivered: false });
  });

  it('a second phone with the same role replaces the first', async () => {
    const url = await start();
    const a = await connect(url);
    a.ws.send(JSON.stringify({ type: 'hello', client: 'phone', role: 'RIGHT' }));
    await a.next<ServerToPhone>((m) => m.type === 'welcome');
    const b = await connect(url);
    b.ws.send(JSON.stringify({ type: 'hello', client: 'phone', role: 'RIGHT' }));
    await a.next<ServerToPhone>((m) => m.type === 'replaced');
    await b.next<ServerToPhone>((m) => m.type === 'welcome');
  });

  it('answers heartbeats', async () => {
    const url = await start();
    const p = await connect(url);
    p.ws.send(JSON.stringify({ type: 'hello', client: 'phone', role: 'LEFT' }));
    p.ws.send(JSON.stringify({ type: 'heartbeat', t: 42 }));
    expect(await p.next<ServerToPhone>((m) => m.type === 'heartbeat-ok')).toMatchObject({ t: 42 });
  });
});
