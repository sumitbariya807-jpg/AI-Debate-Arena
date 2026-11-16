// Builds the HTTP server with the REST app and both WebSocket endpoints.
// Used by src/index.js (production) and by the test suite, so tests exercise
// exactly the same wiring.
//
// Two WebSocketServers can't both attach to one HTTP server with `path`
// (the non-matching one rejects the upgrade), so they run with noServer and
// upgrades are routed by path here.
import http from 'http';
import { WebSocketServer } from 'ws';
import { createApp } from './app.js';
import { registerWsHandlers, verifyDebateClient, handleProtocols, WS_MAX_PAYLOAD_BYTES } from './ws/debate.js';
import { registerRoomWsHandlers } from './ws/room.js';

export function createServer({ roomSweeper = true } = {}) {
  const app = createApp();
  const server = http.createServer(app);
  const options = { noServer: true, maxPayload: WS_MAX_PAYLOAD_BYTES, verifyClient: verifyDebateClient, handleProtocols };

  const wss = new WebSocketServer(options); // /ws/debate (Human vs AI)
  registerWsHandlers(wss);
  const roomWss = new WebSocketServer(options); // /ws/room (Human vs Human)
  registerRoomWsHandlers(roomWss, { sweeper: roomSweeper });

  const routes = { '/ws/debate': wss, '/ws/room': roomWss };
  server.on('upgrade', (req, socket, head) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    const target = routes[pathname];
    if (!target) {
      socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    target.handleUpgrade(req, socket, head, (ws) => target.emit('connection', ws, req));
  });

  return { app, server, wss, roomWss };
}
