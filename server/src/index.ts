/**
 * ClassSense Mac server: serves the built web app and the WebSocket hub on one port.
 *   npm run demo   → builds /web, starts this, prints URL + QR, opens the browser.
 */
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import qrcodeTerminal from 'qrcode-terminal';
import { WebSocketServer } from 'ws';
import { DEFAULT_PORT, makeQrPayload, WS_PATH, type ServerInfo } from '../../shared/protocol.js';
import { Hub } from './hub.js';
import { lanAddresses } from './net.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(here, '../../web/dist');
const PORT_EXPLICIT = !!process.env.PORT;
const FIRST_PORT = Number(process.env.PORT) || DEFAULT_PORT;
/** If the default port is taken by another app, the next free one is used (the QR code carries the port). */
let PORT = FIRST_PORT;

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.map': 'application/json',
};

const time = () => new Date().toLocaleTimeString();
const log = (msg: string) => console.log(`[${time()}] ${msg}`);

function info(): ServerInfo {
  const addresses = lanAddresses();
  return { port: PORT, addresses, qr: addresses[0] ? makeQrPayload(addresses[0].address, PORT) : null };
}

function serveStatic(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://x');
  let rel = decodeURIComponent(url.pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.resolve(DIST, '.' + rel);
  if (!file.startsWith(DIST)) {
    res.writeHead(403).end();
    return;
  }
  let target = file;
  if (!existsSync(target) || !statSync(target).isFile()) target = path.join(DIST, 'index.html'); // SPA fallback
  if (!existsSync(target)) {
    res.writeHead(503, { 'content-type': 'text/plain' }).end('Web app not built. Run: npm run demo');
    return;
  }
  const ext = path.extname(target);
  res.writeHead(200, {
    'content-type': MIME[ext] ?? 'application/octet-stream',
    'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
  });
  createReadStream(target).pipe(res);
}

const server = createServer((req, res) => {
  if (req.url?.startsWith('/api/info')) {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(info()));
    return;
  }
  serveStatic(req, res);
});

const hub = new Hub(log);
const wss = new WebSocketServer({ server, path: WS_PATH });
wss.on('connection', (ws) => hub.attach(ws));
hub.start();

// The WebSocket server re-emits listen errors; they are handled on the HTTP server below.
wss.on('error', () => {});

server.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') {
    if (!PORT_EXPLICIT && PORT < FIRST_PORT + 20) {
      console.log(`  Port ${PORT} is used by another app – trying ${PORT + 1}…`);
      PORT++;
      server.listen(PORT, '0.0.0.0');
      return;
    }
    console.error(`\nPort ${PORT} is already in use – is ClassSense already running? Pick another one: PORT=8800 npm run demo\n`);
    process.exit(1);
  }
  throw err;
});

server.on('listening', () => {
  const i = info();
  const local = `http://localhost:${PORT}`;
  console.log('\n  ClassSense is running\n');
  console.log(`  Demo View (open on this Mac):  ${local}`);
  if (i.addresses.length === 0) {
    console.log('\n  ⚠  No network found. Join Wi-Fi or an iPhone Personal Hotspot so the phones can connect.\n');
  } else {
    for (const a of i.addresses) console.log(`  Phones connect to:             ${a.address}:${PORT}  (${a.name})`);
    console.log('\n  Scan with the ClassSense phone app:\n');
    qrcodeTerminal.generate(i.qr!, { small: true }, (q: string) => console.log(q.replace(/^/gm, '    ')));
  }
  if (!process.env.NO_OPEN) spawn('open', [local], { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
});

function shutdown() {
  hub.stop();
  wss.close();
  server.close();
  process.exit(0);
}
server.listen(PORT, '0.0.0.0');
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
