// Builds the HTTP server with the REST app and the debate WebSocket attached.
// Used by src/index.js (production) and by the test suite, so tests exercise
// exactly the same wiring.
import http from 'http';
import { WebSocketServer } from 'ws';
import { createApp } from './app.js';
import { registerWsHandlers, verifyDebateClient, handleProtocols, WS_MAX_PAYLOAD_BYTES } from './ws/debate.js';

export function createServer() {
  const app = createApp();
  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws/debate',
    maxPayload: WS_MAX_PAYLOAD_BYTES,
    verifyClient: verifyDebateClient,
    handleProtocols,
  });
  registerWsHandlers(wss);
  return { app, server, wss };
}
