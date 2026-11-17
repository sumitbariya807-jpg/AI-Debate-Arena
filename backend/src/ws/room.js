// WebSocket transport for Human vs Human rooms (/ws/room).
// Same handshake auth as /ws/debate (JWT as subprotocol, checked before open).
//
// Client -> server:
//   { action: 'SUBSCRIBE', code }        // (re)join the live channel; send after every reconnect
//   { action: 'TURN', code, text }       // submit your argument for the current turn
// Server -> client:
//   { type: 'STATE', room }              // full room state for this viewer, after any change
//   { type: 'PRESENCE', code, online }   // userIds currently connected to the room
//   { type: 'TURN_ACCEPTED', late }      // your TURN was recorded (late = counted as timed out)
//   { type: 'ERROR', code, error }
import { z } from 'zod';
import { EngineError } from '../services/debateEngine.js';
import { roomEvents, roomState, submitTurn, getRoomForUser, normalizeCode, startRoomSweeper } from '../services/roomEngine.js';
import { sideOf, MAX_TURN_CHARS } from '../models/Room.js';

const HEARTBEAT_MS = 30_000;

const messageSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('SUBSCRIBE'), code: z.string().max(20) }),
  z.object({ action: z.literal('TURN'), code: z.string().max(20), text: z.string().max(MAX_TURN_CHARS * 2) }),
]);

function send(ws, payload) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(payload));
}

export function registerRoomWsHandlers(wss, { sweeper = true } = {}) {
  // code -> Map<ws, userId>
  const channels = new Map();

  const online = (code) => [...new Set((channels.get(code) || new Map()).values())];
  const broadcastPresence = (code) => {
    const ch = channels.get(code);
    if (!ch) return;
    const first = ch.keys().next().value;
    const watching = first?.roomDoc ? online(code).filter((id) => !sideOf(first.roomDoc, id)).length : 0;
    for (const ws of ch.keys()) send(ws, { type: 'PRESENCE', code, online: online(code), spectators: watching });
  };
  const unsubscribe = (ws) => {
    for (const code of ws.roomCodes || []) {
      const ch = channels.get(code);
      if (!ch) continue;
      ch.delete(ws);
      if (!ch.size) channels.delete(code);
      else broadcastPresence(code);
    }
    ws.roomCodes?.clear();
  };

  // Push every room change to its subscribers, each with their own view.
  const onChanged = (room) => {
    const ch = channels.get(room.code);
    if (!ch) return;
    for (const [ws, userId] of ch) send(ws, { type: 'STATE', room: roomState(room, userId) });
  };
  roomEvents.on('changed', onChanged);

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
  wss.on('close', () => {
    clearInterval(heartbeat);
    roomEvents.off('changed', onChanged);
  });

  if (sweeper) startRoomSweeper();

  wss.on('connection', (ws, req) => {
    const user = req.debateUser; // set by verifyDebateClient
    ws.isAlive = true;
    ws.roomCodes = new Set();
    ws.on('pong', () => {
      ws.isAlive = true;
    });
    ws.on('error', (err) => console.warn('[ws/room] socket error:', err?.code || err?.name || 'error'));
    ws.on('close', () => unsubscribe(ws));

    ws.on('message', async (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return send(ws, { type: 'ERROR', code: 'INVALID', error: 'Message must be JSON' });
      }
      const parsed = messageSchema.safeParse(msg);
      if (!parsed.success) return send(ws, { type: 'ERROR', code: 'INVALID', error: 'Invalid message' });
      const code = normalizeCode(parsed.data.code);

      try {
        if (parsed.data.action === 'SUBSCRIBE') {
          const room = await getRoomForUser({ code, userId: user.sub });
          // Non-players subscribe as spectators (read-only: TURN checks the side).
          ws.roomDoc = room;
          if (!channels.has(code)) channels.set(code, new Map());
          channels.get(code).set(ws, user.sub);
          ws.roomCodes.add(code);
          send(ws, { type: 'STATE', room: roomState(room, user.sub) });
          broadcastPresence(code);
        } else {
          const { late } = await submitTurn({ code, userId: user.sub, text: parsed.data.text });
          send(ws, { type: 'TURN_ACCEPTED', late });
        }
      } catch (err) {
        if (err instanceof EngineError) return send(ws, { type: 'ERROR', code: err.code, error: err.message });
        console.error('[ws/room] failed:', err?.name || 'error', err?.message || '');
        return send(ws, { type: 'ERROR', code: 'INTERNAL', error: 'Something went wrong. Please try again.' });
      }
    });
  });
}
