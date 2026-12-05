/**
 * Simulates the two iPhones (LEFT + RIGHT) so the Mac side can be tested without phones.
 *   npm run phones:sim             → both phones on localhost:8787
 *   npm run phones:sim -- LEFT     → only the LEFT phone
 *   HOST=192.168.1.20 npm run phones:sim
 */
import WebSocket from 'ws';
import {
  DEFAULT_PORT,
  HEARTBEAT_MS,
  pulsesFor,
  safeParse,
  WS_PATH,
  type PhoneToServer,
  type Role,
  type ServerToPhone,
} from '../shared/protocol.js';

const host = process.env.HOST ?? 'localhost';
const port = Number(process.env.PORT) || DEFAULT_PORT;
const args = process.argv.slice(2).map((a) => a.toUpperCase());
const roles: Role[] = args.length ? (args.filter((a) => a === 'LEFT' || a === 'RIGHT') as Role[]) : ['LEFT', 'RIGHT'];

function phone(role: Role) {
  const url = `ws://${host}:${port}${WS_PATH}`;
  let hb: NodeJS.Timeout | null = null;
  const ws = new WebSocket(url);
  const send = (m: PhoneToServer) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(m));
  ws.on('open', () => {
    send({ type: 'hello', client: 'phone', role, deviceName: `Simulated ${role}` });
    hb = setInterval(() => send({ type: 'heartbeat', t: Date.now() }), HEARTBEAT_MS);
  });
  ws.on('message', (raw) => {
    const m = safeParse<ServerToPhone>(raw);
    if (!m) return;
    if (m.type === 'welcome') console.log(`[${role}] connected to ${url}`);
    if (m.type === 'vibrate') {
      const bar = '█'.repeat(pulsesFor(m.durationMs) * 4);
      console.log(`[${role}] BUZZ ${m.pattern.padEnd(5)} ${bar}  (${m.durationMs} ms, cue ${m.cueId})`);
      send({ type: 'ack', cueId: m.cueId, phoneTs: Date.now() });
    }
  });
  ws.on('close', () => {
    if (hb) clearInterval(hb);
    console.log(`[${role}] disconnected – retrying in 1 s`);
    setTimeout(() => phone(role), 1000);
  });
  ws.on('error', () => {});
}

roles.forEach(phone);
