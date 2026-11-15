import { WS_BASE_URL } from './env';
import { getToken } from '../auth/token';

// Must match backend/src/ws/debate.js
const WS_PROTOCOL = 'debate-v1';

// Browsers can't set headers on WebSocket, so the JWT rides in the
// Sec-WebSocket-Protocol header (never in the URL).
export function createDebateSocket() {
  const url = new URL('/ws/debate', WS_BASE_URL);
  const token = getToken();
  const protocols = token ? [WS_PROTOCOL, `jwt.${token}`] : [WS_PROTOCOL];
  return new WebSocket(url.toString(), protocols);
}

export function argumentMessage({ debateId, argument }) {
  return { action: 'ARGUMENT', debateId, argument };
}

export function timeoutMessage({ debateId }) {
  return { action: 'TIMEOUT', debateId };
}
