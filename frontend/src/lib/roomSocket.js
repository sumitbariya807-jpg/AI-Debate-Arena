import { WS_BASE_URL } from './env';
import { getToken } from '../auth/token';

const WS_PROTOCOL = 'debate-v1'; // must match backend/src/ws/debate.js

/**
 * Live connection to a Human vs Human room. Reconnects with backoff and
 * re-subscribes after every reconnect, so the server re-sends the full state
 * (e.g. after a refresh, network drop or laptop sleep).
 *
 * handlers: { onState(room), onPresence(onlineIds), onError({code, error}),
 *             onTurnAccepted({late}), onStatus('connecting'|'open'|'reconnecting'|'closed') }
 */
export function connectRoom(code, handlers = {}) {
  let ws = null;
  let attempt = 0;
  let closedByUser = false;
  let retryTimer = null;

  const status = (s) => handlers.onStatus?.(s);

  function open() {
    const token = getToken();
    status(attempt === 0 ? 'connecting' : 'reconnecting');
    ws = new WebSocket(new URL('/ws/room', WS_BASE_URL).toString(), token ? [WS_PROTOCOL, `jwt.${token}`] : [WS_PROTOCOL]);

    ws.onopen = () => {
      attempt = 0;
      status('open');
      ws.send(JSON.stringify({ action: 'SUBSCRIBE', code }));
    };
    ws.onmessage = (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (msg.type === 'STATE') handlers.onState?.(msg.room);
      else if (msg.type === 'PRESENCE') handlers.onPresence?.(msg.online || [], { spectators: msg.spectators || 0 });
      else if (msg.type === 'TURN_ACCEPTED') handlers.onTurnAccepted?.(msg);
      else if (msg.type === 'ERROR') handlers.onError?.(msg);
    };
    ws.onclose = () => {
      if (closedByUser) return status('closed');
      attempt += 1;
      const delay = Math.min(10_000, 500 * 2 ** Math.min(attempt, 5)) + Math.floor(Math.random() * 300);
      status('reconnecting');
      retryTimer = setTimeout(open, delay);
    };
    ws.onerror = () => {
      // onclose follows and handles the retry
    };
  }

  open();

  return {
    sendTurn(text) {
      if (ws?.readyState !== WebSocket.OPEN) return false;
      ws.send(JSON.stringify({ action: 'TURN', code, text }));
      return true;
    },
    close() {
      closedByUser = true;
      clearTimeout(retryTimer);
      ws?.close();
    },
  };
}
