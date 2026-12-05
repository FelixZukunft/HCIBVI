/**
 * The phone's real connection code (PhoneLink) against the real hub, in Node.
 * Checks P-2 (vibrate + ack), P-5 (heartbeat, auto-reconnect) and the long-pattern pulse count.
 */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket, { WebSocketServer } from 'ws';
import { Hub } from '../../../server/src/hub';
import type { ServerToDashboard } from '../../../shared/protocol';
import { PhoneLink, type LinkState } from '../link';
import { vibrateCalls } from './react-native.mock';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const cleanup: (() => void | Promise<void>)[] = [];

afterEach(async () => {
  for (const c of cleanup.splice(0).reverse()) await c();
  vibrateCalls.length = 0;
});

async function startHub(port = 0): Promise<{ port: number; server: Server; hub: Hub; stop: () => Promise<void> }> {
  const server = createServer();
  const hub = new Hub();
  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', (ws) => hub.attach(ws));
  hub.start();
  await new Promise<void>((r) => server.listen(port, '127.0.0.1', r));
  const stop = async () => {
    hub.stop();
    wss.clients.forEach((c) => c.terminate());
    wss.close();
    await new Promise((r) => server.close(r));
  };
  cleanup.push(stop);
  return { port: (server.address() as AddressInfo).port, server, hub, stop };
}

async function waitFor(pred: () => boolean, ms = 4000) {
  const t0 = Date.now();
  while (!pred()) {
    if (Date.now() - t0 > ms) throw new Error('timeout');
    await sleep(20);
  }
}

describe('phone link (mobile app)', () => {
  it('connects, vibrates long as 3 back-to-back pulses and acks', async () => {
    const { port } = await startHub();
    const states: LinkState[] = [];
    const link = new PhoneLink('127.0.0.1', port, 'LEFT', { onState: (s) => states.push(s), onCue: () => {} });
    link.start();
    cleanup.push(() => link.stop());
    await waitFor(() => states.includes('connected'));

    const dash = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    cleanup.push(() => dash.close());
    const inbox: ServerToDashboard[] = [];
    dash.on('message', (m) => inbox.push(JSON.parse(String(m))));
    await new Promise((r) => dash.on('open', r));
    dash.send(JSON.stringify({ type: 'hello', client: 'dashboard' }));
    const sent = Date.now();
    dash.send(JSON.stringify({ type: 'cue', cueId: 'x1', target: 'LEFT', pattern: 'long', durationMs: 1200 }));

    await waitFor(() => inbox.some((m) => m.type === 'ack'));
    const latency = Date.now() - sent;
    expect(latency).toBeLessThan(200);
    await sleep(1000);
    expect(vibrateCalls).toHaveLength(3);
    expect(vibrateCalls[2] - vibrateCalls[0]).toBeGreaterThanOrEqual(780);
  });

  it('reconnects by itself after the Mac server restarts', async () => {
    const first = await startHub();
    const states: LinkState[] = [];
    const link = new PhoneLink('127.0.0.1', first.port, 'RIGHT', { onState: (s) => states.push(s), onCue: () => {} });
    link.start();
    cleanup.push(() => link.stop());
    await waitFor(() => states.at(-1) === 'connected');

    // Kill the server, then bring a new one up on the same port.
    await first.stop();
    await waitFor(() => states.at(-1) === 'disconnected' || states.at(-1) === 'connecting');
    const second = await startHub(first.port);
    await waitFor(() => states.at(-1) === 'connected', 6000);
    expect(second.hub.status().phones.RIGHT.online).toBe(true);
  }, 15000);

  it('sends heartbeats so the Mac keeps it online', async () => {
    const { hub, port } = await startHub();
    const link = new PhoneLink('127.0.0.1', port, 'LEFT', { onState: () => {}, onCue: () => {} });
    link.start();
    cleanup.push(() => link.stop());
    await waitFor(() => hub.status().phones.LEFT.online);
    const seen1 = hub.status().phones.LEFT.lastSeen!;
    await sleep(2300);
    expect(hub.status().phones.LEFT.lastSeen!).toBeGreaterThan(seen1);
  }, 10000);
});
