// WebSocket transport for Human-vs-AI debates.
//
// Auth: browsers can't set an Authorization header on WebSocket, so the
// client sends its JWT as a subprotocol: new WebSocket(url, ['debate-v1', 'jwt.<token>']).
// The token is verified during the HTTP upgrade (before the socket opens),
// and it never appears in a URL or access log.
//
// Client -> server:
//   { action: 'ARGUMENT', debateId, argument }
//   { action: 'TIMEOUT',  debateId }            // client timer hit 0; server re-checks
// Server -> client:
//   { type: 'AI_START', roundNumber }
//   { type: 'AI_CHUNK', chunk }
//   { type: 'AI_END', round, state, lateArgumentDiscarded, aiFallback }
//   { type: 'ERROR', code, error }
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { User } from '../models/User.js';
import { isValidObjectId } from '../middleware/validateObjectId.js';
import { playRound, EngineError } from '../services/debateEngine.js';
import { MAX_ARGUMENT_CHARS } from '../services/ai/opponent.js';

export const WS_PROTOCOL = 'debate-v1';
const TOKEN_PREFIX = 'jwt.';
export const WS_MAX_PAYLOAD_BYTES = 16 * 1024;
const HEARTBEAT_MS = 30_000;

const messageSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('ARGUMENT'), debateId: z.string(), argument: z.string().max(MAX_ARGUMENT_CHARS * 2) }),
  z.object({ action: z.literal('TIMEOUT'), debateId: z.string() }),
]);

function tokenFromRequest(req) {
  const protocols = String(req.headers['sec-websocket-protocol'] || '')
    .split(',')
    .map((p) => p.trim());
  const entry = protocols.find((p) => p.startsWith(TOKEN_PREFIX));
  return entry ? entry.slice(TOKEN_PREFIX.length) : null;
}

function allowedOrigin(origin) {
  const configured = process.env.CORS_ORIGIN;
  if (!configured || configured === '*') return true;
  if (!origin) return true; // non-browser clients (tests, CLI) send no Origin
  return configured.split(',').map((o) => o.trim()).includes(origin);
}

// Async verifyClient: reject the upgrade with an HTTP status instead of
// accepting and then closing.
export async function verifyDebateClient({ req, origin }, done) {
  try {
    if (!allowedOrigin(origin)) return done(false, 403, 'Origin not allowed');
    const token = tokenFromRequest(req);
    if (!token) return done(false, 401, 'Missing token');

    let payload;
    try {
      payload = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      return done(false, 401, 'Invalid token');
    }
    if (!isValidObjectId(payload?.sub)) return done(false, 401, 'Invalid token');

    const user = await User.findById(payload.sub).select('_id role').lean();
    if (!user) return done(false, 401, 'User no longer exists');

    req.debateUser = { sub: user._id.toString(), role: user.role };
    return done(true);
  } catch (err) {
    console.error('[ws] auth check failed:', err?.name || 'error');
    return done(false, 500, 'Auth check failed');
  }
}

export function handleProtocols(protocols) {
  return protocols.has(WS_PROTOCOL) ? WS_PROTOCOL : false;
}

function send(ws, payload) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(payload));
}

export function registerWsHandlers(wss) {
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.isAlive === false) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, HEARTBEAT_MS);
  heartbeat.unref?.();
  wss.on('close', () => clearInterval(heartbeat));

  wss.on('connection', (ws, req) => {
    const user = req.debateUser;
    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });
    ws.on('error', (err) => console.warn('[ws] socket error:', err?.code || err?.name || 'error'));

    ws.on('message', async (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return send(ws, { type: 'ERROR', code: 'INVALID', error: 'Message must be JSON' });
      }
      const parsed = messageSchema.safeParse(msg);
      if (!parsed.success) return send(ws, { type: 'ERROR', code: 'INVALID', error: 'Invalid message' });

      const { action, debateId } = parsed.data;
      try {
        let started = false;
        const result = await playRound({
          debateId,
          userId: user.sub,
          argument: action === 'ARGUMENT' ? parsed.data.argument : '',
          forfeit: action === 'TIMEOUT',
          onChunk: (chunk, roundNumber) => {
            if (!started) {
              started = true;
              send(ws, { type: 'AI_START', roundNumber });
            }
            send(ws, { type: 'AI_CHUNK', chunk });
          },
        });
        send(ws, {
          type: 'AI_END',
          round: result.round,
          state: result.state,
          lateArgumentDiscarded: result.lateArgumentDiscarded,
          aiFallback: result.aiFallback,
        });
      } catch (err) {
        if (err instanceof EngineError) {
          return send(ws, { type: 'ERROR', code: err.code, error: err.message });
        }
        console.error('[ws] round failed:', err?.name || 'error', err?.message || '');
        return send(ws, { type: 'ERROR', code: 'INTERNAL', error: 'Something went wrong. Please try again.' });
      }
    });
  });
}
