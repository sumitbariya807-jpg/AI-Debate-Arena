import { WebSocket } from 'ws';
import { createServer } from '../src/server.js';
import { signJwt } from '../src/utils/jwt.js';

// The room timeout sweeper is off in tests; they call sweepTimeouts() directly.
export async function startServer() {
  const { server, wss, roomWss } = createServer({ roomSweeper: false });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    base: `http://127.0.0.1:${port}`,
    wsUrl: `ws://127.0.0.1:${port}/ws/debate`,
    roomWsUrl: `ws://127.0.0.1:${port}/ws/room`,
    async close() {
      for (const s of [wss, roomWss]) {
        for (const c of s.clients) c.terminate();
        s.close();
      }
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

export const authHeaders = (userId, role = 'user') => ({
  Authorization: `Bearer ${signJwt({ sub: userId, role })}`,
  'Content-Type': 'application/json',
});

export async function request(base, method, path, { headers = {}, body, raw } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // not JSON
  }
  return { status: res.status, body: json, text };
}

/** Opens a debate socket; resolves { sock } or { status } if the upgrade was rejected. */
export function connectWs(wsUrl, token, { origin } = {}) {
  return new Promise((resolve) => {
    const protocols = token ? ['debate-v1', `jwt.${token}`] : ['debate-v1'];
    const sock = new WebSocket(wsUrl, protocols, origin ? { headers: { Origin: origin } } : {});
    sock.on('open', () => resolve({ sock }));
    sock.on('unexpected-response', (_req, res) => resolve({ status: res.statusCode }));
    sock.on('error', () => {});
  });
}

/** Sends one message and collects events until AI_END or ERROR. */
export function playTurn(sock, msg) {
  return new Promise((resolve) => {
    const events = [];
    const onMsg = (raw) => {
      const d = JSON.parse(raw.toString());
      events.push(d);
      if (d.type === 'AI_END' || d.type === 'ERROR') {
        sock.off('message', onMsg);
        resolve(events);
      }
    };
    sock.on('message', onMsg);
    sock.send(JSON.stringify(msg));
  });
}
